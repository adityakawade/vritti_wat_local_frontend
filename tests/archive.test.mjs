import assert from "node:assert/strict";
import test from "node:test";
import { archiveRecord, canArchiveCampaign, archiveMatches } from "../src/services/archiveModel.js";
import { buildIndexes, updateImportMetadata } from "../src/pages/contacts/contactStats.js";
import { queryContacts, defaultFilters } from "../src/pages/contacts/contactQuery.js";
import { resolveSegmentCampaign } from "../src/pages/campaigns/segmentAudience.js";

const contact = { id: 1, name: "Example", phone: "+919123456789", consent: "opted_in", tags: ["VIP"] };
test("archive and restore preserve original record, consent and history", () => {
  const archived = archiveRecord(contact, 100);
  assert.equal(archiveRecord(archived, 200), archived);
  assert.deepEqual(archiveRecord(archived, null), contact);
  assert.equal(archiveRecord(contact, null), contact);
  const campaign = { id: "c", status: "completed", templateSnapshot: { body: "Original" } };
  assert.equal(canArchiveCampaign(campaign), true);
  for (const status of ["queued", "scheduled", "running", "draft", "failed", "paused"]) assert.equal(canArchiveCampaign({status}), false);
  assert.deepEqual(archiveRecord(archiveRecord(campaign, 101), null), campaign);
});
test("archived contact is excluded from active search and audience indexes", () => {
  const archived = archiveRecord(contact, 100);
  const initial = buildIndexes({ contacts: [contact], tags: ["VIP"] }).metadata;
  const { audience, metadata } = buildIndexes({ contacts: [archived], tags: ["VIP"] });
  assert.equal(metadata.total, 0);
  assert.deepEqual(audience, []);
  assert.deepEqual(queryContacts([archived], "Example", defaultFilters, "name"), []);
  const delta = updateImportMetadata(initial, ["VIP"], [contact], [archived]);
  assert.equal(delta.total, 0);
  assert.equal(delta.optedInUnique, 0);
  assert.equal(delta.tagGroups[0].count, 0);
  assert.equal(updateImportMetadata(delta, ["VIP"], [archived], [contact]).optedInUnique, 1);
});
test("archived contact cannot enter any segment, tag or individual plan", () => {
  const metadata = buildIndexes({contacts:[contact],tags:["VIP"]}).metadata;
  const result = resolveSegmentCampaign([archiveRecord(contact, 100)], metadata,
    {groups:["tag:VIP","all-opted-in","static"],contacts:[contact]},
    [{id:"static", name:"Static",tagIds:[],contactIds:[1]}], true);
  assert.deepEqual(result.recipients, []);
});
test("archive search supports literal name and normalized phone", () => {
  assert.equal(archiveMatches(contact," EXamp "),true);
  assert.equal(archiveMatches(contact,"9123 456"),true);
  assert.equal(archiveMatches(contact,"other"),false);
});

test("contact import reports an archived duplicate without replacing or reactivating it", async () => {
  const { applyImport, previewContacts } = await import("../src/pages/contacts/contactCsv.js");
  const archived = archiveRecord(contact, 100);
  const data = { contacts: [archived], tags: ["VIP"] };
  const preview = previewContacts("phone,name\n+919123456789,Replacement", [archived.phone]);
  const result = applyImport(data, preview, "update", ["VIP"], { confirmed: true });
  assert.equal(result.inserted, 0);
  assert.equal(result.updated, 0);
  assert.equal(result.skipped, 1);
  assert.match(result.errors[0][2], /Archived contact/);
  assert.deepEqual(result.data.contacts, [archived]);
});

test("campaign archive is scoped, idempotent and preserves execution and historical associations", async () => {
  const { changeArchive } = await import("../src/services/archiveRepository.js");
  const { demoOrganizationId } = await import("../src/services/demoSettings.js");
  const { loadCampaigns, saveCampaigns, readPersistedCampaigns } = await import("../src/services/demoCampaigns.js");
  const memory = new Map();
  globalThis.localStorage = {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: key => memory.delete(key),
  };
  try {
    const settings = { organizationId: demoOrganizationId };
    const owned = { id: "same", status: "completed", sent: 15, recipientSnapshot: "history", templateId: "template" };
    const foreign = { ...owned, organizationId: "foreign", sent: 31 };
    const queued = { id: "queued", status: "queued" };
    saveCampaigns([owned,foreign,queued]);
    assert.deepEqual(await changeArchive("Campaigns", [{ id: "same" }, { id: "queued" }, { id: "not-found" }], settings, false),
      { successful: ["same"], failed: ["queued","not-found"] });
    const archived = readPersistedCampaigns()[0];
    assert.equal(archived.status, "completed");
    assert.equal(archived.recipientSnapshot, "history");
    assert.deepEqual(loadCampaigns()[1], foreign);
    await changeArchive("Campaigns", [{ id: "same" }], settings, false);
    assert.equal(loadCampaigns()[0].archivedAt, archived.archivedAt);
    assert.deepEqual(await changeArchive("Campaigns", [{ id: "same", archivedAt: archived.archivedAt - 1 }], settings, true),
      { successful: [], failed: ["same"] });
    await changeArchive("Campaigns", [{ id: "same", archivedAt: archived.archivedAt }], settings, true);
    await changeArchive("Campaigns", [{ id: "same", archivedAt: archived.archivedAt }], settings, true);
    assert.deepEqual(loadCampaigns(), [owned,foreign,queued]);
  } finally {
    delete globalThis.localStorage;
  }
});
