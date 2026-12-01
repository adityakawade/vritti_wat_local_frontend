import assert from "node:assert/strict";
import test from "node:test";
import { contactPage, defaultFilters, queryContacts } from "../src/pages/contacts/contactQuery.js";
import { loadContacts } from "../src/pages/contacts/contactData.js";
import { getCampaignAudiences, resolveCampaignAudience } from "../src/pages/campaigns/campaignAudience.js";
import { campaignDisplay } from "../src/pages/campaigns/campaignDisplay.js";
import { createTemplateService } from "../src/services/demoTemplates.js";
import { localCalendarDate, phoneMatches, phoneQuery, searchText } from "../src/services/searchValues.js";

const contacts = [
  { id: "a", name: "Asha Mehta", phone: "+1 (202) 555-0101", consent: "opted_in", tags: ["Red", "Blue"], createdAt: "2024-02-29T00:00:00" },
  { id: "b", name: "आशा शर्मा", phone: "+919000000110", consent: "unknown", tags: ["Red"], createdAt: "2024-02-29T23:59:59.999" },
  { id: 7, name: "मराठी ग्राहक", phone: "+919000000777", consent: "opted_in", tags: ["Blue"], createdAt: "2024-03-01T00:00:00" },
  { id: "d", name: null, phone: null, consent: undefined, tags: null },
  { id: "e", name: "Asha [QA]", phone: "+442079460123", consent: "opted_out", tags: [], createdAt: "2023-12-31T12:00:00" },
  { id: "f", name: "Older", phone: "+442079460124", consent: "opted_out", tags: [], createdAt: "2024-01-01T00:00:00" },
];
const sortedIds = (arr) => arr.map(item => item.id);
const contactIds = (search = "", filters = {}, sort = "newest") => sortedIds(queryContacts(contacts, search, { ...defaultFilters, ...filters }, sort));

test("search accepts whitespace, casing, Hindi and Marathi, literal punctuation, and formatted phones", () => {
  const cases = [
    ["", [7, "b", "a", "f", "e", "d"]],
    ["Asha Mehta", ["a"]], ["ash", ["a", "e"]], ["mehta", ["a"]], ["  ASHA   meHTA  ", ["a"]],
    ["(202) 555-0101", ["a"]], ["5550101", ["a"]], ["[qa]", ["e"]], ["आशा", ["b"]], ["ग्राहक", [7]],
    ["no result", []], ["x".repeat(5000), []], ["Asha [QA]", ["e"]],
  ];
  for (const [query, expected] of cases) assert.deepEqual(contactIds(query), expected, query);
  assert.equal(searchText("Cafe\u0301"), searchText("CAFÉ"));
  assert.equal(phoneMatches("+1 (202) 555-0101", phoneQuery("2025550101")), true);
  assert.equal(phoneMatches("+1 (202) 555-0101", phoneQuery("Asha 0101")), false);
});

test("Contacts combines independent filter categories with ANY or ALL tags", () => {
  assert.deepEqual(contactIds("", { tags: ["Red", "Blue"] }), [7, "b", "a"]);
  assert.deepEqual(contactIds("", { tags: ["Blue", "Red"], match: "all" }), ["a"]);
  assert.deepEqual(contactIds("", { tags: ["Blue", "Red"], consent: "opted_in", country: "+91" }), [7]);
  assert.deepEqual(contactIds("आशा", { tags: ["Blue", "Red"], match: "all" }), []);
  assert.deepEqual(contactIds("आशा", { tags: ["Red"], match: "all" }), ["b"]);
  assert.deepEqual(contactIds("", { tagged: "untagged", consent: "unknown" }), ["d"]);
  assert.deepEqual(contactIds("", { tags: ["Deleted tag"] }), []);
  const filtered = queryContacts(contacts, "asha", defaultFilters, "oldest");
  assert.deepEqual(contactPage(filtered, 9, 1), { records: [contacts[0]], page: 2, pages: 2, from: 2, to: 2 });
  assert.deepEqual(contactPage([], 9, 50), { records: [], page: 1, pages: 1, from: 0, to: 0 });
  assert.deepEqual(sortedIds(contacts), ["a", "b", 7, "d", "e", "f"]);
});

test("Contacts accepts one-sided, leap-day, and year-boundary filters and rejects invalid dates", () => {
  assert.deepEqual(contactIds("", { from: "2024-02-29", to: "2024-02-29" }), ["b", "a"]);
  assert.deepEqual(contactIds("", { from: "2024-03-01" }), [7]);
  assert.deepEqual(contactIds("", { to: "2023-12-31" }), ["e"]);
  assert.deepEqual(contactIds("", { from: "2023-12-31", to: "2024-01-01" }), ["f", "e"]);
  assert.deepEqual(contactIds("", { from: "2090-01-01" }), []);
  assert.deepEqual(contactIds("", { from: "2024-03-01", to: "2024-02-29" }), []);
  assert.deepEqual(contactIds("", { from: "2024-02-30" }), []);
  assert.equal(localCalendarDate("2023-02-29"), null);
});

test("Calendar ranges include the full local day at daylight-saving transitions", () => {
  for (const [day, next] of [["2024-03-10", "2024-03-11"], ["2024-11-03", "2024-11-04"]]) {
    const rows = [
      { id: "start", createdAt: day + "T00:00:00", name: "Start" },
      { id: "end", createdAt: day + "T23:59:59.999", name: "End" },
      { id: "following", createdAt: next + "T00:00:00", name: "Next day" },
    ];
    assert.deepEqual(sortedIds(queryContacts(rows, "", { ...defaultFilters, from: day, to: day }, "oldest")), ["start", "end"]);
  }
});

test("Legacy optional fields stay searchable, and campaign audience eligibility and deduplication hold", () => {
  const payload = JSON.stringify({ contacts, tags: ["Red", "Blue", null] });
  globalThis.localStorage = { getItem: () => payload };
  const data = loadContacts();
  assert.deepEqual(data.contacts[3], { id: "d", name: "", phone: "", tags: [] });
  assert.deepEqual(data.tags, ["Red", "Blue"]);
  const audience = getCampaignAudiences(data);
  assert.deepEqual(sortedIds(audience.individuals), ["a", 7]);
  const selection = resolveCampaignAudience(audience, { groups: ["tag:Blue", "tag:Red"], contacts: [7] });
  assert.deepEqual(sortedIds(selection.recipients), ["a", 7]);
  assert.equal(selection.totalEntries, 4);
  assert.equal(JSON.parse(payload).contacts[3].tags, null);
  assert.equal(campaignDisplay({ templateId: 42 }, { name: "Current template", body: "QA" }).templateName, "Current template");
  assert.equal(campaignDisplay({ templateId: "deleted" }).templateName, "—");
});

test("Templates filters by calendar date, sorts timestamps chronologically, and handles missing fields and mixed IDs", async () => {
  const key = "campaign-platform-demo-templates";
  const activity = "campaign-platform-demo-template-activity";
  const late = +new Date("2024-02-29T23:59:59.999");
  const records = [
    { id: 42, name: "qa alpha report", category: "Utility", language: "en", status: "approved", createdAt: "2024-02-29T00:00:00", updatedAt: "2024-02-29T00:00:00" },
    { id: "next", name: "qa next report", category: "Utility", language: "en", status: "approved", createdAt: "2024-03-01T00:00:00", updatedAt: "2024-03-01T00:00:00" },
    { id: "late", name: "qa beta report", category: "Utility", language: "en", status: "approved", createdAt: late, updatedAt: late },
    { id: "draft", name: "qa draft report", category: "Utility", language: "hi", status: "draft", createdAt: late, updatedAt: late },
    { id: "missing", name: "qa missing report", language: null, category: null, updatedAt: null },
    { id: "unnamed", name: null, category: "QA missing report", language: null, updatedAt: "not a date" },
    { id: "offset-a", name: "offset qa", language: "en", updatedAt: "2024-02-29T23:45:00+05:30" },
    { id: 71, name: "offset qa", language: "hi", updatedAt: "2024-02-29T20:15:00Z" },
  ];
  const storage = new Map([[key, JSON.stringify(records)], [activity, JSON.stringify({ favorites: ["42", "next"] })]]);
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const service = createTemplateService();
  const filters = { view: "all", query: "qa  REPORT", category: "Utility", language: "English", status: "Approved", dateType: "createdAt", range: "custom", from: "2024-02-29", to: "2024-02-29", page: 1, limit: 1 };
  const first = await service.getTemplates({ ...filters, query: "  REPORT  " });
  assert.deepEqual(sortedIds(first.records), ["late"]);
  assert.equal(first.total, 2);
  const second = await service.getTemplates({ ...filters, query: "report", page: 99 });
  assert.deepEqual(sortedIds(second.records), [42]);
  assert.equal(second.page, 2);
  assert.deepEqual(sortedIds((await service.getTemplates({ ...filters, query: "no-such-template" })).records), []);
  assert.deepEqual(sortedIds((await service.getTemplates({ ...filters, query: "offset qa", range: "any", category: "", language: "", status: "", limit: 25 })).records), [71, "offset-a"]);
  assert.deepEqual(sortedIds((await service.getTemplates({ ...filters, query: "qa missing report", range: "any", category: "", language: "", status: "", limit: 25 })).records), ["missing", "unnamed"]);
  for (const invalid of [
    { from: "" }, { to: "" }, { to: "2024-02-28" }, { to: "2024-02-30" },
  ]) await assert.rejects(service.getTemplates({ ...filters, ...invalid }), RangeError);
  assert.deepEqual(sortedIds((await service.getFavoriteTemplates({ ...filters, query: "report", limit: 25 })).records), [42]);
  await service.toggleFavorite("42", false);
  assert.equal((await service.getFavoriteTemplates({ ...filters, query: "report", limit: 25 })).total, 0);
  assert.equal((await service.getTemplateById("42")).id, 42);
  assert.equal(JSON.parse(storage.get(key)).length, 8);
});
