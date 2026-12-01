import { archiveRecord, canArchiveCampaign } from "./archiveModel.js";
import { campaignsForOrganization, loadCampaigns, readPersistedCampaigns, saveCampaigns } from "./demoCampaigns.js";
import { inboxActor } from "./inboxModel.js";
import { queryContactDatabase } from "../pages/contacts/contactRepository.js";
import { prepareContactDatabase, readArchivedContacts, updateContactArchive } from "../pages/contacts/contactStore.js";

export function changeArchive(category, targets, settings, restore, onProgress) {
  const change = () => persistArchive(category, targets, settings, restore, onProgress);
  return globalThis.navigator?.locks ? navigator.locks.request("vritti-inbox-mock-sends", change) : change();
}

async function persistArchive(category, targets, settings, restore, onProgress) {
  const { organizationId } = settings;
  const archivedAt = restore ? null : Date.now();
  const actor = settings.currentMemberId != null ? inboxActor(settings).current?.id : undefined;
  if (category === "Campaigns") {
    if (!readPersistedCampaigns()) throw Error("Campaign storage is unavailable.");
    const all = loadCampaigns();
    const owned = new Set(campaignsForOrganization(all, organizationId));
    const byId = new Map(targets.map(target => [target.id, target]));
    const successful = [];
    const next = all.map(record => {
      const target = byId.get(record.id);
      if (!owned.has(record) || !target || (!restore && !canArchiveCampaign(record)) ||
          (restore && record.archivedAt && record.archivedAt !== target.archivedAt)) return record;
      successful.push(record.id);
      return archiveRecord(record, archivedAt, actor);
    });
    if (next.some((record, index) => record !== all[index]) && !saveCampaigns(next, { allowInMemoryFallback: false })) {
      throw Error("Campaign changes could not be saved.");
    }
    const completed = new Set(successful);
    return { successful, failed: targets.filter(({ id }) => !completed.has(id)).map(({ id }) => id) };
  }
  await prepareContactDatabase(organizationId);
  const successful = [];
  const failed = [];
  for (let offset = 0; offset < targets.length; offset += 500) {
    const batch = targets.slice(offset, offset + 500);
    try {
      const result = await updateContactArchive(batch, organizationId, archivedAt, actor);
      successful.push(...result.successful);
      failed.push(...result.failed);
    } catch {
      failed.push(...batch.map(({ id }) => id));
    }
    onProgress?.(successful.length + failed.length);
  }
  return { successful, failed };
}

export async function archivedContactPage(organizationId, { signal, ...criteria }) {
  await prepareContactDatabase(organizationId);
  if (criteria.query || criteria.selection || criteria.ids) return queryContactDatabase({ type: "archive", criteria }, { signal, organizationId });
  return readArchivedContacts(organizationId, criteria);
}
