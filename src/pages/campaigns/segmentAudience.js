import { normalizePhone } from "../contacts/contactData.js";
import { measureSegments } from "../../services/demoSegments.js";
import { optedInSegment } from "./audiencePlan.js";

export function resolveSegmentCampaign(records, metadata, selection, segments, includeRecipients) {
  const selected = new Set(selection.groups);
  const individualIds = new Set(selection.contacts.map(({ id }) => id));
  const tags = metadata.tagGroups.filter(({ id }) => selected.has(id));
  const tagNames = new Set(tags.map(({ name }) => name));
  const allOptedIn = selected.has(optedInSegment);
  const membershipCounts = new Map();
  for (const { contactIds } of measureSegments(records, metadata, segments.map(segment => ({ ...segment, capture: true })))) {
    for (const id of contactIds) membershipCounts.set(id, (membershipCounts.get(id) ?? 0) + 1);
  }
  const recipients = new Map();
  const ineligible = new Set();
  let totalEntries = 0;
  let memberships = 0;
  for (const { id, name, phone, consent, tags: contactTags, archivedAt } of records) {
    if (archivedAt) continue;
    const number = normalizePhone(phone);
    const eligible = consent === "opted_in" && number;
    const matches = (membershipCounts.get(id) ?? 0) + Number(individualIds.has(id)) +
      Number(Boolean(allOptedIn && eligible)) + contactTags.filter(tag => tagNames.has(tag)).length;
    if (!matches) continue;
    memberships += matches;
    if (eligible) {
      totalEntries += matches;
      if (!recipients.has(number)) recipients.set(number, { id, name, number });
    } else ineligible.add(number || id);
  }
  const labels = [...tags.map(({ name }) => name), ...segments.map(({ name }) => name)];
  if (allOptedIn) labels.push("All opted-in contacts");
  if (individualIds.size) labels.push("Individual contacts");
  return {
    name: labels.join(", "), count: recipients.size, totalEntries, memberships, ineligible: ineligible.size,
    ...(includeRecipients && { recipients: [...recipients.values()] }),
  };
}
