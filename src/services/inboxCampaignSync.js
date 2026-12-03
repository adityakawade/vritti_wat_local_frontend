import { activeRecord } from "./archiveModel.js";
import { campaignsForOrganization, loadCampaigns, saveCampaigns } from "./demoCampaigns.js";
import { readAudienceSnapshot, writeAudienceSnapshot } from "./audienceSnapshots.js";
import { appendInboxEvents, campaignImported, markCampaignImported } from "./inboxStore.js";
import { successful } from "./inboxModel.js";
import { resolveSentTemplate, verifyTemplateMedia } from "./inboxTemplates.js";
import { readContactData } from "../pages/contacts/contactStore.js";
import { normalizePhone } from "../pages/contacts/contactData.js";
import { inboxMessageTime } from "../mocks/inbox.js";
import { demoOrganizationId, loadSettings, availableSendingNumbers } from "./demoSettings.js";

async function recipientsFor(campaign, organizationId) {
  return campaign.recipients ?? (campaign.recipientSnapshot
    ? await readAudienceSnapshot("campaigns", organizationId, campaign.recipientSnapshot) : []) ?? [];
}

export function campaignSendEvents(campaign, recipients) {
  const ids = new Set();
  return recipients.flatMap(recipient => {
    const phone = normalizePhone(recipient.number);
    if (!phone || !successful(recipient.status) || ids.has(phone)) return [];
    const timestamp = Date.parse(recipient.sentAt ?? campaign.completedAt ?? campaign.executedAt ?? campaign.scheduledAt ?? campaign.createdAt);
    if (!Number.isFinite(timestamp) || campaign.numberId == null) return [];
    ids.add(phone);
    const customer = { id: recipient.id, name: recipient.name, phone };
    const snapshot = campaign.templateSnapshot;
    const template = snapshot && resolveSentTemplate(snapshot, customer);
    return [{ customer, senderId: campaign.numberId, senderNumber: campaign.senderNumber,
      message: {
        id: "campaign:" + campaign.id, from: "agent", status: recipient.status, timestamp, time: inboxMessageTime(timestamp),
        type: "template", text: template?.body, template, campaignId: campaign.id, campaignName: campaign.name,
      } }];
  });
}

async function project(campaign, organizationId) {
  if (await campaignImported(organizationId, campaign.id)) return;
  const recipients = await recipientsFor(campaign, organizationId);
  for (let offset = 0; offset < recipients.length; offset += 500) {
    const events = campaignSendEvents(campaign, recipients.slice(offset, offset + 500));
    if (events.length) await appendInboxEvents(organizationId, events);
  }
  await markCampaignImported(organizationId, campaign.id);
}

export async function syncCompletedInboxCampaigns(organizationId) {
  const campaigns = campaignsForOrganization(loadCampaigns(), organizationId);
  for (const campaign of campaigns) if (campaign.status === "completed") await project(campaign, organizationId);
}

let pending;
export function executeInboxMockSends(now = Date.now()) {
  if (pending) return pending;
  async function run() {
    const settings = loadSettings();
    const organizationId = settings.organizationId ?? demoOrganizationId;
    const campaigns = campaignsForOrganization(loadCampaigns(), organizationId);
    for (const campaign of campaigns) {
      if (campaign.status === "completed" && campaign.templateSnapshot?.complete) {
        await project(campaign, organizationId);
        continue;
      }
      if (!activeRecord(campaign) || !campaign.templateSnapshot?.complete || campaign.resolveOnSchedule ||
        !["queued", "scheduled"].includes(campaign.status)) continue;
      if (campaign.status === "scheduled" && !(Date.parse(campaign.scheduledAt) <= now)) continue;
      const recipients = await recipientsFor(campaign, organizationId);
      const available = availableSendingNumbers(settings).some(sender => String(sender.id) === String(campaign.numberId));
      const mediaReady = await verifyTemplateMedia(campaign.templateSnapshot, organizationId).then(() => true, () => false);
      const contacts = recipients.length && available && mediaReady ? (await readContactData(organizationId)).contacts : [];
      const eligible = new Map(contacts.filter(contact => !contact.archivedAt && contact.consent === "opted_in")
        .map(contact => [contact.id, normalizePhone(contact.phone)]));
      const archivedIds = new Set(contacts.filter(contact => contact.archivedAt).map(contact => contact.id));
      const sentAt = new Date(now).toISOString();
      const outcomes = recipients.map(recipient => ({ ...recipient, status: !available || !mediaReady ? "failed" : !eligible.get(recipient.id) || eligible.get(recipient.id) !== normalizePhone(recipient.number)
        ? "skipped" : "sent", ...(archivedIds.has(recipient.id) && { skipReason: "Contact archived" }), sentAt, updated: sentAt, tries: 1 }));
      const reference = "outcomes:" + campaign.id;
      await writeAudienceSnapshot("campaigns", organizationId, reference, outcomes);
      const latest = loadCampaigns();
      const active = campaignsForOrganization(latest, organizationId).find(item => item.id === campaign.id && item.status === campaign.status && activeRecord(item));
      if (!active) continue;
      const { recipients: planned, ...rest } = active;
      void planned;
      const completed = { ...rest, recipientSnapshot: reference, status: "completed", completedAt: sentAt,
        sent: outcomes.filter(item => item.status === "sent").length };
      if (!saveCampaigns(latest.map(item => item === active ? completed : item), { allowInMemoryFallback: false })) continue;
      await project(completed, organizationId);
    }
  }
  const task = globalThis.navigator?.locks ? navigator.locks.request("vritti-inbox-mock-sends", run) : run();
  pending = task.finally(() => { pending = undefined; });
  return pending;
}
