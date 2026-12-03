import { headerLimits, validateMedia } from "../pages/templates/headerModel.js";
import { storeMedia } from "../pages/templates/headerMediaStore.js";
import { normalizePhone } from "../pages/contacts/contactData.js";
import { inboxMessageTime } from "../mocks/inbox.js";
import { appendInboxEvents, changeInboxThread, readInboxThread } from "./inboxStore.js";
import { canAccessThread, inboxActor, minutesRemaining, threadIdentity, closedWindowMessage, isCustomerMessage, validInboundTimestamp } from "./inboxModel.js";
import { loadTemplates, activeTemplatesForOrganization } from "./demoTemplates.js";
import { availableSendingNumbers, whatsAppAccountsForOrganization, whatsAppAccountForTemplate } from "./demoSettings.js";
import { messageTemplateSnapshot, requiredTemplateValues, resolveSentTemplate, verifyTemplateMedia } from "./inboxTemplates.js";
import { readContactData, readInboxContact } from "../pages/contacts/contactStore.js";
import { saveContactChanges } from "../pages/contacts/contactRepository.js";

export function attachmentType(file) {
  return Object.keys(headerLimits.media).find(type => headerLimits.media[type].types.includes(file.type));
}

export function attachmentError(file) {
  if (!file) return "";
  const type = attachmentType(file);
  return type ? validateMedia(type, { mime: file.type, size: file.size }) : "Choose a JPEG, PNG, MP4, 3GP, or PDF file.";
}

function outbound(message, timestamp = Date.now()) {
  return { id: crypto.randomUUID(), from: "agent", timestamp, time: inboxMessageTime(timestamp), status: "sent", ...message };
}

function canSend(thread, now, template) {
  if (thread.status === "resolved" || thread.replyMode === "paused") throw Error("Replies are unavailable for this conversation.");
  if (!template && !minutesRemaining(thread.lastInboundAt, now)) throw Error(closedWindowMessage);
}

export async function sendInboxReply(settings, thread, text, file) {
  const actor = inboxActor(settings);
  if (!canAccessThread(thread, actor)) throw Error("This conversation is unavailable.");
  const stored = await readInboxThread(settings.organizationId, thread.id);
  if (!stored || !canAccessThread(stored, actor)) throw Error("This conversation is unavailable.");
  canSend(stored, Date.now());
  if (!availableSendingNumbers(settings).some(sender => String(sender.id) === String(thread.senderId)))
    throw Error("The conversation's WhatsApp sender is unavailable.");
  const contact = await readInboxContact(settings.organizationId, thread.contactId, thread.phone);
  if (contact && normalizePhone(contact.phone) !== thread.phone) throw Error("The contact number changed. Start a conversation for the new number.");
  const issue = attachmentError(file);
  if (issue) throw Error(issue);
  if (!text.trim() && !file) throw Error("Enter a message or choose an attachment.");
  const attachment = file && { ...await storeMedia(file, settings.organizationId), type: attachmentType(file) };
  return changeInboxThread(settings.organizationId, thread.id, actor, current => {
    const now = Date.now();
    canSend(current, now);
    const message = outbound({ text: text.trim(), type: file ? "media" : "text", attachment }, now);
    return { ...current, messages: [...current.messages, message] };
  });
}

export function inboxTemplateOptions(settings, thread) {
  const accounts = whatsAppAccountsForOrganization(settings);
  return activeTemplatesForOrganization(loadTemplates(), settings.organizationId).filter(template => {
    const account = whatsAppAccountForTemplate(template, accounts);
    return template.status === "approved" && account?.status === "Active" &&
      account.numbers.some(sender => sender.connection === "Connected" && String(sender.id) === String(thread.senderId));
  });
}

export async function sendInboxTemplate(settings, thread, templateId, values) {
  const actor = inboxActor(settings);
  if (thread.proposed ? !actor.admin : !canAccessThread(thread, actor)) throw Error("This conversation is unavailable.");
  const source = inboxTemplateOptions(settings, thread).find(item => String(item.id) === String(templateId));
  if (!source) throw Error("Choose an approved template compatible with this sender.");
  canSend(thread, Date.now(), true);
  const contact = await readInboxContact(settings.organizationId, thread.contactId ?? thread.contact?.id, thread.phone);
  if (contact && normalizePhone(contact.phone) !== normalizePhone(thread.phone)) throw Error("The contact number changed. Reopen the conversation for the current number.");
  if (contact?.consent !== "opted_in") throw Error("The contact must be opted in to receive this template.");
  if (requiredTemplateValues(source).some(name => !String(values[name] ?? "").trim())) throw Error("Complete all template variables.");
  const snapshot = messageTemplateSnapshot(source);
  await verifyTemplateMedia(snapshot, settings.organizationId);
  const template = resolveSentTemplate(snapshot, contact, values);
  const message = outbound({ type: "template", text: template.body, template });
  if (thread.proposed) {
    await appendInboxEvents(settings.organizationId, [{ customer: contact, senderId: thread.senderId,
      senderNumber: thread.senderNumber, message, guard: current => canSend(current, Date.now(), true) }]);
    return { id: threadIdentity(contact.phone, thread.senderId) };
  }
  return changeInboxThread(settings.organizationId, thread.id, actor, current => {
    canSend(current, Date.now(), true);
    return { ...current, messages: [...current.messages, message] };
  });
}

export async function receiveInboxMessage(organizationId, { customer, senderId, senderNumber, message }) {
  if (!message?.id || !isCustomerMessage({ ...message, from: message.from ?? "customer" }) ||
    !validInboundTimestamp(message.timestamp, Date.now())) throw Error("Invalid incoming message.");
  if (message.attachment?.organizationId && message.attachment.organizationId !== organizationId) throw Error("Attachment is unavailable.");
  return appendInboxEvents(organizationId, [{ customer, senderId, senderNumber, message: {
    ...message, from: "customer", status: "received", time: inboxMessageTime(message.timestamp),
  } }]);
}

export async function updateInboxContact(settings, thread, changes) {
  const actor = inboxActor(settings);
  if (!canAccessThread(thread, actor)) throw Error("This conversation is unavailable.");
  if ("consent" in changes && !actor.admin) throw Error("Only an administrator can change consent in this mock.");
  const data = await readContactData(settings.organizationId);
  const contact = data.contacts.find(item => item.id === thread.contactId) ?? data.contacts.find(item => item.phone === thread.phone);
  if (!contact) throw Error("The linked contact is unavailable.");
  const next = { ...contact };
  if (changes.tags) next.tags = [...new Set(changes.tags)].filter(tag => data.tags.includes(tag));
  if ("consent" in changes) {
    if (!["opted_in", "opted_out"].includes(changes.consent)) throw Error("Choose a consent status.");
    if (changes.consent === "opted_in" && !changes.optInSource?.trim()) throw Error("Enter the source of consent.");
    Object.assign(next, { consent: changes.consent, optInSource: changes.consent === "opted_in" ? changes.optInSource.trim() : "",
      consentUpdatedAt: Date.now() });
  }
  await saveContactChanges({ ...data, contacts: data.contacts.map(item => item.id === next.id ? next : item) }, [next], settings.organizationId);
  return next;
}
