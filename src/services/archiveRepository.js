import { archiveRecord, canArchiveCampaign, updateLifecycleBatch } from "./archiveModel.js";
import { campaignsForOrganization, loadCampaigns, readPersistedCampaigns, saveCampaigns } from "./demoCampaigns.js";
import { changeTemplateLifecycle } from "./demoTemplates.js";
import { inboxActor } from "./inboxModel.js";
import { queryContactDatabase } from "../pages/contacts/contactRepository.js";
import { prepareContactDatabase, readArchivedContacts, updateContactArchive } from "../pages/contacts/contactStore.js";

export function changeArchive(category, targets, settings, restore, onProgress, onFailure) {
  return changeRecords(category, targets, settings, restore ? "restore" : "archive", onProgress, onFailure);
}

export function deleteArchivedRecords(category, targets, settings, onProgress, onFailure) {
  if (category === "Contacts") return Promise.reject(Error("Contacts cannot be deleted through Archive."));
  return changeRecords(category, targets, settings, "delete", onProgress, onFailure);
}

function changeRecords(category, targets, settings, mode, onProgress, onFailure) {
  const change = () => persistChanges(category, targets, settings, mode, onProgress, onFailure);
  return withCampaignLifecycleLock(change);
}

export function withCampaignLifecycleLock(change) {
  return globalThis.navigator?.locks ? navigator.locks.request("vritti-inbox-mock-sends", change) : change();
}

function changeCampaigns(targets, organizationId, mode, at, actor, onFailure) {
  if (!readPersistedCampaigns()) throw Error("Campaign storage is unavailable.");
  const all = loadCampaigns();
  const owned = new Set(campaignsForOrganization(all, organizationId));
  const { next, successful, failed } = updateLifecycleBatch(all, targets, (record, target) => {
    if (!owned.has(record) || record.status !== "completed") return false;
    if (record.deletedAt) return mode === "delete";
    if (target.archivedAt !== undefined && (record.archivedAt ?? null) !== target.archivedAt) {
      return mode === "restore" && !record.archivedAt;
    }
    return mode === "restore" || canArchiveCampaign(record);
  }, record => mode === "delete" ? (record.deletedAt ? record : { ...record, deletedAt: at })
    : archiveRecord(record, mode === "restore" ? null : at, actor));
  if (next.some((record, index) => record !== all[index]) && !saveCampaigns(next, { allowInMemoryFallback: false })) {
    throw Error("Campaign changes could not be saved.");
  }
  if (onFailure && failed.length) {
    const scoped = new Map([...owned].map(record => [String(record.id), record]));
    for (const id of failed) {
      const record = scoped.get(String(id));
      const reason = !record ? "Campaign unavailable in this organization."
        : record.status !== "completed" ? "Only completed campaigns can be archived or deleted."
          : "Campaign changed after selection. Refresh the list and select it again.";
      onFailure(id, reason);
    }
  }
  return { successful, failed };
}

async function persistChanges(category, targets, settings, mode, onProgress, onFailure) {
  const { organizationId } = settings;
  if (!organizationId || !["Campaigns", "Contacts", "Templates"].includes(category)) throw Error("Choose a valid archive category and organization.");
  const at = Date.now();
  const actor = settings.currentMemberId != null ? inboxActor(settings).current?.id : undefined;
  if (category === "Contacts") await prepareContactDatabase(organizationId);
  const successful = [];
  const failed = [];
  for (let offset = 0; offset < targets.length; offset += 500) {
    const batch = targets.slice(offset, offset + 500);
    try {
      const result = category === "Campaigns" ? changeCampaigns(batch, organizationId, mode, at, actor, onFailure)
        : category === "Templates" ? changeTemplateLifecycle(batch, organizationId, mode, at, actor, onFailure)
          : await updateContactArchive(batch, organizationId, mode === "restore" ? null : at, actor);
      successful.push(...result.successful);
      failed.push(...result.failed);
    } catch (error) {
      if (targets.length <= 500 && category !== "Contacts" && !(category === "Templates" && onFailure)) throw error;
      failed.push(...batch.map(({ id }) => id));
      if (onFailure) for (const { id } of batch) onFailure(id, error.message);
    }
    onProgress?.(successful.length + failed.length);
    if (offset + 500 < targets.length) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return { successful, failed };
}

export async function archivedContactPage(organizationId, { signal, ...criteria }) {
  await prepareContactDatabase(organizationId);
  if (criteria.query || criteria.selection || criteria.ids) return queryContactDatabase({ type: "archive", criteria }, { signal, organizationId });
  return readArchivedContacts(organizationId, criteria);
}
