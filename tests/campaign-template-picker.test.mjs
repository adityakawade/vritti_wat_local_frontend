import assert from "node:assert/strict";
import test from "node:test";
import { campaignTemplateChoices, templatePageSize } from "../src/pages/campaigns/campaignTemplateChoices.js";
import { createTemplateService } from "../src/services/demoTemplates.js";

for (const total of [0, 1, 10, 100, 500, 1000]) {
  test(`campaign template search with ${total} templates`, () => {
    const templates = Array.from({ length: total }, (_, id) => ({ id, name: `offer_${id}`, status: "approved" }));
    const result = campaignTemplateChoices(templates, "", "", 0);
    assert.equal(result.total, total);
    assert.equal(result.records.length, Math.min(total, templatePageSize));
    if (total) assert.equal(campaignTemplateChoices(templates, "", `OFFER_${total - 1}`, 0).records.at(-1).id, total - 1);
    if (total > templatePageSize) assert.equal(campaignTemplateChoices(templates, "", "", 1).records[0].id, templatePageSize);
  });
}

test("only approved templates and the persisted selection are offered", () => {
  const templates = [
    { id: 1, name: "offer", status: "approved" },
    { id: 2, name: "offer", status: "pending" },
    { id: 3, name: "offer", status: "draft" },
  ];
  assert.deepEqual(campaignTemplateChoices(templates, "2", "offer", 0).records.map(({ id }) => id), [1, 2]);
  assert.equal(campaignTemplateChoices(templates, "", "absent", 5).total, 0);
});

test("campaign template choices return four rows and identify the page of the selected ID", () => {
  const templates = Array.from({ length: 9 }, (_, id) => ({ id, name: `offer_${id}`, status: "approved" }));
  const second = campaignTemplateChoices(templates, "8", "", 1);
  assert.deepEqual(second.records.map(({ id }) => id), [4, 5, 6, 7]);
  assert.deepEqual([second.from, second.to, second.total, second.pages, second.selectedPage], [5, 8, 9, 3, 3]);
  assert.deepEqual(campaignTemplateChoices(templates, "8", "", 2).records.map(({ id }) => id), [8]);
});

test("the shared template service protects explicitly scoped templates", async () => {
  const previousStorage = globalThis.localStorage;
  const storage = new Map();
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  const foreign = { id: "foreign", name: "foreign", organizationId: "org-b", status: "approved", language: "en" };
  const local = { ...foreign, id: "local", name: "local", organizationId: "org-a" };
  storage.set("campaign-platform-demo-settings", JSON.stringify({ accounts: [], organizationId: "org-a" }));
  storage.set("campaign-platform-demo-templates", JSON.stringify([foreign, local]));
  try {
    const service = createTemplateService();
    assert.equal((await service.getTemplateById("local")).id, "local");
    await assert.rejects(service.getTemplateById("foreign"), /no longer available/i);
    await service.deleteTemplate(["foreign"]);
    storage.set("campaign-platform-demo-settings", JSON.stringify({ accounts: [], organizationId: "org-b" }));
    assert.equal((await service.getTemplateById("foreign")).id, "foreign");
  } finally {
    globalThis.localStorage = previousStorage;
  }
});
