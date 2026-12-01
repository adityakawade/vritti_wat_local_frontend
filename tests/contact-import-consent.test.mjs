import assert from "node:assert/strict";
import test from "node:test";
import { applyImport, previewContacts } from "../src/pages/contacts/contactCsv.js";
import { buildIndexes } from "../src/pages/contacts/contactStats.js";
import { startImport } from "../src/pages/contacts/contactImportJob.js";

const empty = { contacts: [], tags: [] };
const confirmed = { confirmed: true, optInSource: " Test signup ", accountId: "primary" };

test("500 blank-consent rows qualify after confirmation with the supplied source", () => {
  const rows = Array.from({ length: 500 }, (_, i) => `+1202555${String(i).padStart(4, "0")},,`);
  const preview = previewContacts(["phone,opt_in_status,opt_in_source", ...rows].join("\n"), []);
  const { data, inserted } = applyImport(empty, preview, "skip", ["test-import"], confirmed);
  assert.equal(inserted, 500);
  assert.ok(data.contacts.every(contact => contact.optInSource === "Test signup" && contact.importAccountId === "primary"));
  const { metadata } = buildIndexes(data);
  assert.equal(metadata.consentCounts.opted_in, 500);
  assert.equal(metadata.tagGroups[0].count, 500);
  assert.equal(metadata.optedInUnique, 500);
});

test("confirmation is required and explicit CSV values and missing sources are preserved", () => {
  assert.throws(() => startImport({ confirmed: false }), /confirm messaging consent/i);
  const preview = previewContacts("phone,opt_in,opt_in_source\n+12025550100,unknown,CSV form\n+12025550101,opted_out,\n+12025550102,opted_in,\n+12025550103, ,\ninvalid,,", []);
  const { data, invalid } = applyImport(empty, preview, "skip", [], confirmed);
  assert.equal(invalid, 1);
  assert.deepEqual(data.contacts.map(({ consent, optInSource }) => [consent, optInSource]), [
    ["unknown", "CSV form"], ["opted_out", "Test signup"], ["opted_in", "Test signup"], ["opted_in", "Test signup"],
  ]);
  const missing = previewContacts("phone\n+12025550104", []);
  const fallback = applyImport(empty, missing, "skip", [], { confirmed: true });
  assert.equal(fallback.data.contacts[0].consent, "opted_in");
  assert.equal(Object.hasOwn(fallback.data.contacts[0], "optInSource"), false);
  assert.equal(applyImport(empty, missing, "skip", []).data.contacts[0].consent, "unknown");
});

test("duplicate handling never opts an existing opted-out contact back in", () => {
  const existing = { id: "old", name: "Original", phone: "+12025550100", consent: "opted_out", optInSource: "Prior record", tags: ["Old"] };
  const previous = { contacts: [existing], tags: ["Old"] };
  for (const status of ["", "opted_in", "unknown", "opted_out"]) {
    const preview = previewContacts(`phone,name,opt_in\n${existing.phone},New,${status}\n${existing.phone},Repeat,opted_in`, [existing.phone]);
    for (const mode of ["skip", "merge", "update"]) {
      const result = applyImport(previous, preview, mode, ["Import"], confirmed);
      assert.equal(result.inserted, 0);
      assert.equal(result.repeated, 1);
      assert.equal(result.data.contacts[0].consent, "opted_out");
      assert.equal(result.data.contacts[0].optInSource, "Prior record");
      assert.deepEqual(result.data.contacts[0].tags, mode === "skip" ? ["Old"] : ["Old", "Import"]);
    }
  }
});
