import { phoneMatches, phoneQuery, searchText } from "./searchValues.js";

export function archiveRecord(record, archivedAt, archivedBy) {
  if (Boolean(record.archivedAt) === Boolean(archivedAt)) return record;
  if (archivedAt) return { ...record, archivedAt, ...(archivedBy && { archivedBy }) };
  const active = { ...record };
  delete active.archivedAt;
  delete active.archivedBy;
  return active;
}

export const canArchiveCampaign = campaign => campaign.status === "completed";

export function archiveMatches(record, query) {
  const term = searchText(query);
  return !term || searchText(record.name).includes(term) || phoneMatches(record.phone, phoneQuery(term));
}

export function archiveOrder(a, b) {
  return b.archivedAt - a.archivedAt || String(b.id).localeCompare(String(a.id));
}

export function archiveFeedback(result, restore) {
  return `${result.successful.length.toLocaleString()} ${restore ? "restored" : "archived"}.${result.failed.length ? ` ${result.failed.length.toLocaleString()} could not be ${restore ? "restored" : "archived"}.` : ""}`;
}
