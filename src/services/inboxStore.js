import { summarizeThread, inboxActivity, threadIdentity, inboxEvent, canAccessThread } from "./inboxModel.js";
import { normalizePhone } from "../pages/contacts/contactData.js";

const databaseName = "campaign-platform-demo-inbox-history";
let database;
const request = operation => new Promise((resolve, reject) => {
  operation.onsuccess = () => resolve(operation.result);
  operation.onerror = () => reject(operation.error);
});

function open() {
  if (!database) database = new Promise((resolve, reject) => {
    const opening = indexedDB.open(databaseName, 1);
    opening.onupgradeneeded = () => {
      const db = opening.result;
      db.createObjectStore("threads").createIndex("organization", "organizationId");
      db.createObjectStore("messages");
      db.createObjectStore("imports");
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  }).catch(error => { database = undefined; throw error; });
  return database;
}

async function transact(names, mode, operation) {
  const db = await open();
  const tx = db.transaction(names, mode);
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error ?? Error("Inbox storage was interrupted."));
  });
  try {
    const value = await operation(...names.map(name => tx.objectStore(name)));
    await done;
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* The transaction already ended. */ }
    await done.catch(() => { });
    throw error;
  }
}

function notify(organizationId, id) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(inboxEvent, { detail: { organizationId, id } }));
}

const messageOrder = (a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0);

async function writeThread(threads, histories, key, current, messages) {
  const sorted = messages.sort(messageOrder);
  const summary = summarizeThread(current, sorted);
  threads.put(summary, key);
  histories.put(sorted, key);
  return summary;
}

export function importLegacyInbox(organizationId, records, memberId) {
  return transact(["threads", "messages", "imports"], "readwrite", async (threads, histories, imports) => {
    const marker = [organizationId, "legacy-v1"];
    if (await request(imports.get(marker))) return;
    for (const record of records) {
      const phone = normalizePhone(record.phone);
      const id = phone && record.senderId != null ? threadIdentity(phone, record.senderId) : record.id;
      const key = [organizationId, id];
      const existing = await request(threads.get(key));
      const history = existing ? await request(histories.get(key)) : [];
      const original = record.messages ?? [];
      const seededCampaign = record.id?.startsWith("inbox-demo-v1:conversation:") && record.campaignId && original[0]?.type === "template";
      const outboundId = seededCampaign ? "campaign:" + record.campaignId : null;
      const repaired = original.map((message, index) => {
        if (outboundId && index === 0) return { ...message, id: outboundId, campaignId: record.campaignId, campaignName: record.campaign };
        if (outboundId && message.from === "customer") return { ...message, replyTo: outboundId };
        return message;
      });
      const combined = new Map([...repaired, ...history].map(message => [message.id, message]));
      const assignment = record.assignedTo === "me" ? memberId : record.assignedTo;
      const notes = (record.notes ?? []).map((note, index) => typeof note === "string"
        ? { id: record.id + ":note:" + index, text: note } : note);
      await writeThread(threads, histories, key, {
        ...record, ...existing, id, organizationId, assignedTo: existing?.assignedTo ?? assignment,
        status: (existing?.status ?? record.status) === "closed" ? "resolved" : existing?.status ?? record.status,
        notes: existing ? [...(existing.notes ?? []), ...notes.filter(note => !existing.notes?.some(item => item.id === note.id))] : notes,
      }, [...combined.values()]);
    }
    imports.put(true, marker);
  });
}

export const listInboxThreads = organizationId => transact(["threads"], "readonly", threads =>
  request(threads.index("organization").getAll(organizationId)));

export const readInboxThread = (organizationId, id) => transact(["threads"], "readonly", threads =>
  request(threads.get([organizationId, id])));

export function loadThreadMessages(organizationId, id, actor) {
  return transact(["threads", "messages"], "readonly", async (threads, histories) => {
    const key = [organizationId, id];
    const thread = await request(threads.get(key));
    return thread && canAccessThread(thread, actor) ? await request(histories.get(key)) ?? [] : [];
  });
}

async function updateStoredThread(threads, histories, organizationId, id, actor, update) {
  const key = [organizationId, id];
  const thread = await request(threads.get(key));
  if (!thread || !canAccessThread(thread, actor)) throw Error("This conversation is unavailable.");
  const messages = await request(histories.get(key)) ?? [];
  const next = update({ ...thread, messages });
  return writeThread(threads, histories, key, next, [...next.messages, ...inboxActivity(thread, next, actor)]);
}

export async function changeInboxThread(organizationId, id, actor, update) {
  const value = await transact(["threads", "messages"], "readwrite", (threads, histories) =>
    updateStoredThread(threads, histories, organizationId, id, actor, update));
  notify(organizationId, id);
  return value;
}

export async function assignInboxThreads(organizationId, ids, actor, memberId) {
  if (!actor.admin || !actor.eligible.some(member => member.id === memberId &&
    (!member.organizationId || member.organizationId === organizationId))) throw Error("Choose an eligible agent.");
  const unique = [...new Set(ids)];
  if (!unique.length || unique.length > 50) throw Error("Select up to 50 conversations on the current page.");
  const changed = await transact(["threads", "messages"], "readwrite", async (threads, histories) => {
    const rows = [];
    for (const id of unique) rows.push(await updateStoredThread(threads, histories, organizationId, id, actor,
      thread => ({ ...thread, assignedTo: memberId })));
    return rows;
  });
  notify(organizationId);
  return changed;
}

export async function backfillInboxWaiting(organizationId, records) {
  const missing = records.filter(row => !Object.hasOwn(row, "waitingSince"));
  for (let offset = 0; offset < missing.length; offset += 100) {
    await transact(["threads", "messages"], "readwrite", async (threads, histories) => {
      for (const { id } of missing.slice(offset, offset + 100)) {
        const key = [organizationId, id];
        const thread = await request(threads.get(key));
        if (!thread || Object.hasOwn(thread, "waitingSince")) continue;
        const history = await request(histories.get(key)) ?? [];
        threads.put(summarizeThread(thread, history), key);
      }
    });
  }
  return missing.length ? listInboxThreads(organizationId) : null;
}

export async function appendInboxEvents(organizationId, events) {
  const changed = new Set();
  await transact(["threads", "messages"], "readwrite", async (threads, histories) => {
    for (const { customer, senderId, senderNumber, message, guard } of events) {
      const phone = normalizePhone(customer.phone);
      if (!phone || senderId == null) continue;
      const id = threadIdentity(phone, senderId);
      const key = [organizationId, id];
      const current = await request(threads.get(key)) ?? {
        id, organizationId, contactId: customer.id, name: customer.name || phone, phone,
        senderId, senderNumber, assignedTo: "unassigned", status: "open", replyMode: "manual", notes: [],
        tags: customer.tags ?? [], optedIn: customer.consent === "opted_in",
      };
      guard?.(current);
      const messages = await request(histories.get(key)) ?? [];
      const existing = messages.findIndex(item => item.id === message.id);
      if (existing < 0) messages.push(message);
      else if (!messages[existing].template && message.template) messages[existing] = { ...messages[existing], template: message.template };
      else continue;
      await writeThread(threads, histories, key, current, messages);
      changed.add(id);
    }
  });
  if (changed.size) notify(organizationId, changed.size === 1 ? changed.values().next().value : undefined);
}

export function campaignImported(organizationId, id) {
  return transact(["imports"], "readonly", imports => request(imports.get([organizationId, "campaign:" + id])));
}

export function markCampaignImported(organizationId, id) {
  return transact(["imports"], "readwrite", imports => request(imports.put(true, [organizationId, "campaign:" + id])));
}
