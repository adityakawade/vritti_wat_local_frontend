import { normalizePhone } from "../pages/contacts/contactData.js";

export const inboxEvent = "vritti-inbox-change";
export const successful = status => ["sent", "delivered", "read"].includes(status);
export const threadIdentity = (phone, senderId) => JSON.stringify([normalizePhone(phone), String(senderId ?? "")]);
const minute = 60_000;
const day = 24 * 60 * minute;
export const closedWindowMessage = "Service window closed. Send an approved template to continue communication.";

const nonMessageTypes = new Set(["template", "receipt", "delivery_receipt", "read_receipt", "delivery_status", "status", "activity", "system"]);
export const isCustomerMessage = message => message?.from === "customer" && !nonMessageTypes.has(message.type);
export const validInboundTimestamp = (timestamp, now) => Number.isFinite(timestamp) && timestamp > 0 && timestamp <= now;

export function minutesRemaining(lastInboundAt, now = Date.now()) {
  return validInboundTimestamp(lastInboundAt, now) ? Math.max(0, Math.ceil((lastInboundAt + day - now) / minute)) : 0;
}

export function nextWindowUpdate(now, timestamps) {
  let next = now + 15_000;
  for (const timestamp of timestamps) {
    const remaining = minutesRemaining(timestamp, now);
    if (remaining) next = Math.min(next, timestamp + day - (remaining - 1) * minute);
  }
  return next;
}

export function awaitingInboxTemplateReply(messages, lastInboundAt) {
  const template = messages.findLast(message => message.from === "agent" && message.type === "template" && !message.campaignId);
  return Boolean(template && successful(template.status) && Number.isFinite(template.timestamp) &&
    template.timestamp > (lastInboundAt || 0));
}

export function inboxActor(settings) {
  const eligible = (settings.members ?? []).filter(member => member.status === "Active" &&
    (member.organizationId == null || member.organizationId === settings.organizationId));
  const current = settings.currentMemberId == null ? eligible[0] : eligible.find(member => member.id === settings.currentMemberId);
  return { current, eligible, admin: Boolean(current && ["Owner", "Admin"].includes(current.role)) };
}

export const assignedMember = (record, current) => record.assignedTo === "me" ? current?.id
  : record.assignedTo === "unassigned" ? undefined : record.assignedTo;

export const canAccessThread = (record, actor) => Boolean(actor.current &&
  (actor.admin || assignedMember(record, actor.current) === actor.current.id));

export function summarizeThread(thread, messages, now = Date.now()) {
  const byCampaign = new Map();
  const outbound = new Map();
  let contacted = false;
  let replied = false;
  let lastInboundAt = 0;
  let waitingSince = 0;
  let unattributed = 0;
  for (const message of messages) {
    if (message.from === "agent" && successful(message.status)) {
      contacted = true;
      if (!message.campaignId) waitingSince = 0;
      outbound.set(message.id, message.campaignId);
      if (message.campaignId && !byCampaign.has(message.campaignId))
        byCampaign.set(message.campaignId, { id: message.campaignId, name: message.campaignName, reply: "no-reply" });
    } else if (isCustomerMessage(message) && validInboundTimestamp(message.timestamp, now)) {
      waitingSince ||= message.timestamp || 0;
      lastInboundAt = Math.max(lastInboundAt, message.timestamp || 0);
      if (!contacted) continue;
      replied = true;
      const campaignId = outbound.get(message.replyTo) || message.replyCampaignId;
      if (byCampaign.has(campaignId)) byCampaign.get(campaignId).reply = "replied";
      else if (!outbound.has(message.replyTo)) unattributed = Math.max(unattributed, message.timestamp ?? 0);
    }
  }
  if (unattributed) {
    for (const message of messages) {
      const entry = byCampaign.get(message.campaignId);
      if (entry?.reply === "no-reply" && message.timestamp <= unattributed) entry.reply = "unknown";
    }
  }
  const { messages: legacy, ...identity } = thread;
  void legacy;
  const preview = messages.findLast(message => message.from !== "system");
  return {
    ...identity, lastInboundAt, waitingSince, updatedAt: preview?.timestamp ?? thread.updatedAt ?? 0,
    unread: messages.filter(item => isCustomerMessage(item) && item.status === "received").length,
    reply: replied ? "replied" : contacted ? "no-reply" : "incoming",
    campaigns: [...byCampaign.values()],
    preview: preview && { from: preview.from, text: preview.text?.slice(0, 250), timestamp: preview.timestamp,
      time: preview.time, type: preview.type, attachment: preview.attachment?.name ?? preview.attachment,
      mediaType: preview.attachment?.type ?? preview.template?.media?.type },
  };
}

export function campaignReply(record, campaign) {
  return campaign ? record.campaigns.find(item => item.id === campaign)?.reply : record.reply;
}

export function inboxActivity(previous, next, actor, timestamp = Date.now(), createId = () => crypto.randomUUID()) {
  const events = [];
  const member = actor.current;
  if (!member) return events;
  const record = (action, text) => ({ id: createId(), from: "system", type: "activity", action, text,
    actorId: member.id, actorName: member.name, timestamp });
  const before = assignedMember(previous, member);
  const after = assignedMember(next, member);
  if (before !== after) {
    const name = id => actor.eligible.find(item => item.id === id)?.name ?? "Unavailable member";
    const text = !after ? `unassigned the conversation from ${name(before)}`
      : before ? `reassigned the conversation from ${name(before)} to ${name(after)}`
      : `assigned the conversation to ${name(after)}`;
    events.push(record("assignment", text));
  }
  if (next.status !== previous.status) events.push(record("status", `changed status from ${previous.status} to ${next.status}`));
  return events;
}
