import assert from "node:assert/strict";
import test from "node:test";
import { contactStorageKey } from "../src/pages/contacts/contactData.js";
import { defaultFilters } from "../src/pages/contacts/contactQuery.js";
import { commitContactData, contactSearchIntent, getContactMetadata, readContactMetadata, searchContactPage } from "../src/pages/contacts/contactRepository.js";
import { optedInSegment, resolveDemoAudience, searchAudienceContacts } from "../src/pages/campaigns/campaignAudience.js";

const contacts = [
  { id: "asha", name: "Asha Mehta", phone: "+1 202-555-0101", consent: "opted_in", tags: ["Red", "Blue"] },
  { id: "alias", name: "Asha duplicate", phone: "+12025550101", consent: "opted_in", tags: ["Blue"] },
  { id: "maya", name: "Maya Patel", phone: "+12025550102", consent: "opted_out", tags: ["Red"] },
  { id: "sam", name: "Sam Shah", phone: "+919000000103", consent: "opted_in", tags: ["Blue"] },
];
const data = { contacts, tags: ["Red", "Blue"] };
const criteria = { query: "", filters: defaultFilters, sort: "name", page: 1, size: 2 };

function savedBrowser() {
  const values = new Map([[contactStorageKey, JSON.stringify(data)]]);
  const reads = [];
  globalThis.localStorage = {
    get length() { return values.size; },
    key: index => [...values.keys()][index],
    getItem: key => { reads.push(key); return values.get(key) ?? null; },
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  return { values, reads };
}

test("idle and too-short queries never read legacy contact records", async () => {
  const { reads } = savedBrowser();
  assert.equal(readContactMetadata(), null);
  for (const query of ["", "a", "+1", "() - "]) {
    const result = await searchContactPage({ ...criteria, query, sort: "name-desc" });
    assert.deepEqual(result.records, []);
  }
  assert.equal(contactSearchIntent("", { ...defaultFilters, match: "all" }).active, false);
  assert.equal(contactSearchIntent("", { ...defaultFilters, from: "2026-12-01", to: "2026-11-01" }).invalidDates, true);
  assert.ok(!reads.includes(contactStorageKey));
});

test("contact queries page the combined results and expose separate filter metadata", async () => {
  const { reads } = savedBrowser();
  const match = await searchContactPage({
    ...criteria, query: "asha", filters: { ...defaultFilters, tags: ["Blue"], consent: "opted_in" }, page: 2, size: 1,
  });
  assert.deepEqual(match.records.map(({ id }) => id), ["asha"]);
  assert.equal(match.total, 2);
  assert.equal(match.page, 2);
  assert.equal(match.pages, 2);
  assert.equal(match.metadata.total, 4);
  assert.deepEqual(match.metadata.tagCounts, { Red: 2, Blue: 3 });
  reads.length = 0;
  assert.deepEqual(getContactMetadata().countries, ["+1", "+91"]);
  assert.ok(!reads.includes(contactStorageKey));
});

test("audience counts use metadata or the eligibility index and plans retain consenting unique recipients", async () => {
  const { reads } = savedBrowser();
  const metadata = commitContactData(data);
  reads.length = 0;
  assert.deepEqual(resolveDemoAudience(metadata, { groups: ["tag:Red"], contacts: [] }), { name: "Red", count: 1, totalEntries: 1 });
  assert.deepEqual(resolveDemoAudience(metadata, { groups: [optedInSegment], contacts: [] }),
    { name: "All opted-in contacts", count: 2, totalEntries: 3 });
  assert.equal(reads.length, 0);
  const individual = await searchAudienceContacts("2025550101", 1);
  assert.deepEqual(individual.records.map(({ id }) => id), ["asha", "alias"]);
  const plan = resolveDemoAudience(metadata, { groups: ["tag:Red", "tag:Blue"], contacts: [individual.records[0]] }, true);
  assert.equal(plan.totalEntries, 4);
  assert.deepEqual(plan.recipients.map(({ id }) => id), ["asha", "sam"]);
  assert.ok(!reads.includes(contactStorageKey));
});

test("failed local reads are reported rather than masquerading as an empty result", async () => {
  const { values } = savedBrowser();
  values.set(contactStorageKey, "{invalid JSON");
  await assert.rejects(searchContactPage({ ...criteria, query: "asha" }), SyntaxError);
});
