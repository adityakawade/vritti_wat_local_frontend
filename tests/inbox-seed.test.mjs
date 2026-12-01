import assert from "node:assert/strict";
import test from "node:test";
import { buildInboxConversation, inboxCampaigns, day, minute, seedContact, syntheticPhone, whatsappWindow } from "../src/mocks/inbox.js";
import { getDemoRecipients } from "../src/pages/campaigns/campaignReport.js";
import { inboxStorageKey, loadInbox, updateInboxConversation } from "../src/services/demoInbox.js";

test("Inbox fixtures give coherent timestamps, windows, attachments and directional delivery states", () => {
  const now = new Date("2026-11-30T08:00:00Z").getTime();
  const organizationId = "demo-vritti";
  const sender = { id: "1", number: "+12025550101" };
  const conversations = Array.from({ length: 120 }, (_, index) => {
    const fixture = index < 36 ? inboxCampaigns[index % 3] : null;
    const campaign = fixture && { ...fixture, sentAt: now - 5 * day };
    return buildInboxConversation({ contact: seedContact(index, now, Boolean(campaign)), sender, campaign, index, now, organizationId });
  });
  assert.equal(new Set(conversations.map(record => record.phone)).size, 120);
  assert.equal(new Set(conversations.flatMap(record => record.messages.map(message => message.id))).size, 720);
  assert.equal(conversations.filter(record => record.campaignId).length, 36);
  assert.ok(conversations.some(record => record.status === "closed"));
  assert.ok(conversations.some(record => record.assignedTo === "unassigned"));
  assert.ok(conversations.some(record => record.replyMode === "paused"));
  assert.ok(conversations.some(record => record.windowEndsAt > now && record.windowEndsAt <= now + 180 * minute));
  assert.ok(conversations.some(record => record.windowEndsAt <= now));
  assert.ok(conversations.some(record => record.unread === 2));
  assert.ok(conversations.some(record => record.messages.some(message => message.type === "media" && message.attachment)));
  for (const record of conversations) {
    assert.equal(record.senderId, sender.id);
    assert.ok(syntheticPhone(record.phone));
    assert.equal(record.windowEndsAt - record.lastInboundAt, whatsappWindow);
    assert.ok(record.messages.every(({ timestamp }, index, messages) => timestamp <= now && (!index || timestamp > messages[index - 1].timestamp)));
    assert.equal(record.unread, record.messages.filter(message => message.from === "customer" && message.status === "received").length);
    assert.equal(record.messages[0].type, record.campaignId ? "template" : "text");
  }
});

test("Inbox changes preserve legacy records and isolate workspaces", () => {
  const saved = new Map();
  globalThis.localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  try {
    const own = { id: "thread", unread: 1, messages: [] };
    const other = { ...own, organizationId: "another", unread: 4 };
    saved.set(inboxStorageKey("demo-vritti"), JSON.stringify([own, other]));
    saved.set(inboxStorageKey("another"), JSON.stringify([other]));
    const updated = updateInboxConversation("demo-vritti", own.id, record => ({ ...record, unread: 0 }));
    assert.equal(updated.length, 1);
    assert.equal(loadInbox("demo-vritti")[0].unread, 0);
    assert.equal(loadInbox("another")[0].unread, 4);
    assert.deepEqual(JSON.parse(saved.get(inboxStorageKey("demo-vritti"))).conversations[1], other);
  } finally {
    delete globalThis.localStorage;
  }
});

test("seeded campaign delivery reports use the recorded synthetic recipients", () => {
  const recipients = [{ id: "synthetic-contact", number: "+14155550100", status: "read" }];
  assert.deepEqual(getDemoRecipients({ status: "completed", mockSource: "inbox-demo-v1", recipients }), recipients);
});
