import assert from "node:assert/strict";
import test from "node:test";
import { loadContacts } from "../src/pages/contacts/contactData.js";
import { loadCampaigns } from "../src/services/demoCampaigns.js";
import { loadTemplates } from "../src/services/demoTemplates.js";

test("a fresh workspace has no bundled business records", () => {
  assert.deepEqual(loadContacts(), { contacts: [], tags: [] });
  assert.deepEqual(loadCampaigns(), []);
  assert.deepEqual(loadTemplates(), []);
});

test("the local reset purges business storage once and preserves configuration", async () => {
  const { resetLocalBusinessData } = await import("../src/services/localBusinessReset.js");
  const records = new Map([
    ["campaign-platform-demo-contacts:other", "legacy"],
    ["campaign-platform-demo-segments:other", "legacy"],
    ["campaign-platform-demo-templates", "legacy"],
    ["campaign-platform-demo-campaigns-relationships-v2", "legacy"],
    ["campaign-platform-demo-settings", "settings"],
    ["campaign-theme", "light"],
  ]);
  const storage = {
    get length() { return records.size; },
    key: index => [...records.keys()][index],
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  };
  const removed = [];
  const database = {
    databases: async () => [{ name: "campaign-platform-demo-contacts:other" }, { name: "auth" }],
    deleteDatabase(name) {
      const request = {};
      queueMicrotask(() => { removed.push(name); request.onsuccess(); });
      return request;
    },
  };
  await resetLocalBusinessData(storage, database);
  assert.deepEqual(removed.sort(), ["campaign-platform-demo-campaign-snapshots", "campaign-platform-demo-contacts", "campaign-platform-demo-contacts:other", "campaign-platform-demo-template-media"]);
  assert.equal(records.get("campaign-platform-demo-settings"), "settings");
  assert.equal(records.get("campaign-theme"), "light");
  assert.equal(records.has("campaign-platform-demo-templates"), false);
  assert.equal(records.has("campaign-platform-demo-campaigns-relationships-v2"), false);
  records.set("campaign-platform-demo-templates", "created after reset");
  await resetLocalBusinessData(storage, database);
  assert.equal(records.get("campaign-platform-demo-templates"), "created after reset");
  assert.equal(records.has("campaign-platform-demo-segments:other"), false);
  assert.equal(removed.length, 4);
});
