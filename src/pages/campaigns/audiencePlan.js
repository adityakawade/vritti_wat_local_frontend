import { normalizePhone } from "../contacts/contactData.js";

export const getCampaignAudiences = ({ tags, contacts }) => {
  const groups = new Map(tags.map((tag) => [tag, new Map()]));
  const individuals = [];
  for (const { id, name, phone, consent, tags: contactTags, archivedAt } of contacts) {
    if (archivedAt) continue;
    if (consent !== "opted_in") continue;
    const number = normalizePhone(phone);
    if (!number) continue;
    const recipient = { id, name, number };
    individuals.push(recipient);
    for (const tag of contactTags) {
      const recipients = groups.get(tag);
      if (recipients && !recipients.has(number)) recipients.set(number, recipient);
    }
  }
  const tagGroups = Array.from(groups, ([tag, group]) => ({
    id: `tag:${tag}`,
    name: tag,
    count: group.size,
    recipients: [...group.values()],
  }));
  return { individuals, tagGroups };
};

export const resolveCampaignAudience = ({ individuals, tagGroups }, { groups, contacts }) => {
  const recipients = new Map();
  const selectedGroups = tagGroups.filter(({ id }) => groups.includes(id));
  const sources = [...selectedGroups.map(({ recipients }) => recipients)];
  if (groups.includes("segment:opted-in")) sources.push(individuals);
  const contactIds = new Set(contacts);
  sources.push(individuals.filter(({ id }) => contactIds.has(id)));
  for (const source of sources) {
    for (const recipient of source) {
      if (!recipients.has(recipient.number)) recipients.set(recipient.number, recipient);
    }
  }
  const labels = selectedGroups.map(({ name }) => name);
  if (groups.includes("segment:opted-in")) labels.push("All opted-in contacts");
  if (contacts.length) labels.push("Individual contacts");
  const totalEntries = sources.reduce((total, source) => total + source.length, 0);
  return { name: labels.join(", "), count: recipients.size, totalEntries, recipients: [...recipients.values()] };
};

export const optedInSegment = "segment:opted-in";
export const audienceSegment = metadata => ({
  id: optedInSegment, name: "All opted-in contacts", count: metadata.optedInUnique,
});

export function resolveAudiencePlan(metadata, { groups, contacts }, includeRecipients = false, index) {
  const tagGroups = metadata.tagGroups.filter(({ id }) => groups.includes(id));
  const allOptedIn = groups.includes(optedInSegment);
  if (!includeRecipients && !contacts.length) {
    if (!tagGroups.length) return allOptedIn
      ? { name: audienceSegment(metadata).name, count: metadata.optedInUnique, totalEntries: metadata.optedInEntries }
      : { name: "", count: 0, totalEntries: 0 };
    if (tagGroups.length === 1 && !allOptedIn) {
      const [{ name, count }] = tagGroups;
      return { name, count, totalEntries: count };
    }
  }
  if (!includeRecipients && groups.length === 0) {
    return { name: "Individual contacts", count: new Set(contacts.map(({ number }) => number)).size, totalEntries: contacts.length };
  }

  const selected = new Set(contacts.map(({ id }) => id));
  const tags = new Set(tagGroups.map(({ name }) => name));
  const relevant = index.filter(record => allOptedIn || selected.has(record.id) || record.tags.some(tag => tags.has(tag)));
  const projected = getCampaignAudiences({
    tags: [...tags],
    contacts: relevant.map(({ number, ...record }) => ({ ...record, phone: number, consent: "opted_in" })),
  });
  const ids = new Map(tagGroups.map(({ name, id }) => [name, id]));
  for (const group of projected.tagGroups) group.id = ids.get(group.name);
  const { recipients, ...summary } = resolveCampaignAudience(projected, { groups, contacts: [...selected] });
  return includeRecipients ? { ...summary, recipients } : summary;
}

export function countAudienceMemberships(records, metadata, { groups, contacts }) {
  const tags = new Set(metadata.tagGroups.filter(({ id }) => groups.includes(id)).map(({ name }) => name));
  const selected = new Set(contacts.map(({ id }) => id));
  const optedIn = groups.includes(optedInSegment);
  const ineligible = new Set();
  let memberships = 0;
  for (const contact of records) {
    if (contact.archivedAt) continue;
    const phone = normalizePhone(contact.phone);
    const eligible = contact.consent === "opted_in" && phone;
    const matches = Number(selected.has(contact.id)) + Number(Boolean(optedIn && eligible)) +
      contact.tags.filter(tag => tags.has(tag)).length;
    if (!matches) continue;
    memberships += matches;
    if (!eligible) ineligible.add(phone || contact.id);
  }
  return { memberships, ineligible: ineligible.size };
}

export function eligibleIndividualSelection(selection, index) {
  const ids = new Set(selection.contacts.map(({ id }) => id));
  return { ...selection, contacts: index.filter(({ id }) => ids.has(id)) };
}

