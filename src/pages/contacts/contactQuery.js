import { normalizePhone } from "./contactData.js";
import { localCalendarDate, phoneMatches, phoneQuery, searchText, timestamp } from "../../services/searchValues.js";

export const defaultFilters = { tags: [], match: "any", tagged: "", consent: "", country: "", from: "", to: "" };
export const sortOptions = [
  ["newest", "Newest first"], ["oldest", "Oldest first"], ["name", "Name A–Z"], ["name-desc", "Name Z–A"],
];
const twoDigitCodes = new Set("20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 90 91 92 93 94 95 98".split(" "));
export function countryCode(phone) {
  const digits = normalizePhone(phone).slice(1);
  if (!digits) return "";
  if (/^[17]/.test(digits)) return "+" + digits[0];
  const prefix = digits.slice(0, 2);
  return "+" + (twoDigitCodes.has(prefix) ? prefix : digits.slice(0, 3));
}

export function queryContacts(contacts, search, filters, sort) {
  const query = searchText(search);
  const digits = phoneQuery(query);
  const start = filters.from ? localCalendarDate(filters.from) : null;
  const end = filters.to ? localCalendarDate(filters.to) : null;
  if ((filters.from && !start) || (filters.to && !end) || (start && end && start > end)) return [];
  if (end) end.setDate(end.getDate() + 1);
  const matches = contacts.filter(contact => {
    if (contact.archivedAt) return false;
    if (query && !searchText(contact.name).includes(query) && !phoneMatches(contact.phone, digits)) return false;
    if (filters.consent && (contact.consent || "unknown") !== filters.consent) return false;
    if (filters.country && countryCode(contact.phone) !== filters.country) return false;
    if (filters.tagged && Boolean(contact.tags?.length) !== (filters.tagged === "tagged")) return false;
    if (filters.tags.length) {
      const hasTag = tag => contact.tags?.includes(tag);
      if (!(filters.match === "all" ? filters.tags.every(hasTag) : filters.tags.some(hasTag))) return false;
    }
    if (start !== null || end) {
      const created = timestamp(contact.createdAt);
      if (!Number.isFinite(created) || (start && created < +start) || (end && created >= +end)) return false;
    }
    return true;
  });
  return matches.sort((a, b) => {
    if (sort === "name" || sort === "name-desc") return String(a.name ?? "").localeCompare(String(b.name ?? "")) * (sort === "name" ? 1 : -1);
    const first = timestamp(a.createdAt);
    const second = timestamp(b.createdAt);
    if (!Number.isFinite(first)) return Number.isFinite(second) ? 1 : 0;
    if (!Number.isFinite(second)) return -1;
    return (first - second) * (sort === "oldest" ? 1 : -1);
  });
}

export function contactPage(records, requestedPage, size) {
  const pages = Math.max(1, Math.ceil(records.length / size));
  const page = Math.min(requestedPage, pages);
  const offset = (page - 1) * size;
  return { records: records.slice(offset, offset + size), page, pages, from: records.length ? offset + 1 : 0, to: Math.min(offset + size, records.length) };
}

export const tagLabel = value => value.trim().replace(/\s+/g, " ");
export const tagKey = value => tagLabel(value).toLowerCase();

export function tagCatalog(tags) {
  const originals = new Set(tags);
  const known = new Map(tags.map(tag => [tagKey(tag), tag]));
  return {
    resolve(tag) {
      const name = tagLabel(tag);
      if (!name || name.includes("|")) return "";
      const key = tagKey(name);
      if (originals.has(tag)) return tag;
      if (!known.has(key)) {
        known.set(key, name);
        originals.add(name);
      }
      return known.get(key);
    },
    values: () => [...originals],
  };
}
