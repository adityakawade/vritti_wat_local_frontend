import assert from "node:assert/strict";
import test from "node:test";
import { campaignListingRows, filterCampaignRows, templateFilterCatalog } from "../src/pages/campaigns/campaignFilters.js";

const settings = {
  organizationId: "org",
  accounts: [{ name: "WhatsApp", numbers: [{ id: 1, number: "+1 202-555-0111" }, { id: 2, number: "+1 202-555-0112" }] }],
};
const templates = [
  { id: 10, name: "Diwali", language: "English", accountId: 1 },
  { id: 11, name: "Diwali", language: "Hindi", accountId: 2 },
  { id: 12, name: "Foreign organization", organizationId: "another", accountId: 1 },
  { id: 13, name: "Foreign account", accountId: 3 },
  { id: 14, accountId: 1 },
  { name: "Missing ID", accountId: 1 },
];
const campaigns = [
  { id: "a", name: "Diwali east", status: "completed", templateId: 10, senderNumber: "+1 202-555-0111" },
  { id: "b", name: "Diwali west", status: "completed", templateId: "11", senderNumber: "+1 202-555-0112" },
  { id: "c", name: "Diwali later", status: "scheduled", templateId: 10 },
  { id: "d", name: "Archived relationship", status: "completed", templateId: 99, templateSnapshot: { name: "Previous offer" } },
  { id: "e", name: "Legacy relationship", status: "draft", templateId: "welcome" },
  { id: "f", name: "Diwali no template", status: "draft" },
];

test("template options distinguish equal names and keep only scoped catalog and current campaign references", () => {
  const { catalog, options } = templateFilterCatalog(templates, campaigns, settings);
  assert.deepEqual([...catalog.keys()], ["10", "11", "14"]);
  const optionsById = new Map(options.map(option => [option.id, option]));
  assert.match(optionsById.get("10").detail, /English.*10/);
  assert.match(optionsById.get("11").detail, /Hindi.*11/);
  assert.equal(optionsById.get("99").name, "Previous offer");
  assert.equal(optionsById.get("welcome").name, "Subscriber welcome");
  assert.equal(optionsById.get("14").name, "Unnamed template");
  assert.equal(optionsById.has("undefined"), false);
});

test("campaign search, status and template IDs intersect, and multiple template IDs form a union", () => {
  const { catalog } = templateFilterCatalog(templates, campaigns, settings);
  const rows = campaignListingRows(campaigns, catalog);
  const ids = (query, status, ...templateIds) => filterCampaignRows(rows, { query, status, templateIds: new Set(templateIds) })
    .map(row => row.campaign.id);
  assert.deepEqual(ids("diwali", "completed", "10", "11"), ["a", "b"]);
  assert.deepEqual(ids("diwali", "scheduled", "10", "11"), ["c"]);
  assert.deepEqual(ids("diwali", "draft", "10", "11"), []);
  assert.deepEqual(ids("(202) 555-0112", ""), ["b"]);
  assert.deepEqual(ids("previous offer", "", "99"), ["d"]);
  assert.deepEqual(ids("subscriber welcome", "", "welcome"), ["e"]);
  assert.deepEqual(ids("", ""), ["a", "b", "c", "d", "e", "f"]);
});
