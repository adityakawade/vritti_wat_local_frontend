import { fetchContactMetadata, queryContactDatabase } from "../pages/contacts/contactRepository.js";
import { loadContacts } from "../pages/contacts/contactData.js";
import { usesContactDatabase } from "../pages/contacts/contactStore.js";
import { measureSegments, loadSegments, isSegment } from "./demoSegments.js";
import { readAudienceSnapshot } from "./audienceSnapshots.js";

export async function segmentDefinitions(organizationId, ids) {
  const wanted = new Set(ids.filter(isSegment));
  if (!wanted.size) return [];
  return Promise.all(loadSegments(organizationId).filter(({ id }) => wanted.has(id)).map(async segment =>
    segment.snapshot ? {
      ...segment, tagIds: [], contactIds: await readAudienceSnapshot("segments", organizationId, segment.snapshot) ?? [],
    } : segment));
}

export async function fetchSegmentCounts(organizationId, segments, signal) {
  if (!segments.length) return [];
  const metadata = await fetchContactMetadata(organizationId);
  signal?.throwIfAborted();
  const tags = new Map(metadata.tagGroups.map(({ id, name }) => [id, metadata.tagCounts[name] ?? 0]));
  const results = new Map();
  const pending = segments.filter(segment => {
    if (segment.capture || segment.contactIds || segment.consent) return true;
    const counts = [...new Set(segment.tagIds)].filter(id => tags.has(id)).map(id => tags.get(id));
    if (counts.length > 1) return true;
    results.set(segment.id, { id: segment.id, count: counts[0] ?? 0, duplicates: 0 });
    return false;
  });
  if (pending.length) {
    const measured = usesContactDatabase(organizationId)
      ? await queryContactDatabase({ type: "segmentCounts", segments: pending }, { signal, organizationId })
      : measureSegments(loadContacts({ strict: true, organizationId }).contacts, metadata, pending);
    for (const result of measured) results.set(result.id, result);
  }
  return segments.map(({ id }) => results.get(id));
}
