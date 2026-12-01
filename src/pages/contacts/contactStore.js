import { archiveMatches, archiveRecord } from "../../services/archiveModel.js";
import { contactOrganization, contactStorageKey, contactWorkspaceKey, loadContacts, normalizePhone } from "./contactData.js";
import { buildIndexes, updateImportMetadata } from "./contactStats.js";
import { editTagMembership, editTagMetadata, preserveTagIds, removeTagMemberships, removeTagMetadata, tagNameError } from "./tagModel.js";

const workspaceKey = "campaign-platform-demo-contact-db-ready";
const databases = new Map();
const ready = new Set();

export function usesContactDatabase(organizationId = contactOrganization()) {
  if (ready.has(organizationId)) return true;
  try { return localStorage.getItem(contactWorkspaceKey(workspaceKey, organizationId)) === "yes"; } catch { return false; }
}

function openDatabase(organizationId) {
  if (!databases.has(organizationId)) databases.set(organizationId, new Promise((resolve, reject) => {
    const request = indexedDB.open(contactWorkspaceKey(contactStorageKey, organizationId), 2);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (!oldVersion) {
        request.result.createObjectStore("contacts", { keyPath: "id" }).createIndex("phone", "phone");
        request.result.createObjectStore("workspace");
      }
      request.transaction.objectStore("contacts").createIndex("archivedAt", "archivedAt");
    };
    request.onblocked = () => reject(Error("Close other app tabs to finish updating the contacts database."));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); databases.delete(organizationId); };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => { databases.delete(organizationId); throw error; }));
  return databases.get(organizationId);
}

const requestResult = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function transaction(mode, run, organizationId = contactOrganization()) {
  const db = await openDatabase(organizationId);
  const tx = db.transaction(["contacts", "workspace"], mode);
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error ?? Error("The contact transaction was aborted."));
  });
  try {
    const result = await run(tx.objectStore("contacts"), tx.objectStore("workspace"));
    await done;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* The transaction may already be closed. */ }
    await done.catch(() => { });
    throw error;
  }
}

export async function prepareContactDatabase(organizationId = contactOrganization()) {
  if (usesContactDatabase(organizationId)) return;
  await transaction("readwrite", async (contacts, workspace) => {
    if (await requestResult(workspace.get("state"))) return;
    const legacy = loadContacts({ strict: true, organizationId });
    for (const contact of legacy.contacts) contacts.put({ ...contact, phone: normalizePhone(contact.phone) || contact.phone });
    workspace.put({ tags: legacy.tags, version: 1, metadata: buildIndexes(legacy).metadata }, "state");
  }, organizationId);
  localStorage.setItem(contactWorkspaceKey(workspaceKey, organizationId), "yes");
  ready.add(organizationId);
}

export async function readContactData(organizationId = contactOrganization()) {
  if (!usesContactDatabase(organizationId)) return { ...loadContacts({ strict: true, organizationId }), version: 1 };
  return readStoredContactData(organizationId);
}

export function readStoredContactData(organizationId) {
  return transaction("readonly", async (contacts, workspace) => {
    const [state, records] = await Promise.all([requestResult(workspace.get("state")), requestResult(contacts.getAll())]);
    return { ...state, contacts: records };
  }, organizationId);
}

export async function readContactWorkspace(organizationId) {
  return transaction("readonly", (_, workspace) => requestResult(workspace.get("state")), organizationId);
}

export function updateContactDatabase(data, changedContacts, organizationId) {
  return transaction("readwrite", async (contacts, workspace) => {
    const state = await requestResult(workspace.get("state"));
    if (state.version !== data.version) throw Error("Contacts changed while saving. Try again.");
    for (const contact of changedContacts) contacts.put(contact);
    const indexes = buildIndexes(data).metadata;
    const metadata = preserveTagIds(indexes, state.metadata ?? { tagGroups: state.tags.map(name => ({ name, id: "tag:" + name })) });
    workspace.put({ tags: data.tags, version: state.version + 1, metadata }, "state");
    return metadata;
  }, organizationId);
}

export function updateTagDatabase({ original, originals = original ? [original] : [], name }, organizationId) {
  return transaction("readwrite", async (contacts, workspace) => {
    const state = await requestResult(workspace.get("state"));
    const metadata = state.metadata ?? buildIndexes({ tags: state.tags, contacts: await requestResult(contacts.getAll()) }).metadata;
    const currentNames = new Map(metadata.tagGroups.map(tag => [tag.id, tag.name]));
    if (originals.some(tag => currentNames.get(tag.id) !== tag.name)) {
      throw Error("A tag changed while you were editing. Reopen the action and try again.");
    }
    if (name !== null) {
      const error = tagNameError(name, state.tags, original?.name);
      if (error) throw Error(error);
    }
    const names = new Set(originals.map(tag => tag.name));
    if (originals.length) {
      for (const contact of await requestResult(contacts.getAll())) {
        const changed = name === null ? removeTagMemberships(contact, names) : editTagMembership(contact, original.name, name);
        if (changed) contacts.put(changed);
      }
    }
    const next = name === null ? removeTagMetadata(metadata, names) : editTagMetadata(metadata, original, name);
    workspace.put({ tags: next.tags, version: state.version + 1, metadata: next }, "state");
    return next;
  }, organizationId);
}

export function importContactBatch(rows, apply, organizationId) {
  return transaction("readwrite", async (contacts, workspace) => {
    const stateRequest = workspace.get("state");
    const phoneIndex = contacts.index("phone");
    const phones = new Set(rows.filter(row => row.kind !== "invalid" && row.kind !== "repeated").map(row => row.phone));
    const [state, existing] = await Promise.all([
      requestResult(stateRequest),
      Promise.all([...phones].map(phone => requestResult(phoneIndex.getAll(phone)))),
    ]);
    const previous = existing.flat();
    const { data, changedContacts, ...summary } = apply({ tags: state.tags, contacts: previous });
    if (summary.inserted || summary.updated) {
      const baseline = state.metadata ?? buildIndexes({ tags: state.tags, contacts: await requestResult(contacts.getAll()) }).metadata;
      for (const contact of changedContacts) contacts.put(contact);
      const metadata = preserveTagIds(updateImportMetadata(baseline, data.tags, previous, changedContacts), baseline);
      workspace.put({ tags: data.tags, version: state.version + 1, metadata }, "state");
    }
    return summary;
  }, organizationId);
}
export async function readInboxContact(organizationId, id, phone) {
  if (!usesContactDatabase(organizationId)) {
    const data = loadContacts({ strict: true, organizationId });
    return data.contacts.find(item => item.id === id) ?? data.contacts.find(item => normalizePhone(item.phone) === phone);
  }
  return transaction("readonly", async contacts => {
    const byId = id == null ? undefined : await requestResult(contacts.get(id));
    return byId ?? await requestResult(contacts.index("phone").get(phone));
  }, organizationId);
}

export function readArchivedContacts(organizationId, { query = "", page = 1, size = 25, oldest = false, selection = false, ids } = {}) {
  return transaction("readonly", async contacts => {
    const index = contacts.index("archivedAt");
    const total = await requestResult(index.count());
    const records = [];
    let matching = 0;
    const offset = (page - 1) * size;
    const selected = ids ? new Set(ids) : null;
    const filtered = Boolean(query || selected);
    if (!size && !selection) return { records, matching: total, total };
    await new Promise((resolve, reject) => {
      const request = index.openCursor(null, oldest ? "next" : "prev");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || (!filtered && !selection && records.length >= size)) { resolve(); return; }
        if (!filtered && !selection && matching === 0 && offset) {
          matching = offset;
          cursor.advance(offset);
          return;
        }
        const record = cursor.value;
        if ((!selected || selected.has(record.id)) && archiveMatches(record, query)) {
          if (selection) records.push({ id: record.id, archivedAt: record.archivedAt });
          else if (matching >= offset && records.length < size) records.push(record);
          matching++;
        }
        cursor.continue();
      };
    });
    return { records, matching: filtered ? matching : total, total };
  }, organizationId);
}

export function updateContactArchive(targets, organizationId, archivedAt, actor) {
  return transaction("readwrite", async (contacts, workspace) => {
    const state = await requestResult(workspace.get("state"));
    const original = await Promise.all(targets.map(({ id }) => requestResult(contacts.get(id))));
    const recordsByPhone = new Map(await Promise.all([...new Set(original.filter(Boolean).map(record => record.phone))]
      .map(async phone => [phone, await requestResult(contacts.index("phone").getAll(phone))])));
    const activePhones = new Set([...recordsByPhone]
      .filter(([, records]) => records.some(record => !record.archivedAt)).map(([phone]) => phone));
    const changed = [];
    const successful = [];
    const failed = [];
    for (const [index, target] of targets.entries()) {
      const record = original[index];
      if (!record || record.archivedAt && target.archivedAt !== undefined && record.archivedAt !== target.archivedAt) {
        failed.push(target.id);
        continue;
      }
      if (!archivedAt && record.archivedAt && activePhones.has(record.phone)) {
        failed.push(target.id);
        continue;
      }
      const next = archiveRecord(record, archivedAt, actor);
      if (!archivedAt) activePhones.add(record.phone);
      if (next !== record) changed.push(next);
      successful.push(target.id);
    }
    if (changed.length) {
      const phones = new Set(changed.map(contact => contact.phone));
      const previous = [...phones].flatMap(phone => recordsByPhone.get(phone));
      const baseline = state.metadata ?? buildIndexes({ tags: state.tags, contacts: await requestResult(contacts.getAll()) }).metadata;
      for (const record of changed) contacts.put(record);
      const metadata = preserveTagIds(updateImportMetadata(baseline, state.tags, previous, changed), baseline);
      workspace.put({ ...state, version: state.version + 1, metadata }, "state");
    }
    return { successful, failed };
  }, organizationId);
}
