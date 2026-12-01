import { readAudienceSnapshot } from "./audienceSnapshots.js";
import { campaignsForOrganization, loadCampaigns, saveCampaigns } from "./demoCampaigns.js";
import { demoOrganizationId, loadSettings, whatsAppAccountsForOrganization } from "./demoSettings.js";
import { loadTemplates, templatesForOrganization } from "./demoTemplates.js";
import { contactWorkspaceKey, normalizePhone } from "../pages/contacts/contactData.js";
import { prepareContactDatabase, readContactData } from "../pages/contacts/contactStore.js";
import { saveContactChanges } from "../pages/contacts/contactRepository.js";
import { buildInboxConversation, day, inboxCampaigns, inboxSeedId, inboxSeedSize, minute, seedContact, syntheticPhone } from "../mocks/inbox.js";

const campaignSlots = 36;
export const inboxStorageKey = organizationId => contactWorkspaceKey("campaign-platform-demo-inbox", organizationId);
const pendingSeeds = new Map();

function readInbox(organizationId) {
  const saved = JSON.parse(localStorage.getItem(inboxStorageKey(organizationId)) ?? "null");
  if (saved === null) return { conversations: [] };
  if (Array.isArray(saved)) return { conversations: saved };
  if (!Array.isArray(saved.conversations)) throw Error("Saved conversations are unavailable.");
  return saved;
}

function belongsTo(conversation, organizationId) {
  return (conversation.organizationId ?? demoOrganizationId) === organizationId;
}

function visibleInbox(records, organizationId) {
  return records.filter(conversation => belongsTo(conversation, organizationId)).sort((a, b) =>
    (b.updatedAt ?? b.messages.at(-1)?.timestamp ?? 0) - (a.updatedAt ?? a.messages.at(-1)?.timestamp ?? 0));
}

export function loadInbox(organizationId) {
  return visibleInbox(readInbox(organizationId).conversations, organizationId);
}

export function updateInboxConversation(organizationId, id, update) {
  const saved = readInbox(organizationId);
  const conversations = saved.conversations.map(conversation =>
    conversation.id === id && belongsTo(conversation, organizationId) ? update(conversation) : conversation);
  localStorage.setItem(inboxStorageKey(organizationId), JSON.stringify({ ...saved, conversations }));
  return visibleInbox(conversations, organizationId);
}

function campaignSenders(settings) {
  return whatsAppAccountsForOrganization(settings).flatMap(account => account.numbers.map(sender => ({
    ...sender, available: account.status === "Active" && sender.connection === "Connected",
  })));
}

async function existingCampaignReplies(campaigns, senders, contacts, used, organizationId, now) {
  const templates = new Map(templatesForOrganization(loadTemplates(), organizationId).map(template => [String(template.id), template]));
  const replies = [];
  for (const campaign of campaigns) {
    if (replies.length >= campaignSlots) break;
    const sender = senders.find(sender => String(sender.id) === String(campaign.numberId));
    const sentAt = Date.parse(campaign.executedAt ?? campaign.scheduledAt ?? campaign.createdAt);
    if (campaign.mockSource !== inboxSeedId || campaign.status !== "completed" || !sender || !Number.isFinite(sentAt) || sentAt > now - 60 * minute) continue;
    const template = campaign.templateSnapshot ?? templates.get(String(campaign.templateId));
    const body = template?.body?.trim();
    if (!body) continue;
    const saved = campaign.recipients ?? (campaign.recipientSnapshot
      ? await readAudienceSnapshot("campaigns", organizationId, campaign.recipientSnapshot) : []);
    for (const recipient of saved ?? []) {
      if (replies.length >= campaignSlots) break;
      if (recipient.status && !["read", "delivered"].includes(recipient.status)) continue;
      const number = normalizePhone(recipient.number);
      const contact = contacts.get(number);
      if (!syntheticPhone(number) || !contact || contact.id !== recipient.id || used.has(number)) continue;
      used.add(number);
      replies.push({ contact, sender, campaign: { ...campaign, body, sentAt } });
    }
  }
  return replies;
}

function buildDemoCampaigns(assignments, sender, organizationId, now, existingIds) {
  if (!assignments.length) return [];
  return inboxCampaigns.flatMap((fixture, group) => {
    const members = assignments.filter((_, index) => index % inboxCampaigns.length === group);
    if (!members.length) return [];
    const sentAt = now - (4 + group) * day;
    let id = fixture.id;
    for (let revision = 2; existingIds.has(id); revision++) id = fixture.id + ":" + revision;
    const campaign = {
      id, name: fixture.name, organizationId, numberId: sender.id, senderNumber: sender.number,
      templateSnapshot: { name: fixture.template, body: fixture.body },
      status: "completed", createdAt: new Date(sentAt - day).toISOString(), executedAt: new Date(sentAt).toISOString(),
      audienceName: "Inbox demo subscribers", audienceCount: members.length,
      sent: members.length, costInPaise: members.length * 102, mockSource: inboxSeedId,
      recipients: members.map(({ contact }) => ({
        id: contact.id, name: contact.name, number: contact.phone, status: "read", tries: 1, updated: new Date(sentAt).toISOString(),
      })),
    };
    for (const member of members) member.campaign = { ...campaign, body: fixture.body, sentAt };
    return [campaign];
  });
}

async function seedInbox(settings, organizationId) {
  const saved = readInbox(organizationId);
  if (saved.seed === inboxSeedId) return loadInbox(organizationId);
  const now = Date.now();
  await prepareContactDatabase(organizationId);
  const data = await readContactData(organizationId);
  const contacts = new Map();
  for (const record of data.contacts) {
    const phone = normalizePhone(record.phone);
    if (syntheticPhone(phone) && !contacts.has(phone)) contacts.set(phone, { ...record, phone });
  }
  const senders = campaignSenders(settings);
  const available = senders.filter(sender => sender.available);
  const campaigns = loadCampaigns();
  const used = new Set(saved.conversations.filter(conversation => belongsTo(conversation, organizationId))
    .map(({ phone }) => normalizePhone(phone)));
  const assignments = await existingCampaignReplies(campaignsForOrganization(campaigns, organizationId),
    senders, contacts, used, organizationId, now);
  const newContacts = [];
  const newCampaignMembers = [];

  const existingContacts = [...contacts.values()];
  const contactIds = new Set(data.contacts.map(({ id }) => id));
  let candidate = 0;
  while (assignments.length < inboxSeedSize) {
    const forCampaign = assignments.length < campaignSlots && available.length > 0;
    let contact = existingContacts.find(record => !used.has(record.phone) && (!forCampaign || record.consent === "opted_in"));
    if (!contact) {
      contact = seedContact(candidate++, now, forCampaign);
      if (!syntheticPhone(contact.phone)) throw Error("No unused synthetic phone numbers remain.");
      if (used.has(contact.phone) || contacts.has(contact.phone) || contactIds.has(contact.id)) continue;
      newContacts.push(contact);
    }
    used.add(contact.phone);
    const assignment = { contact, sender: available[assignments.length % available.length] };
    if (forCampaign) {
      assignment.sender = available[0];
      newCampaignMembers.push(assignment);
    }
    assignments.push(assignment);
  }
  if (newContacts.length) {
    await saveContactChanges({ ...data, contacts: [...data.contacts, ...newContacts] }, newContacts, organizationId);
  }
  const latestCampaigns = loadCampaigns();
  const newCampaigns = buildDemoCampaigns(newCampaignMembers, available[0], organizationId, now,
    new Set(latestCampaigns.map(({ id }) => id)));
  if (newCampaigns.length && !saveCampaigns([...newCampaigns, ...latestCampaigns], { allowInMemoryFallback: false })) {
    throw Error("Unable to save the demo campaigns.");
  }
  const latest = readInbox(organizationId);
  const ids = new Set(latest.conversations.map(({ id }) => id));
  const seeded = assignments.map((assignment, index) => buildInboxConversation({ ...assignment, index, now, organizationId }));
  const conversations = [...latest.conversations, ...seeded.filter(({ id }) => !ids.has(id))];
  localStorage.setItem(inboxStorageKey(organizationId), JSON.stringify({ ...latest, seed: inboxSeedId, conversations }));
  return visibleInbox(conversations, organizationId);
}

export function ensureInboxSeed(settings = loadSettings(), organizationId = settings.organizationId ?? demoOrganizationId) {
  // The built-in demo dataset belongs to the demo workspace.
  if (organizationId !== demoOrganizationId) return Promise.resolve().then(() => loadInbox(organizationId));
  if (!pendingSeeds.has(organizationId)) {
    const run = async () => {
      try { return await seedInbox(settings, organizationId); }
      catch (error) {
        if (error.message !== "Contacts changed while saving. Try again.") throw error;
        return seedInbox(settings, organizationId);
      }
    };
    const operation = globalThis.navigator?.locks
      ? navigator.locks.request(inboxStorageKey(organizationId), run) : run();
    pendingSeeds.set(organizationId, operation.finally(() => pendingSeeds.delete(organizationId)));
  }
  return pendingSeeds.get(organizationId);
}
