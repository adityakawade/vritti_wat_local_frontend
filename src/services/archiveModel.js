import { phoneMatches, phoneQuery, searchText } from "./searchValues.js";

export function archiveRecord(record, archivedAt, archivedBy) {
  if (Boolean(record.archivedAt) === Boolean(archivedAt)) return record;
  if (archivedAt) return { ...record, archivedAt, ...(archivedBy && { archivedBy }) };
  const active = { ...record };
  delete active.archivedAt;
  delete active.archivedBy;
  return active;
}

export const canArchiveCampaign = campaign => campaign.status === "completed" && !campaign.deletedAt;
export const activeRecord = record => !record.archivedAt && !record.deletedAt;

export function archiveMatches(record, query) {
  const term = searchText(query);
  return !term || searchText(record.name).includes(term) || phoneMatches(record.phone, phoneQuery(term));
}

export function archiveOrder(a, b) {
  return b.archivedAt - a.archivedAt || String(b.id).localeCompare(String(a.id));
}

export function archiveFeedback(result, restore, deleting = false) {
  const verb = deleting ? "deleted" : restore ? "restored" : "archived";
  return `${result.successful.length.toLocaleString()} ${verb}.${result.failed.length ? ` ${result.failed.length.toLocaleString()} could not be ${verb}.` : ""}`;
}

export function updateLifecycleBatch(records, targets, canChange, change) {
  const pending = new Map(targets.map(target => [String(target.id), target]));
  const successful = [];
  const next = records.map(record => {
    const id = String(record.id);
    const target = pending.get(id);
    if (!target || !canChange(record, target)) return record;
    pending.delete(id);
    successful.push(target.id);
    return change(record);
  });
  return { next, successful, failed: [...pending.values()].map(({ id }) => id) };
}
