import { consentLabels, contactWorkspaceKey } from "../pages/contacts/contactData.js";

export const segmentStorageKey = organizationId => contactWorkspaceKey("campaign-platform-demo-segments", organizationId);
export const segmentCatalogEvent = "vritti-segment-catalog";
export const isSegment = id => id?.startsWith("segment:");
export const consentSegments = Object.entries(consentLabels).map(([consent, name]) => ({
  id: "segment:consent:" + consent, name, type: "static", consent,
}));

function readSegments(organizationId) {
  const records = JSON.parse(localStorage.getItem(segmentStorageKey(organizationId)) ?? "[]");
  if (!Array.isArray(records)) throw Error("The saved segments could not be read.");
  return records;
}

export function loadSegments(organizationId) {
  let records;
  try { records = readSegments(organizationId); }
  catch { records = []; }
  return records.filter(record => !record.deleted).concat(consentSegments.flatMap(segment => {
    const saved = records.find(record => record.id === segment.id);
    return saved ? [] : [segment];
  }));
}

export function saveSegment(organizationId, segment, { existing = false } = {}) {
  const records = readSegments(organizationId);
  const current = loadSegments(organizationId);
  if (existing && !current.some(record => record.id === segment.id)) throw Error("This segment is unavailable.");
  if (segment.name && !segment.deleted && current.some(record =>
    record.id !== segment.id && record.name.toLowerCase() === segment.name.toLowerCase())) {
    throw Error("This segment name already exists.");
  }
  localStorage.setItem(segmentStorageKey(organizationId), JSON.stringify([...records.filter(record => record.id !== segment.id), segment]));
  if (typeof window !== "undefined") window.dispatchEvent(new Event(segmentCatalogEvent));
}

export function measureSegments(records, metadata, segments) {
  const namesById = new Map(metadata.tagGroups.map(({ id, name }) => [id, name]));
  const byTag = new Map();
  const byContact = new Map();
  const byConsent = new Map();
  const add = (map, key, index) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(index);
  };
  const results = segments.map((segment, index) => {
    for (const id of new Set(segment.tagIds)) if (namesById.has(id)) add(byTag, namesById.get(id), index);
    for (const id of new Set(segment.contactIds)) add(byContact, id, index);
    if (segment.consent) add(byConsent, segment.consent, index);
    return { id: segment.id, count: 0, duplicates: 0, ...(segment.capture && { contactIds: [] }) };
  });
  for (const record of records) {
    if (record.archivedAt) continue;
    const matches = new Set();
    const match = index => {
      if (matches.has(index)) results[index].duplicates++;
      else {
        matches.add(index);
        results[index].count++;
        results[index].contactIds?.push(record.id);
      }
    };
    for (const tag of record.tags.length > 1 ? new Set(record.tags) : record.tags) for (const index of byTag.get(tag) ?? []) match(index);
    for (const index of byContact.get(record.id) ?? []) match(index);
    for (const index of byConsent.get(Object.hasOwn(consentLabels, record.consent) ? record.consent : "unknown") ?? []) match(index);
  }
  return results;
}
