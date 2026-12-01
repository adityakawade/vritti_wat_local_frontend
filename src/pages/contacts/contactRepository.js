import { buildIndexes } from "./contactStats.js";
import { demoOrganizationId } from "../../services/demoSettings.js";
import { localCalendarDate, phoneQuery, searchText } from "../../services/searchValues.js";
import { contactOrganization, contactStorageKey, contactWorkspaceKey, loadContacts, saveContacts } from "./contactData.js";
import { contactPage, queryContacts } from "./contactQuery.js";
import { prepareContactDatabase, readContactData, readContactWorkspace, updateContactDatabase, updateTagDatabase, usesContactDatabase } from "./contactStore.js";

const metadataKey = "campaign-platform-demo-contact-metadata";
const audienceKey = "campaign-platform-demo-contact-audience";
const cachedIndexes = new Map();
const cachedMetadata = new Map();

const seed = buildIndexes({ contacts: [], tags: [] });
export const emptyContactMetadata = {
  tags: [], total: null, countries: [], hasDates: false, consentCounts: {}, tagCounts: {}, tagGroups: [],
  optedInEntries: 0, optedInUnique: 0,
};

function readIndex(key, organizationId) {
  try {
    return JSON.parse(localStorage.getItem(contactWorkspaceKey(key, organizationId)));
  } catch {
    return null;
  }
}

function hasSavedContacts(organizationId) {
  try {
    for (let index = 0; index < localStorage.length; index++) {
      if (localStorage.key(index) === contactWorkspaceKey(contactStorageKey, organizationId)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function writeIndex(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    try { localStorage.removeItem(key); } catch { /* Storage may be unavailable. */ }
  }
}

function indexContacts(data, organizationId = contactOrganization()) {
  const indexes = buildIndexes(data);
  writeIndex(contactWorkspaceKey(metadataKey, organizationId), indexes.metadata);
  writeIndex(contactWorkspaceKey(audienceKey, organizationId), indexes.audience);
  return indexes;
}

export function readContactMetadata(organizationId = contactOrganization()) {
  if (usesContactDatabase(organizationId)) return cachedMetadata.get(organizationId) ?? null;
  if (hasSavedContacts(organizationId)) return readIndex(metadataKey, organizationId);
  return organizationId === demoOrganizationId ? seed.metadata : { ...emptyContactMetadata, total: 0 };
}

export function getContactMetadata(organizationId = contactOrganization()) {
  return readContactMetadata(organizationId) ?? indexContacts(loadContacts({ strict: true, organizationId }), organizationId).metadata;
}

export function readAudienceIndex(organizationId = contactOrganization()) {
  if (hasSavedContacts(organizationId)) return readIndex(audienceKey, organizationId) ?? indexContacts(loadContacts({ strict: true, organizationId }), organizationId).audience;
  return organizationId === demoOrganizationId ? seed.audience : [];
}

export function commitContactData(data) {
  if (!saveContacts(data)) throw Error("Browser storage is full or unavailable. Changes could not be saved.");
  return indexContacts(data).metadata;
}

async function getDatabaseIndexes(organizationId) {
  const { version } = await readContactWorkspace(organizationId);
  const cached = cachedIndexes.get(organizationId);
  if (cached?.version === version) return cached;
  const data = await readContactData(organizationId);
  const indexes = { ...buildIndexes(data), version: data.version };
  cachedIndexes.set(organizationId, indexes);
  return indexes;
}

export async function fetchContactMetadata(organizationId = contactOrganization()) {
  if (!usesContactDatabase(organizationId)) return getContactMetadata(organizationId);
  const workspace = await readContactWorkspace(organizationId);
  const metadata = workspace.metadata ?? (await getDatabaseIndexes(organizationId)).metadata;
  cachedMetadata.set(organizationId, metadata);
  return metadata;
}

export async function fetchAudienceIndex(organizationId = contactOrganization()) {
  return usesContactDatabase(organizationId) ? (await getDatabaseIndexes(organizationId)).audience : readAudienceIndex(organizationId);
}

export async function saveContactChanges(data, changedContacts, organizationId = contactOrganization()) {
  await prepareContactDatabase(organizationId);
  const metadata = await updateContactDatabase(data, changedContacts, organizationId);
  cachedMetadata.set(organizationId, metadata);
  return metadata;
}

export async function saveTagChange(change) {
  const organizationId = contactOrganization();
  await prepareContactDatabase(organizationId);
  const metadata = await updateTagDatabase(change, organizationId);
  cachedMetadata.set(organizationId, metadata);
  return metadata;
}

export function contactSearchIntent(text, filters) {
  const query = searchText(text);
  const digits = phoneQuery(query);
  const length = digits ? digits.length : [...query].filter(character => /[\p{L}\p{N}]/u.test(character)).length;
  const from = filters.from && localCalendarDate(filters.from);
  const to = filters.to && localCalendarDate(filters.to);
  if ((filters.from && !from) || (filters.to && !to) || (from && to && from > to)) {
    return { active: false, query, invalidDates: true };
  }
  const filtered = Boolean(filters.tags.length || filters.tagged || filters.consent || filters.country || from || to);
  return { active: filtered || length >= 2, query, tooShort: Boolean(query && length < 2 && !filtered) };
}

export function matchingContacts(criteria, data) {
  if (!contactSearchIntent(criteria.query, criteria.filters).active) return [];
  return queryContacts((data ?? loadContacts({ strict: true })).contacts, criteria.query, criteria.filters, criteria.sort);
}

// Local storage is the mock data source. The caller only receives one page.
export function queryContactDatabase(request, { signal, organizationId = contactOrganization() } = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./contactSearchWorker.js", import.meta.url), { type: "module" });
    function finish(result, error) {
      worker.terminate();
      signal?.removeEventListener("abort", abort);
      if (error) reject(error);
      else {
        if (result.metadata) cachedMetadata.set(organizationId, result.metadata);
        resolve(result);
      }
    }
    const abort = () => finish(null, signal.reason);
    if (signal?.aborted) return abort();
    signal?.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }) => finish(data.result, data.error && Error(data.error));
    worker.onerror = () => finish(null, Error("Unable to search the contact database."));
    try { worker.postMessage({ ...request, organizationId }); } catch (error) { finish(null, error); }
  });
}

export async function searchContactPage(criteria, { signal } = {}) {
  if (!contactSearchIntent(criteria.query, criteria.filters).active) {
    return { ...contactPage([], 1, criteria.size), total: 0, metadata: readContactMetadata() };
  }
  if (usesContactDatabase()) return queryContactDatabase({ type: "contacts", criteria }, { signal });
  const data = loadContacts({ strict: true });
  const matches = matchingContacts(criteria, data);
  return {
    ...contactPage(matches, criteria.page, criteria.size),
    total: matches.length,
    version: 1,
    metadata: readContactMetadata() ?? indexContacts(data).metadata,
  };
}
