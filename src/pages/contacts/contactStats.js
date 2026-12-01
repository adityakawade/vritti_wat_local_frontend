import { timestamp } from "../../services/searchValues.js";
import { consentLabels, normalizePhone } from "./contactData.js";
import { countryCode } from "./contactQuery.js";

export function buildIndexes({ contacts, tags }) {
  const tagCounts = new Map(tags.map(tag => [tag, 0]));
  const consentCounts = { unknown: 0, opted_in: 0, opted_out: 0 };
  const eligibleByTag = new Map(tags.map(tag => [tag, new Set()]));
  const eligiblePhones = new Set();
  const countries = new Set();
  const audience = [];
  let hasDates = false;
  let total = 0;
  for (const contact of contacts) {
    if (contact.archivedAt) continue;
    total++;
    const consent = Object.hasOwn(consentLabels, contact.consent) ? contact.consent : "unknown";
    consentCounts[consent]++;
    const country = countryCode(contact.phone);
    if (country) countries.add(country);
    hasDates ||= Number.isFinite(timestamp(contact.createdAt));
    for (const tag of contact.tags) if (tagCounts.has(tag)) tagCounts.set(tag, tagCounts.get(tag) + 1);
    const number = consent === "opted_in" ? normalizePhone(contact.phone) : "";
    if (!number) continue;
    audience.push({ id: contact.id, name: contact.name, number, tags: contact.tags });
    eligiblePhones.add(number);
    for (const tag of contact.tags) eligibleByTag.get(tag)?.add(number);
  }
  return {
    audience,
    metadata: {
      tags, total, countries: [...countries].sort(), hasDates, consentCounts,
      tagCounts: Object.fromEntries(tagCounts),
      tagGroups: tags.map(name => ({ id: "tag:" + name, name, count: eligibleByTag.get(name).size })),
      optedInEntries: audience.length, optedInUnique: eligiblePhones.size,
    },
  };
}

function eligibleGroups(records) {
  const phones = new Map();
  for (const record of records) {
    if (record.archivedAt || record.consent !== "opted_in") continue;
    const phone = normalizePhone(record.phone);
    if (!phone) continue;
    const tags = phones.get(phone) ?? new Set();
    for (const tag of record.tags) tags.add(tag);
    phones.set(phone, tags);
  }
  return phones;
}

// Import updates retain the phone, so all records affected by a unique-phone count
// are already available from the batch's phone-index lookups.
export function updateImportMetadata(previous, tags, before, changes) {
  const entries = new Map(before.map(record => [record.id, record]));
  const tagCounts = new Map(Object.entries(previous.tagCounts));
  const eligibleCounts = new Map(previous.tagGroups.map(({ name, count }) => [name, count]));
  const consentCounts = { ...previous.consentCounts };
  const countries = new Set(previous.countries);
  let total = previous.total;
  let hasDates = previous.hasDates;
  let optedInEntries = previous.optedInEntries;
  function count(record, delta) {
    if (record.archivedAt) return;
    total += delta;
    const consent = Object.hasOwn(consentLabels, record.consent) ? record.consent : "unknown";
    consentCounts[consent] += delta;
    if (consent === "opted_in" && normalizePhone(record.phone)) optedInEntries += delta;
    for (const tag of record.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + delta);
  }
  for (const record of changes) {
    const old = entries.get(record.id);
    if (old) count(old, -1);
    count(record, 1);
    entries.set(record.id, record);
    const country = countryCode(record.phone);
    if (country) countries.add(country);
    hasDates ||= Number.isFinite(timestamp(record.createdAt));
  }
  const oldPhones = eligibleGroups(before);
  const newPhones = eligibleGroups(entries.values());
  for (const groups of oldPhones.values()) for (const tag of groups) eligibleCounts.set(tag, (eligibleCounts.get(tag) ?? 0) - 1);
  for (const groups of newPhones.values()) for (const tag of groups) eligibleCounts.set(tag, (eligibleCounts.get(tag) ?? 0) + 1);
  return {
    tags, total, hasDates, consentCounts, countries: [...countries].sort(),
    tagCounts: Object.fromEntries(tags.map(tag => [tag, tagCounts.get(tag) ?? 0])),
    tagGroups: tags.map(name => ({ id: "tag:" + name, name, count: eligibleCounts.get(name) ?? 0 })),
    optedInEntries, optedInUnique: previous.optedInUnique + newPhones.size - oldPhones.size,
  };
}

