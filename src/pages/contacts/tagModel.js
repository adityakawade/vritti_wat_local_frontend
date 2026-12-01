import { searchText } from "../../services/searchValues.js";
import { tagKey, tagLabel } from "./contactQuery.js";

export const tagSorts = [
  ["name", "Name (A–Z)"], ["reverse", "Name (Z–A)"],
  ["most", "Most contacts"], ["fewest", "Fewest contacts"],
];
const nameOrder = new Intl.Collator(undefined, { sensitivity: "base" });
const caseOrder = new Intl.Collator();
const byName = (a, b) => nameOrder.compare(a.name, b.name) || caseOrder.compare(a.name, b.name);

export function tagNameError(value, tags, original) {
  const name = tagLabel(value);
  if (!name) return "Enter a tag name.";
  if (name.length > 40 || name.includes("|")) return "Use up to 40 characters without the | character.";
  if (tags.some(tag => tag !== original && tagKey(tag) === tagKey(name))) return "This tag already exists.";
  return "";
}

export function tagResults(groups, counts, query, sort) {
  return groups.filter(tag => searchText(tag.name).includes(query)).sort((a, b) => {
    const difference = (counts[b.name] ?? 0) - (counts[a.name] ?? 0);
    if (sort === "most") return difference || byName(a, b);
    if (sort === "fewest") return -difference || byName(a, b);
    return sort === "reverse" ? byName(b, a) : byName(a, b);
  });
}

export function preserveTagIds(metadata, previous) {
  const ids = new Map(previous.tagGroups.map(tag => [tag.name, tag.id]));
  return {
    ...metadata,
    tagGroups: metadata.tagGroups.map(tag => ({ ...tag, id: ids.get(tag.name) ?? crypto.randomUUID() })),
  };
}

export function editTagMetadata(metadata, original, replacement) {
  const tagCounts = new Map(Object.entries(metadata.tagCounts));
  const count = original ? tagCounts.get(original.name) ?? 0 : 0;
  if (original) tagCounts.delete(original.name);
  if (replacement) tagCounts.set(replacement, count);
  const tagGroups = original
    ? metadata.tagGroups.flatMap(tag => tag.id !== original.id ? [tag] : replacement ? [{ ...tag, name: replacement }] : [])
    : [...metadata.tagGroups, { id: crypto.randomUUID(), name: replacement, count: 0 }];
  return { ...metadata, tagGroups, tags: tagGroups.map(tag => tag.name), tagCounts: Object.fromEntries(tagCounts) };
}

export function editTagMembership(contact, name, replacement) {
  if (!contact.tags.includes(name)) return null;
  return { ...contact, tags: [...new Set(contact.tags.flatMap(tag => tag !== name ? [tag] : replacement ? [replacement] : []))] };
}

export function removeTagMemberships(contact, names) {
  const tags = contact.tags.filter(name => !names.has(name));
  return tags.length === contact.tags.length ? null : { ...contact, tags };
}

export function removeTagMetadata(metadata, names) {
  return {
    ...metadata,
    tags: metadata.tags.filter(name => !names.has(name)),
    tagGroups: metadata.tagGroups.filter(tag => !names.has(tag.name)),
    tagCounts: Object.fromEntries(Object.entries(metadata.tagCounts).filter(([name]) => !names.has(name))),
  };
}
