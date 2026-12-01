import assert from "node:assert/strict";
import test from "node:test";
import { campaignStepBlocks, campaignLaunchBlock } from "../src/pages/campaigns/campaignReadiness.js";
import { pageAudienceTags } from "../src/pages/campaigns/campaignAudience.js";

const valid = { name: "Winter sale", count: 5, template: { status: "approved" }, compatible: true, timing: "now", rate: 20 };

test("step accessibility comes from current prerequisite data", () => {
  const now = Date.parse("2026-11-29T00:00:00Z");
  assert.deepEqual(campaignStepBlocks(valid, now), ["", "", ""]);
  assert.ok(campaignStepBlocks({ ...valid, count: 0 }, now)[0]);
  assert.ok(campaignStepBlocks({ ...valid, compatible: false }, now)[1]);
  assert.ok(campaignStepBlocks({ ...valid, timing: "later", date: "2026-11-28T00:00:00Z" }, now)[2]);
  assert.ok(campaignStepBlocks({ ...valid, rate: 1.2 }, now)[2]);
  assert.equal(campaignStepBlocks({ ...valid, template: { status: "pending" } }, now)[1], "");
  assert.match(campaignLaunchBlock({ ...valid, template: { status: "pending" } }, now), /approved template/i);
});

test("queue validation catches missing configured variables and incomplete media", () => {
  assert.match(campaignLaunchBlock({ ...valid, template: { status: "approved", body: "Hi {{2}}" } }), /variable/i);
  assert.equal(campaignLaunchBlock({ ...valid, template: { status: "approved", body: "Hi {{first_name}} {{2}}", examples: { 2: "Order" } } }), "");
  assert.match(campaignLaunchBlock({ ...valid, template: { status: "approved", headerContent: { format: "video" } } }), /header/i);
});

test("audience pagination searches all tags and keeps an imported tag within four rows", () => {
  const tagGroups = Array.from({ length: 500 }, (_, index) => ({ id: "tag-" + index, name: "Group " + index, count: 2 }));
  const metadata = { tagGroups, optedInUnique: 2 };
  const first = pageAudienceTags(metadata, "", 1, "tag-499");
  assert.equal(first.records.length, 4);
  assert.equal(first.records[0].id, "tag-499");
  assert.equal(first.total, 501);
  assert.equal(pageAudienceTags(metadata, "group 488", 1).records[0].id, "tag-488");
  assert.equal(pageAudienceTags(metadata, "missing", 1, "tag-499").records.length, 1);
  assert.equal(pageAudienceTags(metadata, "", 126, "tag-499").records.length, 1);
});
