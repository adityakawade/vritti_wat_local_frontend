import { loadCampaigns, saveCampaigns } from "./demoCampaigns.js";
import { availableSendingNumbers, demoOrganizationId } from "./demoSettings.js";
import { readMedia, storeMedia } from "../pages/templates/headerMediaStore.js";
import { inboxSeedId, inboxMessageTime } from "../mocks/inbox.js";
import { campaignImported, markCampaignImported, appendInboxEvents, changeInboxThread } from "./inboxStore.js";
import { threadIdentity, inboxActor } from "./inboxModel.js";

const examples = [
  { format: "image", name: "original-offer.png", mime: "image/png", title: "Metro product preview", body: "Hi {{first_name}}, here is the preview of our latest offer." },
  { format: "video", name: "product-demo.mp4", mime: "video/mp4", title: "Product demonstration", body: "Hi {{first_name}}, here is the short demo you can watch when convenient." },
  { format: "document", name: "delivery-guide.pdf", mime: "application/pdf", title: "Delivery information", body: "Hi {{first_name}}, here is the guide to delivery and collection." },
];
let pending;

export function seedInboxMediaExamples(settings, records) {
  if (settings.organizationId !== demoOrganizationId) return Promise.resolve();
  if (pending) return pending;
  async function seed() {
    const org = settings.organizationId;
    const marker = "demo-media-v2";
    if (await campaignImported(org, marker)) return;
    const senders = availableSendingNumbers(settings);
    const samples = records.filter(row => row.id?.startsWith(inboxSeedId + ":conversation:") && row.status === "open" && row.optedIn && !row.campaignId)
      .filter(row => senders.some(sender => String(sender.id) === String(row.senderId))).slice(0, 6);
    if (samples.length < 6) return;
    const prepared = await Promise.all(examples.map(async spec => {
      const id = "sample:" + spec.format;
      let file = await readMedia(id, org);
      if (!file) {
        const response = await fetch(import.meta.env.BASE_URL + "inbox-samples/" + spec.name);
        if (!response.ok) throw Error("Sample media is unavailable.");
        file = new File([await response.blob()], spec.name, { type: spec.mime });
      }
      return { ...spec, media: await storeMedia(file, org, id) };
    }));
    const now = Date.now();
    const sender = senders.find(item => String(item.id) === String(samples[0].senderId));
    const existing = loadCampaigns();
    const campaigns = prepared.flatMap(({ format, media, title, body }) => {
      const id = "inbox-demo-media:" + format;
      if (existing.some(item => item.id === id)) return [];
      const recipients = samples.slice(0, 2).map(item => ({ id: item.contactId, name: item.name, number: item.phone }));
      return [{
        id, organizationId: org, name: title + " (demo)", numberId: sender.id, senderNumber: sender.number,
        status: "queued", createdAt: new Date(now).toISOString(), audienceName: "Inbox demo customers", audienceCount: recipients.length,
        sent: 0, costInPaise: 0, recipients, templateSnapshot: { name: title, body, complete: true, languageCode: "en",
          footer: "Vritti demo collection", headerContent: { format, media } },
      }];
    });
    if (campaigns.length && !saveCampaigns([...campaigns, ...existing], { allowInMemoryFallback: false })) {
      throw Error("Unable to save the demo media campaigns.");
    }
    const events = prepared.map((spec, index) => {
      const sample = samples[index + 2];
      const lastInbound = sample.messages.findLast(message => message.from === "customer").timestamp;
      const timestamp = lastInbound + 60_000;
      return {
        customer: { id: sample.contactId, name: sample.name, phone: sample.phone }, senderId: sample.senderId, senderNumber: sample.senderNumber,
        message: { id: "demo-attachment:" + spec.format, type: "media", from: "agent", status: "sent", timestamp,
          time: inboxMessageTime(timestamp), text: "Here is the sample " + spec.title.toLowerCase() + " we discussed.",
          attachment: { ...spec.media, type: spec.format } },
      };
    });
    const [failed, pendingSample] = samples.slice(4);
    events.push({
      customer: { id: failed.contactId, name: failed.name, phone: failed.phone }, senderId: failed.senderId, senderNumber: failed.senderNumber,
      message: { id: "demo-failed-message", type: "text", from: "agent", status: "failed", timestamp: failed.updatedAt + 120_000,
        time: inboxMessageTime(failed.updatedAt + 120_000), text: "I can confirm the updated delivery estimate once the courier replies." },
    });
    await appendInboxEvents(org, events);
    if (pendingSample) {
      const actor = inboxActor(settings);
      if (actor.admin) await changeInboxThread(org, threadIdentity(pendingSample.phone, pendingSample.senderId), actor, current =>
        current.status === "open" ? { ...current, status: "pending" } : current);
    }
    await markCampaignImported(org, marker);
  }
  const task = globalThis.navigator?.locks ? navigator.locks.request("vritti-inbox-demo-media", seed) : seed();
  pending = task.finally(() => { pending = undefined; });
  return pending;
}
