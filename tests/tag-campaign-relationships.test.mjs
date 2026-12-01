import test from "node:test";
import assert from "node:assert/strict";
import { buildTagCampaignRelationships, campaignAudienceLabel } from "../src/services/tagCampaignRelationships.js";
import { campaignStorageKey, loadCampaigns, readPersistedCampaigns, saveCampaigns } from "../src/services/demoCampaigns.js";

test("historical names survive rename, deletion and status changes", () => {
  const historical = { id: "history", name: "Promotion", organizationId: "qa", audienceSelection: { tagIds: ["stable"] },
    audienceTagSnapshot: [{ id: "stable", name: "Launch name" }] };
  for (const status of ["scheduled", "running", "completed"]) {
    const records = [{ ...historical, status }];
    const active = buildTagCampaignRelationships(records, { tagGroups: [{ id: "stable", name: "Renamed" }] }, "qa");
    assert.equal(active.byCampaign.get("history")[0].name, "Launch name");
    assert.equal(active.byTag.get("stable")[0].id, "history");
    const deleted = buildTagCampaignRelationships(records, { tagGroups: [{ id: "new-id", name: "Launch name" }] }, "qa");
    assert.deepEqual(deleted.byCampaign.get("history"), [{ id: "stable", name: "Launch name" }]);
    assert.equal(deleted.byTag.has("new-id"), false);
  }
});

test("legacy campaign recovery uses exact audience IDs and distinguishes confirmed empty audiences", () => {
  const base = { id: "history", name: "Old", status: "completed", organizationId: "qa" };
  const metadata = { tagGroups: [{ id: "tag:Newsletter", name: "Newsletter" }] };
  const index = record => buildTagCampaignRelationships([{ ...base, ...record }], metadata, "qa");
  assert.equal(index({ audienceId: "tag:Newsletter" }).byCampaign.get("history")[0].name, "Newsletter");
  assert.equal(index({ audienceId: "subscribers", audienceName: "Newsletter" }).byCampaign.get("history").length, 0);
  assert.equal(campaignAudienceLabel({ ...base, audienceSelection: { tagIds: [] } }), "No audience tags");
  assert.equal(campaignAudienceLabel({ ...base, audienceId: "individual" }), "Individual contacts");
});
test("completed demo audiences remain unknown even when a tag name overlaps with their segment", () => {
  const index = buildTagCampaignRelationships([{ id: "legacy", status: "completed", audienceId: "subscribers" }], { tagGroups: [{ id: "subscribers", name: "Opted-in subscribers" }] }, "demo-vritti");
  assert.equal(index.byTag.size, 0);
  for (const record of index.campaigns) {
    assert.equal(record.audienceLabel, "Audience tags unavailable");
    assert.deepEqual(index.byCampaign.get(record.id), []);
  }
});

test("recovers an older launch name only when the saved audience contains exactly one tag and no other sources", () => {
  const base = { id: "older", name: "Older send", status: "completed", organizationId: "qa", audienceName: "Launch, with comma",
    audienceSelection: { tagIds: ["deleted"], contactIds: [], includeAllOptedIn: false } };
  const read = campaign => buildTagCampaignRelationships([campaign], { tagGroups: [] }, "qa").byCampaign.get("older")[0].name;
  assert.equal(read(base), "Launch, with comma");
  assert.equal(read({ ...base, audienceSelection: { ...base.audienceSelection, contactIds: ["one"] } }), "Unavailable tag");
});

const org = "test-org";
const selected = { id: "c1", organizationId: org, name: "Historical sale", status: "queued",
  audienceSelection: { tagIds: ["stable", "gone", "stable"], contactIds: ["one"] },
  recipients: [{ id: "one" }] };
const metadata = { tagGroups: [{ id: "stable", name: "Renamed", count: 2 }, { id: "unrelated", name: "Historical sale" }],
  tagCounts: { Renamed: 100000 } };

test("uses persisted IDs, current names and counts without altering historical recipients", () => {
  const index = buildTagCampaignRelationships([
    selected,
    { id: "c2", organizationId: org, name: "Renamed", status: "draft" },
    { ...selected, id: "foreign", organizationId: "another-org" },
  ], metadata, org);
  assert.deepEqual(index.byTag.get("stable").map(({ id }) => id), ["c1"]);
  assert.equal(index.byTag.has("unrelated"), false);
  assert.deepEqual(index.byCampaign.get("c1").map(({ id, name, count }) => [id, name, count]), [
    ["stable", "Renamed", 100000], ["gone", "Unavailable tag", undefined],
  ]);
  assert.equal(selected.recipients.length, 1);
  assert.equal(index.byCampaign.has("foreign"), false);
});

test("distinguishes explicit empty, individual, opted-in segment, legacy and unavailable data", () => {
  assert.equal(campaignAudienceLabel({ status: "draft" }), "No audience selected");
  assert.equal(campaignAudienceLabel({ status: "completed", audienceId: 1 }), "Audience tags unavailable");
  assert.equal(campaignAudienceLabel({ audienceSelection: { contactIds: ["id"] } }), "Individual contacts");
  assert.equal(campaignAudienceLabel({ audienceSelection: { includeAllOptedIn: true } }), "All opted-in contacts");
  assert.equal(buildTagCampaignRelationships(null, null, org).campaignsAvailable, false);
});

for (const size of [100, 500]) {
  test(`supports ${size} associations on both sides with deterministic ordering and no duplicate links`, () => {
    const ids = Array.from({ length: size }, (_, i) => "tag-" + i);
    const campaigns = ids.map((id, i) => ({ id, name: "Campaign " + String(i).padStart(3, "0"), organizationId: org,
      audienceSelection: { tagIds: [...ids, ids[0]] } })).reverse();
    const tags = { tagGroups: ids.map(id => ({ id, name: id })), tagCounts: {} };
    const index = buildTagCampaignRelationships([...campaigns, campaigns[0]], tags, org);
    assert.equal(index.byTag.get(ids[0]).length, size);
    assert.equal(index.byTag.get(ids[0])[0].id, ids[0]);
    assert.equal(index.byCampaign.get(ids[0]).length, size);
  });
}

test("failed draft persistence cannot publish temporary relationships", () => {
  const previousStorage = globalThis.localStorage;
  const storage = new Map([[campaignStorageKey, JSON.stringify([selected])]]);
  let rejectSave = true;
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem(key, value) {
      if (rejectSave && key === campaignStorageKey) throw Error("Storage full");
      storage.set(key, value);
    },
  };
  try {
    const temporary = { ...selected, audienceSelection: { tagIds: ["unrelated"] } };
    assert.equal(saveCampaigns([temporary]), false);
    assert.equal(loadCampaigns()[0], temporary);
    const index = buildTagCampaignRelationships(readPersistedCampaigns(), metadata, org);
    assert.equal(index.byTag.get("stable").length, 1);
    assert.equal(index.byTag.has("unrelated"), false);
  } finally {
    rejectSave = false;
    saveCampaigns([]);
    globalThis.localStorage = previousStorage;
  }
});
