import assert from "node:assert/strict";
import test from "node:test";
import * as usage from "../src/pages/settings/usageSummary.js";
import * as webhooks from "../src/services/demoWebhooks.js";

test("usage keeps archived campaign history without double counting projected sends", () => {
  const day = new Date(2026, 11, 1, 12).toISOString();
  const campaigns = [{ id: "c", status: "completed", archivedAt: 1, sent: 5, costInPaise: 1234, completedAt: day,
    templateSnapshot: { category: "Utility" } }];
  const history = [{ id: "t", messages: [
    { id: "a", campaignId: "c", from: "agent", status: "read", timestamp: Date.parse(day), type: "template" },
    { id: "b", from: "agent", status: "sent", timestamp: Date.parse(day), type: "text" },
    { id: "c", from: "customer", status: "read", timestamp: Date.parse(day) },
    { id: "d", from: "agent", status: "failed", timestamp: Date.parse(day) },
  ] }];
  const report = usage.collectUsage(campaigns, history);
  assert.deepEqual(report.records.map(({ category, messages, costPaise }) => [category, messages, costPaise]),
    [["Inbox message", 1, null], ["Utility", 5, 1234]]);
  assert.equal(report.messages.length, 2);
  assert.equal(usage.formatUsageDay("2026-12-01"), "01 Dec 2026");
  assert.equal(usage.formatUsageCost(1234), "₹12.34");
});

test("usage validates inclusive dates, sorts and exports all matching rows safely", () => {
  const rows = [{ day: "2026-11-30" }, { day: "2026-12-01" }, { day: "2026-12-03" }];
  assert.deepEqual(usage.filterUsage(rows, "2026-11-30", "2026-12-01").map(r => r.day), ["2026-12-01", "2026-11-30"]);
  assert.throws(() => usage.filterUsage(rows, "2026-12-03", "2026-12-01"), /after/);
  assert.throws(() => usage.filterUsage(rows, "2026-02-30", ""), /valid/);
  assert.match(usage.usageCsv([{ day: "2026-12-01", category: "=formula", messages: 2, costPaise: 150 }]), /'=formula.*1\.50/);
});

test("webhook configuration canonicalizes HTTPS, disallows credentials and scopes duplicates", () => {
  for (const url of ["http://example.com", "https:example.com", "https://", "https://u:p@example.com", "example.com"]) {
    assert.equal(webhooks.webhookUrl(url), null, url);
  }
  assert.equal(webhooks.webhookUrl(" HTTPS://EXAMPLE.COM:443/#fragment "), "https://example.com/");
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  try {
    assert.deepEqual(webhooks.readWebhooks("org-a"), []);
    webhooks.addWebhook("org-a", "https://example.com");
    assert.throws(() => webhooks.addWebhook("org-a", "https://EXAMPLE.COM:443/"), /already/);
    assert.deepEqual(webhooks.readWebhooks("org-a"), ["https://example.com/"]);
    assert.deepEqual(webhooks.readWebhooks("org-b"), []);
    webhooks.addWebhook("org-b", "https://example.com");
    assert.deepEqual(webhooks.readWebhooks("org-b"), ["https://example.com/"]);
  } finally { delete globalThis.localStorage; }
});

test("undated history is not reported as today's usage", () => {
  const result = usage.collectUsage([{ id: "unknown", status: "completed", sent: 2 }],
    [{ id: "thread", messages: [{ id: "m", from: "agent", status: "sent" }] }]);
  assert.deepEqual(result, { records: [], messages: [] });
});
