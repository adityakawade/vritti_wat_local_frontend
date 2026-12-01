import assert from "node:assert/strict";
import test from "node:test";
import { consentSegments, loadSegments, measureSegments, saveSegment } from "../src/services/demoSegments.js";
import { resolveSegmentCampaign } from "../src/pages/campaigns/segmentAudience.js";
import { isDueSegmentCampaign } from "../src/services/segmentCampaignExecution.js";
import { pageAudienceTags, planDemoAudience } from "../src/pages/campaigns/campaignAudience.js";

const records = [
  { id: "1", phone: "+91 99887 00001", name: "A", consent: "opted_in", tags: ["A", "B"] },
  { id: "2", phone: "+919988700001", name: "A again", consent: "opted_in", tags: ["B"] },
  { id: "3", phone: "+919988700003", name: "C", consent: "opted_out", tags: ["A"] },
  { id: "4", phone: "invalid", name: "D", consent: "opted_in", tags: ["A"] },
];
const metadata = { tagGroups: [{ id: "tag-a", name: "A" }, { id: "tag-b", name: "B" }] };
const dynamic = { id: "segment:dynamic", name: "Dynamic test", type: "dynamic", tagIds: ["tag-a", "tag-b"] };

test("segment membership is an OR union with separate overlap totals", () => {
  assert.deepEqual(measureSegments(records, metadata, [{ ...dynamic, capture: true }]),
    [{ id: dynamic.id, count: 4, duplicates: 1, contactIds: ["1", "2", "3", "4"] }]);
  const renamed = { tagGroups: [{ id: "tag-a", name: "Renamed" }] };
  assert.equal(measureSegments([{ ...records[0], tags: ["Renamed"] }, records[1]], renamed, [dynamic])[0].count, 1);
  assert.equal(measureSegments(records, { tagGroups: [{ id: "new-id", name: "A" }] }, [dynamic])[0].count, 0);
});

test("static snapshots retain IDs and consent views retain their original filters", () => {
  const staticSegment = { id: "static", contactIds: ["1", "3", "deleted"] };
  const optedOut = consentSegments.find(item => item.consent === "opted_out");
  assert.deepEqual(measureSegments(records.map(record => ({ ...record, tags: [] })), metadata, [staticSegment, optedOut])
    .map(row => row.count), [2, 1]);
});

test("campaign excludes ineligible contacts and deduplicates normalized phone across sources", () => {
  const selection = { groups: [dynamic.id, "tag-a"], contacts: [{ id: "1" }] };
  const plan = resolveSegmentCampaign(records, metadata, selection, [dynamic], true);
  assert.equal(plan.count, 1);
  assert.equal(plan.ineligible, 2);
  assert.equal(plan.totalEntries, 4);
  assert.deepEqual(plan.recipients, [{ id: "1", name: "A", number: "+919988700001" }]);
  assert.equal(resolveSegmentCampaign(records, metadata, selection, [dynamic], false).recipients, undefined);
});

test("catalog persistence is scoped and deleted presets stay deleted", async () => {
  const values = new Map();
  globalThis.localStorage = { get length() { return values.size; }, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  try {
    saveSegment("one", dynamic);
    assert.equal(loadSegments("one").find(item => item.id === dynamic.id).name, dynamic.name);
    assert.ok(!loadSegments("two").some(item => item.id === dynamic.id));
    assert.throws(() => saveSegment("one", { ...dynamic, id: "other" }), /already exists/);
    const preset = consentSegments[0];
    saveSegment("one", { id: preset.id, deleted: true }, { existing: true });
    assert.ok(!loadSegments("one").some(item => item.id === preset.id));
    assert.ok(loadSegments("two").some(item => item.id === preset.id));
    assert.throws(() => saveSegment("one", preset, { existing: true }), /unavailable/);
    assert.equal((await planDemoAudience(metadata, { groups: [dynamic.id], contacts: [] }, true, undefined, "two")).count, 0);
  } finally {
    delete globalThis.localStorage;
  }
});

test("500+ tags paginate in fours and 100,000 contacts count without returning rows", () => {
  const tagGroups = Array.from({ length: 520 }, (_, index) => ({ id: "id:" + index, name: "Tag " + index }));
  const result = pageAudienceTags({ tagGroups }, "", 130, undefined, []);
  assert.equal(result.records.length, 4);
  assert.equal(result.records.at(-1).id, "id:519");
  const contacts = Array.from({ length: 100_000 }, (_, id) => ({ id, tags: id % 2 ? ["Tag 519"] : ["Tag 519", "Tag 518"] }));
  assert.deepEqual(measureSegments(contacts, { tagGroups }, [{ ...dynamic, tagIds: ["id:519", "id:518"] }]),
    [{ id: dynamic.id, count: 100_000, duplicates: 50_000 }]);
});

test("only due unresolved segment campaigns are picked up by mock execution", () => {
  const now = Date.parse("2026-11-30T00:00:00Z");
  const scheduled = { status: "scheduled", resolveOnSchedule: true, scheduledAt: "2026-11-30T00:00:00Z" };
  assert.equal(isDueSegmentCampaign(scheduled, now - 1), false);
  assert.equal(isDueSegmentCampaign(scheduled, now), true);
  assert.equal(isDueSegmentCampaign({ ...scheduled, status: "queued" }, now), false);
  assert.equal(isDueSegmentCampaign({ ...scheduled, resolveOnSchedule: false }, now), false);
});

