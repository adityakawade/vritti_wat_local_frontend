import assert from "node:assert/strict";
import test from "node:test";
import { campaignRelationships, campaignStorageKey, campaignsForOrganization } from "../src/services/demoCampaigns.js";
import { campaignLaunchBlock, compatibleSender } from "../src/pages/campaigns/campaignReadiness.js";
import { createTemplateService, loadTemplates, refreshDemoApprovals } from "../src/services/demoTemplates.js";
import { applyImport, importTagName, previewContacts } from "../src/pages/contacts/contactCsv.js";
import { buildIndexes, updateImportMetadata } from "../src/pages/contacts/contactStats.js";
import { getCampaignAudiences, resolveCampaignAudience } from "../src/pages/campaigns/campaignAudience.js";
import { restoreButtons } from "../src/pages/templates/builderModel.js";

test("legacy templates without optional buttons still preview in campaign creation", () => {
  assert.deepEqual(restoreButtons(undefined), []);
  assert.equal(restoreButtons(["Learn more"])[0].label, "Learn more");
});

test("Campaign relationships page real records and resolve legacy IDs, renames, and deletions", () => {
  const campaigns = Array.from({ length: 300 }, (_, index) => ({
    id: index, templateId: 42, name: index === 299 ? "Campaign with a very long name ".repeat(9) : `Campaign ${index}`,
    createdAt: 1700000000000 + index,
  }));
  campaigns.push({ id: "single", templateId: "another", name: "Independent" });
  const index = campaignRelationships(campaigns);
  assert.deepEqual(index.summary("missing"), { count: 0, campaign: undefined });
  assert.deepEqual(index.summary("another"), { count: 1, campaign: "Independent" });
  assert.deepEqual(index.summary("42"), { count: 300, campaign: campaigns[299].name });
  assert.equal(index.page({ templateId: 42, page: 2 }).records[0].id, 287);
  assert.equal(index.page({ query: "very long" }).records[0].id, 299);
  assert.deepEqual([...index.templateIds(["299", "single", "missing"])], ["42", "another"]);
  campaigns[299] = { ...campaigns[299], name: "Renamed" };
  assert.equal(campaignRelationships(campaigns).summary(42).campaign, "Renamed");
  campaigns.splice(299, 1);
  assert.equal(campaignRelationships(campaigns).summary(42).count, 299);
});

test("Template campaign choices combine with existing filters, views and pagination", async () => {
  const stamp = "2025-05-03T12:00:00";
  const records = [
    { id: 42, name: "Integration reminder A", category: "Utility", language: "en", status: "approved", createdAt: stamp, updatedAt: stamp },
    { id: 43, name: "Integration reminder B", category: "Utility", language: "en", status: "approved", createdAt: stamp, updatedAt: stamp },
    { id: "draft", name: "Integration reminder C", category: "Marketing", language: "hi", status: "draft", createdAt: stamp, updatedAt: stamp },
    { id: 44, name: "Integration reminder D", category: "Utility", language: "en", status: "approved", createdAt: stamp, updatedAt: stamp },
  ];
  const storage = new Map([
    ["campaign-platform-demo-templates", JSON.stringify(records)],
    ["campaign-platform-demo-template-activity", JSON.stringify({ favorites: ["42"], usage: { "43": stamp } })],
    [campaignStorageKey, JSON.stringify([
      { id: "a", templateId: "42", name: "Campaign A" },
      { id: "b", templateId: 43, name: "Campaign B" },
      { id: "c", templateId: "draft", name: "Campaign C" },
    ])],
  ]);
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const service = createTemplateService();
  const params = { view: "all", query: "Integration reminder", campaignIds: ["a", "b", "c"], category: "Utility",
    language: "English", status: "Approved", dateType: "createdAt", range: "custom", from: "2025-05-03", to: "2025-05-03", page: 1, limit: 1 };
  const first = await service.getTemplates(params);
  assert.equal(first.total, 2);
  assert.equal(first.records[0].id, 42);
  assert.deepEqual(first.records[0].campaignUsage, { count: 1, campaign: "Campaign A" });
  assert.equal((await service.getTemplates({ ...params, page: 2 })).records[0].id, 43);
  assert.deepEqual((await service.getRecentTemplates(params)).records.map(item => item.id), [43]);
  assert.deepEqual((await service.getFavoriteTemplates(params)).records.map(item => item.id), [42]);
  assert.equal((await service.getTemplates({ ...params, campaignIds: ["c"] })).total, 0);
  assert.equal((await service.getTemplates({ ...params, campaignIds: [] })).total, 3);
  assert.equal((await service.getTemplates({ ...params, query: "unmatched" })).total, 0);
});

test("Automatic import tags normalize names, respect date and length, and avoid existing names", () => {
  const now = new Date("2026-11-26T20:00:00Z");
  assert.equal(importTagName("ERP Leads.csv", [], now), "erp_leads_2026-11-27");
  assert.equal(importTagName("ERP-Leads.CSV", ["ERP_LEADS_2026-11-27", "erp_leads_2026-11-27_02"], now), "erp_leads_2026-11-27_03");
  assert.equal(importTagName("!!!.csv", [], now), "contacts_2026-11-27");
  assert.equal(importTagName("मुंबई ग्राहक.csv", [], now), "मुंबई_ग्राहक_2026-11-27");
  assert.equal(importTagName("x".repeat(120) + ".csv", [], now).length, 40);
});

test("CSV validation handles quoted Unicode and multiline data, malformed rows, and required columns", () => {
  assert.throws(() => previewContacts("", []), /no contact records/i);
  assert.throws(() => previewContacts("name\nA", []), /phone/);
  assert.throws(() => previewContacts('phone,name\n+12025550100,"A', []), /quote/);
  assert.throws(() => previewContacts("phone\n", []), /no contact records/i);
  const parsed = previewContacts('\uFEFFphone,name,opt_in\n+12025550100,"नाम,\nA",opted_in\n12025550101,B,unknown\n+12025550102,C,yes\nabc,D,unknown', []);
  assert.equal(parsed.rows[0].name, "नाम,\nA");
  assert.equal(parsed.counts.new, 1);
  assert.equal(parsed.counts.invalid, 3);
  assert.equal(parsed.counts.country, 1);
});

test("Import policies attach one tag, preserve existing consent, and resolve deduplicated campaign recipients", () => {
  const tag = "upload_2026-11-27";
  const data = { tags: ["Old"], contacts: [{ id: "existing", name: "Old name", phone: "+12025550100", consent: "opted_out", tags: ["Old"] }] };
  const preview = previewContacts("phone,name,opt_in,tags\n+12025550100,New name,opted_in,CSV\n+12025550101,Eligible,opted_in,CSV\n+12025550101,Repeat,opted_in,Other\n123,Invalid,opted_in,Other", [data.contacts[0].phone]);
  for (const mode of ["skip", "merge", "update"]) {
    const result = applyImport(data, preview, mode, [tag, "Shared", tag]);
    assert.equal(result.inserted, 1);
    assert.equal(result.updated, Number(mode !== "skip"));
    assert.equal(result.skipped, mode === "skip" ? 2 : 1);
    assert.equal(result.invalid, 1);
    const existing = result.data.contacts.find(item => item.id === "existing");
    assert.equal(existing.name, mode === "update" ? "New name" : "Old name");
    assert.equal(existing.consent, "opted_out");
    assert.deepEqual(existing.tags, mode === "skip" ? ["Old"] : ["Old", "CSV", tag, "Shared"]);
    const source = getCampaignAudiences(result.data);
    const audience = resolveCampaignAudience(source, {
      groups: [`tag:${tag}`, "tag:Shared", "segment:opted-in"],
      contacts: [result.data.contacts[0].id],
    });
    assert.equal(audience.count, 1);
    assert.equal(audience.totalEntries, 4);
  }
  const invalidOnly = applyImport(data, { rows: [preview.rows.at(-1)] }, "skip", [tag]);
  assert.ok(!invalidOnly.data.tags.includes(tag));
});

test("CSV fixtures through 100,000 rows parse and link in bounded batches", t => {
  for (const count of [100, 1000, 10000, 50000, 100000]) {
    const csv = ["phone,name,opt_in", ...Array.from({ length: count }, (_, i) =>
      `+91980${String(i).padStart(7, "0")},Contact ${i},unknown`)];
    if (count > 1000) csv[count] = csv[1];
    const start = performance.now();
    const parsed = previewContacts(csv.join("\n"), []);
    const parsedAt = performance.now();
    let linked = 0;
    for (let offset = 0; offset < parsed.rows.length; offset += 1000) {
      const batch = applyImport({ tags: [], contacts: [] }, { rows: parsed.rows.slice(offset, offset + 1000) }, "skip", ["batch-tag"]);
      linked += batch.changedContacts.filter(contact => contact.tags.includes("batch-tag")).length;
    }
    assert.equal(parsed.rows.length, count);
    assert.equal(linked, count - Number(count > 1000));
    t.diagnostic(`${count} rows: ${(parsedAt - start).toFixed(1)} ms parse, ${(performance.now() - parsedAt).toFixed(1)} ms batch transforms (Node, without browser persistence)`);
  }
});

test("Batch metadata matches a full rebuild with legacy contacts sharing an eligible phone", () => {
  const contacts = [
    { id: "legacy-a", name: "A", phone: "+12025550100", consent: "opted_in", tags: ["Old"] },
    { id: "legacy-b", name: "B", phone: "+12025550100", consent: "opted_in", tags: ["Old", "Second"] },
    { id: "unrelated", name: "C", phone: "+919876500000", consent: "unknown", tags: [] },
  ];
  const tags = ["Old", "Second"];
  const parsed = previewContacts("phone,name,opt_in\n+12025550100,B,opted_out\n+447700900050,D,opted_in", []);
  const batch = applyImport({ contacts, tags }, parsed, "update", ["Imported"]);
  const incremental = updateImportMetadata(buildIndexes({ contacts, tags }).metadata, batch.data.tags, contacts.slice(0, 2), batch.changedContacts);
  assert.deepEqual(incremental, buildIndexes(batch.data).metadata);
  assert.equal(incremental.tagGroups.find(group => group.name === "Old").count, 1);
  assert.equal(incremental.tagGroups.find(group => group.name === "Imported").count, 1);
  assert.equal(incremental.tagCounts.Imported, 2);
});

test("Mock template approval updates only due submissions and preserves rejection reasons", () => {
  const storage = new Map([["campaign-platform-demo-templates", JSON.stringify([
    { id: "approval-a", name: "test approval A", language: "en", status: "pending", demoApprovalAt: 100 },
    { id: "approval-b", name: "test approval B", language: "en", status: "pending", demoApprovalAt: 200, demoApprovalOutcome: "rejected" },
    { id: "legacy-pending", name: "test legacy pending", language: "en", status: "pending" },
  ])]]);
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  assert.equal(refreshDemoApprovals(99), false);
  assert.equal(refreshDemoApprovals(100), true);
  assert.equal(loadTemplates().find(item => item.id === "approval-a").status, "approved");
  assert.equal(loadTemplates().find(item => item.id === "approval-b").status, "pending");
  assert.equal(refreshDemoApprovals(200), true);
  const records = loadTemplates();
  assert.equal(records.find(item => item.id === "approval-b").status, "rejected");
  assert.match(records.find(item => item.id === "approval-b").rejectionReason, /demo reviewer/);
  assert.equal(records.find(item => item.id === "legacy-pending").status, "pending");
  assert.equal(refreshDemoApprovals(201), false);
});

test("Campaign launch checks approval, compatible active sender, audience and future schedule", () => {
  const sender = { id: "2", connection: "Connected" };
  const accounts = [{ status: "Active", numbers: [{ id: "1", connection: "Connected" }, sender] },
    { status: "Token expired", numbers: [{ id: "3", connection: "Connected" }] }];
  const template = { status: "approved", accountId: 1 };
  assert.equal(compatibleSender(template, sender, accounts), true);
  assert.equal(compatibleSender({ ...template, accountId: 3 }, sender, accounts), false);
  const draft = { name: "Demo", count: 1, template, compatible: true, timing: "later", date: "2026-11-27T10:00:00Z", rate: 20 };
  const now = Date.parse("2026-11-27T09:00:00Z");
  assert.equal(campaignLaunchBlock(draft, now), "");
  assert.match(campaignLaunchBlock({ ...draft, template: { ...template, status: "pending" } }, now), /approved template/);
  assert.match(campaignLaunchBlock({ ...draft, template: undefined }, now), /available template/);
  assert.match(campaignLaunchBlock({ ...draft, compatible: false }, now), /connected sender/);
  assert.match(campaignLaunchBlock(draft, Date.parse(draft.date)), /future time/);
  assert.match(campaignLaunchBlock({ ...draft, count: 0 }, now), /eligible recipients/);
  const records = [{ id: "legacy" }, { id: "a", organizationId: "demo-vritti" }, { id: "b", organizationId: "other" }];
  assert.deepEqual(campaignsForOrganization(records, "other").map(({ id }) => id), ["b"]);
  assert.deepEqual(campaignsForOrganization(records, "demo-vritti").map(({ id }) => id), ["legacy", "a"]);
});
