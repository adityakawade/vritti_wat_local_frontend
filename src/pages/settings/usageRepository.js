import { campaignsForOrganization, loadCampaigns } from "../../services/demoCampaigns.js";
import { loadInbox } from "../../services/demoInbox.js";
import { listInboxThreads, loadThreadMessages } from "../../services/inboxStore.js";
import { canAccessThread, inboxActor, threadIdentity } from "../../services/inboxModel.js";
import { normalizePhone } from "../contacts/contactData.js";
import { collectUsage } from "./usageSummary.js";

export async function loadUsage(settings, signal) {
  const organizationId = settings.organizationId;
  const actor = inboxActor(settings);
  const campaigns = campaignsForOrganization(loadCampaigns(), organizationId);
  const stored = await listInboxThreads(organizationId);
  const storedIds = new Set(stored.map(({ id }) => id));
  const threads = loadInbox(organizationId).filter(thread => {
    const phone = normalizePhone(thread.phone);
    const identity = phone && thread.senderId != null ? threadIdentity(phone, thread.senderId) : thread.id;
    return !storedIds.has(identity) && canAccessThread(thread, actor);
  });
  const visible = stored.filter(thread => canAccessThread(thread, actor));
  for (let offset = 0; offset < visible.length; offset += 25) {
    signal.throwIfAborted();
    const batch = await Promise.all(visible.slice(offset, offset + 25).map(async ({ id }) => ({
      id, messages: await loadThreadMessages(organizationId, id, actor),
    })));
    threads.push(...batch);
  }
  signal.throwIfAborted();
  return collectUsage(campaigns, threads);
}

export function downloadUsageCsv(filename, csv) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
