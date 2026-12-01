import assert from "node:assert/strict";
import test from "node:test";
import { summarizeThread } from "../src/services/inboxModel.js";
import { agentWorkloads, conversationOrder } from "../src/pages/inbox/inboxOrdering.js";

test("waiting begins at the first unanswered inbound and resets only after a successful direct reply", () => {
  const received = timestamp => ({ from: "customer", status: "received", timestamp });
  const first = [received(100), received(200), { from: "agent", status: "failed", timestamp: 250 },
    { from: "agent", status: "sent", campaignId: "bulk", timestamp: 300 }];
  assert.equal(summarizeThread({}, first).waitingSince, 100);
  assert.equal(summarizeThread({}, [...first, { from: "agent", status: "sent", timestamp: 400 }, received(500)]).waitingSince, 500);
});

test("all five sorts use conversation metadata and stable tie breaks", () => {
  const now = 100000000;
  const rows = [
    { id: "a", updatedAt: 3, unread: 0, waitingSince: 20, lastInboundAt: now-1000 },
    { id: "b", updatedAt: 2, unread: 2, waitingSince: 10, lastInboundAt: now-5000 },
    { id: "c", updatedAt: 1, unread: 0, waitingSince: 0, lastInboundAt: 1 },
  ];
  const order = sort => [...rows].sort(conversationOrder(sort, now)).map(row => row.id).join("");
  assert.deepEqual(["latest","oldest","unread","waiting","expiring"].map(order), ["abc","cba","bac","bac","bac"]);
});

test("workload includes assigned Open and Pending and excludes Resolved and unavailable members", () => {
  const actor = { eligible: [{ id: "x" }, { id: "y" }], current: { id: "x" } };
  const row = (assignedTo,status) => ({ assignedTo,status });
  assert.deepEqual([...agentWorkloads([row("x","open"),row("x","pending"),row("x","resolved"),row("unassigned","open"),row("removed","open")],actor)], [["x",2],["y",0]]);
});

test("internal events record actual changes and stay outside customer-facing summary fields", async () => {
  const { inboxActivity } = await import("../src/services/inboxModel.js");
  const actor = { current: { id: "owner", name: "Admin" }, eligible: [{ id: "agent", name: "Agent" }] };
  const initial = { id: "thread", status: "open", assignedTo: "unassigned" };
  const next = { ...initial, status: "resolved", assignedTo: "agent" };
  let id = 0;
  const events = inboxActivity(initial, next, actor, 200, () => String(++id));
  assert.deepEqual(events.map(event => [event.action, event.actorName, event.timestamp]), [["assignment","Admin",200],["status","Admin",200]]);
  const summary = summarizeThread(next, [{ id: "inbound", from: "customer", text: "Message", timestamp: 100, status: "received" }, ...events]);
  assert.equal(summary.unread, 1);
  assert.equal(summary.updatedAt, 100);
  assert.equal(summary.preview.text, "Message");
  assert.deepEqual(inboxActivity(next, next, actor, 300), []);
});

test("canned reply IDs survive edits and shortcuts are unique within the organization", async () => {
  const { cannedRepliesFor, changeCannedReply } = await import("../src/services/cannedReplies.js");
  const settings = { organizationId: "demo-vritti", replies: [{ shortcut: "hello", body: "Hi" }],
    repliesByOrganization: { other: [{ id: "other-hello", shortcut: "hello", body: "Other" }] } };
  const legacy = cannedRepliesFor(settings);
  const edited = changeCannedReply(legacy, { shortcut: "welcome", body: "Hello" }, legacy[0].id);
  assert.equal(edited[0].id, legacy[0].id);
  assert.throws(() => changeCannedReply(edited, { shortcut: "WELCOME", body: "duplicate" }), /already exists/);
  assert.equal(cannedRepliesFor(settings, "other")[0].body, "Other");
  assert.deepEqual(cannedRepliesFor(settings, "another"), []);
});

test("history search uses rendered WhatsApp text and excludes internal notes and activity", async () => {
  const { findMessageMatches } = await import("../src/pages/inbox/messageSearch.js");
  const messages = Array.from({length: 100}, (_, index) => ({ id: String(index), from: "customer", text: index === 1 ? "*Archive* invoice" : "Other" }));
  messages.push({id:"event",from:"system",text:"Archive invoice"});
  assert.deepEqual(findMessageMatches(messages, "archive invoice"), [{id:"1",index:1}]);
});
