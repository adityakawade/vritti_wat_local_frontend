import assert from "node:assert/strict";
import test from "node:test";
import { campaignSendingNumbers, compatibleSender } from "../src/pages/campaigns/campaignReadiness.js";
import { demoOrganizationId, loadSettings, whatsAppAccountsForOrganization } from "../src/services/demoSettings.js";
import { loadTemplates, saveTemplates } from "../src/services/demoTemplates.js";

test("Product update resolves to the same active WABA as both primary demo senders", () => {
  const product = { id: "product-update", accountId: "primary" };
  const accounts = whatsAppAccountsForOrganization(loadSettings());
  assert.deepEqual(campaignSendingNumbers(product, accounts).map(({ id }) => id), ["1", "2"]);
});

test("canonical and legacy references respect connection, account and organization", () => {
  const connected = (id, organizationId) => ({ id, organizationId, connection: "Connected" });
  const accounts = whatsAppAccountsForOrganization({ organizationId: "here", accounts: [
    { id: "waba1", status: "Active", numbers: [connected("1"), connected("2"), connected("3", "foreign")] },
    { id: "waba2", status: "Active", numbers: [connected("4")] },
    { id: "waba3", status: "Token expired", numbers: [connected("5")] },
    { id: "waba4", status: "Active", organizationId: "foreign", numbers: [connected("6")] },
  ] });
  for (const accountId of ["waba1", 1]) {
    const template = { accountId };
    assert.deepEqual(campaignSendingNumbers(template, accounts).map(({ id }) => id), ["1", "2"]);
    assert.equal(compatibleSender(template, connected("4"), accounts), false);
    assert.equal(compatibleSender(template, connected("3", "foreign"), accounts), false);
  }
  for (const accountId of ["waba3", "waba4", "missing", undefined]) {
    assert.deepEqual(campaignSendingNumbers({ accountId }, accounts), []);
  }
  assert.deepEqual(campaignSendingNumbers(null, accounts).map(({ id }) => id), ["1", "2", "4"]);
});

test("saved legacy demo records inherit the known mapping while arbitrary unmapped templates stay unmapped", () => {
  const previous = globalThis.localStorage;
  const data = new Map();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  try {
    const records = [{ id: "product-update", name: "Saved product update" }, { id: "unknown", name: "Unmapped" },
      { id: "welcome", name: "Foreign welcome", organizationId: "foreign" }];
    assert.equal(saveTemplates(records), true);
    const result = loadTemplates();
    assert.equal(result.find(({ id }) => id === "product-update").accountId, 1);
    assert.equal(result.find(({ id }) => id === "unknown").accountId, undefined);
    assert.equal(result.find(({ id }) => id === "welcome").accountId, undefined);
    assert.equal(loadSettings().organizationId, demoOrganizationId);
  } finally {
    globalThis.localStorage = previous;
  }
});
