import assert from "node:assert/strict";
import test from "node:test";
import * as readiness from "../src/pages/campaigns/campaignReadiness.js";
import * as filters from "../src/pages/campaigns/campaignFilters.js";

test("campaign draft persistence rejects new blank and whitespace-only names", () => {
  assert.equal(readiness.canPersistCampaignDraft(""), false);
  assert.equal(readiness.canPersistCampaignDraft("   "), false);
  assert.equal(readiness.canPersistCampaignDraft("Campaign"), true);
  assert.equal(readiness.canPersistCampaignDraft("", { id: "legacy", name: "" }), true);
  assert.equal(readiness.canPersistCampaignDraft("", { id: "named", name: "Named" }), false);
});

test("campaign date order is deterministic, and undated legacy rows retain catalog order", () => {
  const records = [
    { id: "legacy-z" }, { id: "b", createdAt: "2026-01-01" }, { id: "a", createdAt: "2026-01-01" },
    { id: "updated", createdAt: "2025-01-01", updatedAt: "2026-02-01" }, { id: "legacy-a" },
  ].map(campaign => ({ campaign }));
  assert.deepEqual(filters.orderCampaignRows(records).map(({ campaign }) => campaign.id),
    ["updated", "a", "b", "legacy-z", "legacy-a"]);
});
