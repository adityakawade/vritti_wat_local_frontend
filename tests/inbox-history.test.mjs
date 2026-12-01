import assert from "node:assert/strict";
import test from "node:test";
import { campaignReply, inboxActor, canAccessThread, minutesRemaining, summarizeThread, threadIdentity } from "../src/services/inboxModel.js";
import { campaignSendEvents } from "../src/services/inboxCampaignSync.js";
import { messageTemplateSnapshot, resolveSentTemplate } from "../src/services/inboxTemplates.js";
import { attachmentError } from "../src/services/inboxActions.js";

const outgoing = (id, timestamp, campaignId, status = "sent") => ({ id, timestamp, from: "agent", campaignId, status });
const incoming = (timestamp, replyTo) => ({ timestamp, from: "customer", replyTo, status: "received" });

test("campaign reply tracking does not mistake delivery or other campaign replies for a response", () => {
  const thread = summarizeThread({}, [outgoing("a", 10, "diwali", "read"), outgoing("b", 20, "summer"), incoming(30, "a")]);
  assert.equal(thread.reply, "replied");
  assert.equal(campaignReply(thread, "diwali"), "replied");
  assert.equal(campaignReply(thread, "summer"), "no-reply");
  assert.equal(thread.lastInboundAt, 30);
  assert.equal(thread.unread, 1);
  assert.equal(summarizeThread({}, [incoming(10)]).reply, "incoming");
  assert.equal(summarizeThread({}, [outgoing("f", 10, "failed", "failed"), incoming(20)]).reply, "incoming");
  const ambiguous = summarizeThread({}, [outgoing("a", 10, "diwali"), incoming(20), outgoing("c", 30, "later")]);
  assert.equal(campaignReply(ambiguous, "diwali"), "unknown");
  assert.equal(campaignReply(ambiguous, "later"), "no-reply");
});

test("outgoing-only threads have no service window and phone keys include the WhatsApp sender", () => {
  const thread = summarizeThread({}, [outgoing("a", 10, "diwali")]);
  assert.equal(minutesRemaining(thread.lastInboundAt, 20), 0);
  assert.equal(minutesRemaining(1000, 1000 + 86_399_000), 1);
  assert.equal(minutesRemaining(1000, 1000 + 86_400_000), 0);
  assert.equal(threadIdentity("+1 (415) 555-0100", 1), threadIdentity("+14155550100", "1"));
  assert.notEqual(threadIdentity("+14155550100", 1), threadIdentity("+14155550100", 2));
});

test("campaign sync uses explicit successful outcomes and the immutable snapshot", () => {
  const template = { id: "template", body: "Hi {{first_name}} {{code}}", footer: "Original footer",
    headerContent: { format: "image", media: { id: "old-image", name: "summer.jpg" } }, bodySamples: { code: "SUMMER" } };
  const snapshot = messageTemplateSnapshot(template);
  template.headerContent.media.id = "new-image";
  template.footer = "New footer";
  const statuses = ["sent", "delivered", "read", "scheduled", "queued", "failed", "skipped", undefined];
  const campaign = { id: "summer", name: "Summer", executedAt: "2026-11-30T10:00:00Z", numberId: "1", templateSnapshot: snapshot };
  const events = campaignSendEvents(campaign, statuses.map((status, index) => ({ id: index, name: "Anaya Shah", status, number: "+1415555010" + index })));
  assert.equal(events.length, 3);
  for (const { message } of events) {
    assert.equal(message.template.body, "Hi Anaya SUMMER");
    assert.equal(message.template.media.id, "old-image");
    assert.equal(message.template.footer, "Original footer");
  }
  assert.equal(resolveSentTemplate(snapshot, { name: "" }).body, "Hi {{first_name}} SUMMER");
});

test("mock role scope preserves Owner and Admin and restricts Agents to their assignment", () => {
  const members = [{ id: "owner", role: "Owner", status: "Active" }, { id: "agent", role: "Member", status: "Active" },
    { id: "inactive", role: "Admin", status: "Pending" }, { id: "other", role: "Admin", status: "Active", organizationId: "other" }];
  const admin = inboxActor({ organizationId: "demo", members });
  const agent = inboxActor({ organizationId: "demo", members, currentMemberId: "agent" });
  assert.equal(admin.eligible.length, 2);
  assert.ok(canAccessThread({ assignedTo: "unassigned" }, admin));
  assert.ok(canAccessThread({ assignedTo: "agent" }, agent));
  assert.ok(!canAccessThread({ assignedTo: "owner" }, agent));
  assert.ok(!canAccessThread({ assignedTo: "unassigned" }, agent));
});

test("composer validates formats and shared media size limits", () => {
  assert.equal(attachmentError({ type: "video/mp4", size: 500 }), "");
  assert.match(attachmentError({ type: "video/mp4", size: 17_000_000 }), /16 MB/);
  assert.match(attachmentError({ type: "application/pdf", size: 0 }), /not empty/);
  assert.match(attachmentError({ type: "text/html", size: 1 }), /Choose a JPEG/);
});

test("campaign event mapping handles a 100,000-recipient plan and deduplicates repeated destinations", () => {
  const records = Array.from({ length: 100000 }, (_, index) => ({
    id: String(index), name: "Fixture", number: "+91" + (8000000000 + index), status: "sent",
  }));
  records.push(records[0]);
  const campaign = { id: "large-fixture", numberId: "sender", createdAt: "2026-11-30T01:00:00Z",
    templateSnapshot: { body: "Hi {{first_name}}" } };
  assert.equal(campaignSendEvents(campaign, records).length, 100000);
});
