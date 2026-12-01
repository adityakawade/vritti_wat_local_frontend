import assert from "node:assert/strict";
import test from "node:test";
import { awaitingInboxTemplateReply, minutesRemaining, nextWindowUpdate, summarizeThread, validInboundTimestamp } from "../src/services/inboxModel.js";

const day = 86_400_000;
const start = 1_800_000_000_000;
const inbound = timestamp => ({ from: "customer", type: "text", timestamp, status: "received" });

test("service periods have an exact 24-hour boundary and a shared clock can schedule that boundary", () => {
  assert.equal(minutesRemaining(0, start), 0);
  assert.equal(minutesRemaining(start, start), 1440);
  assert.equal(minutesRemaining(start, start + day - 1), 1);
  assert.equal(minutesRemaining(start, start + day), 0);
  assert.equal(minutesRemaining(start + 1, start), 0);
  assert.equal(nextWindowUpdate(start + day - 1200, [0, start, start + 3000]), start + day);
  assert.equal(nextWindowUpdate(start + day, [start]), start + day + 15_000);
  assert.equal(validInboundTimestamp(-1, start), false);
});

test("summary derives the period from the greatest valid customer-message timestamp only", () => {
  const thread = { id: "thread", status: "pending", assignedTo: "agent" };
  const messages = [
    inbound(start), inbound(start + 2000), inbound(start + 1000),
    { from: "agent", type: "template", status: "read", timestamp: start + 2500 },
    { from: "customer", type: "read_receipt", status: "received", timestamp: start + 3000 },
    { from: "customer", type: "template", timestamp: start + 4000 },
    inbound(start + 10_000), inbound(NaN),
  ];
  const row = summarizeThread(thread, messages, start + 5000);
  assert.equal(row.lastInboundAt, start + 2000);
  assert.equal(row.status, "pending");
  assert.equal(row.assignedTo, "agent");
});

test("waiting follows actual direct template outcomes and clears on a subsequent inbound", () => {
  const sent = { from: "agent", type: "template", status: "sent", timestamp: start };
  assert.equal(awaitingInboxTemplateReply([], 0), false);
  assert.equal(awaitingInboxTemplateReply([sent], 0), true);
  assert.equal(awaitingInboxTemplateReply([{ ...sent, status: "read" }], 0), true);
  assert.equal(awaitingInboxTemplateReply([{ ...sent, status: "failed" }], 0), false);
  assert.equal(awaitingInboxTemplateReply([{ ...sent, campaignId: "campaign" }], 0), false);
  assert.equal(awaitingInboxTemplateReply([sent], start + 1), false);
});
