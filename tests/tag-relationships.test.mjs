import assert from "node:assert/strict";
import test from "node:test";
import { resolveAudiencePlan } from "../src/pages/campaigns/audiencePlan.js";
import { buildIndexes } from "../src/pages/contacts/contactStats.js";
import { editTagMembership, editTagMetadata, preserveTagIds, removeTagMemberships, removeTagMetadata, tagNameError, tagResults } from "../src/pages/contacts/tagModel.js";

const contact = { id: "contact-a", phone: "+12025550123", name: "A", consent: "opted_in", tags: ["Old", "Other"] };

test("rename preserves a legacy draft ID, overlapping audience, and membership through metadata rebuild", () => {
  const initial = buildIndexes({ contacts: [contact], tags: ["Old", "Other"] }).metadata;
  const renamed = editTagMetadata(initial, initial.tagGroups[0], "New");
  const updated = editTagMembership(contact, "Old", "New");
  const rebuild = buildIndexes({ contacts: [updated], tags: renamed.tags });
  const metadata = preserveTagIds(rebuild.metadata, renamed);
  const plan = resolveAudiencePlan(metadata, { groups: ["tag:Old", "tag:Other"], contacts: [] }, true, rebuild.audience);
  assert.deepEqual(updated.tags, ["New", "Other"]);
  assert.equal(metadata.tagCounts.New, 1);
  assert.equal(plan.count, 1);
  assert.equal(plan.totalEntries, 2);
  assert.equal(plan.recipients[0].id, contact.id);
});

test("delete preserves contact data and recreating a name does not revive a deleted draft ID", () => {
  const original = buildIndexes({ contacts: [contact], tags: ["Old", "Other"] }).metadata;
  const removed = editTagMetadata(original, original.tagGroups[0], null);
  const recreated = editTagMetadata(removed, null, "Old");
  assert(!removed.tags.includes("Old"));
  assert.equal(removed.total, 1);
  assert.deepEqual(editTagMembership(contact, "Old", null), { ...contact, tags: ["Other"] });
  assert.notEqual(recreated.tagGroups.find(tag => tag.name === "Old").id, "tag:Old");
});

test("tag validation and all four sort orders are deterministic with search", () => {
  const source = [{ name: "Zulu" }, { name: "Bravo" }, { name: "alpha" }, { name: "Echo" }];
  const counts = { Zulu: 10, Bravo: 1, alpha: 10, Echo: 0 };
  const sort = (key, query = "") => tagResults(source, counts, query, key).map(({ name }) => name);
  assert.deepEqual(sort("name"), ["alpha", "Bravo", "Echo", "Zulu"]);
  assert.deepEqual(sort("reverse"), ["Zulu", "Echo", "Bravo", "alpha"]);
  assert.deepEqual(sort("most"), ["alpha", "Zulu", "Bravo", "Echo"]);
  assert.deepEqual(sort("fewest", "a"), ["Bravo", "alpha"]);
  assert.match(tagNameError("  ALPHA  ", ["alpha"]), /already exists/);
  assert.match(tagNameError("   ", []), /Enter/);
  assert.equal(tagNameError("ALPHA", ["alpha"], "alpha"), "");
});

test("bulk removal only drops selected memberships and preserves contact metadata and other tag IDs", () => {
  const tagged = { ...contact, tags: ["Old", "Other", "Keep"] };
  const metadata = buildIndexes({ contacts: [tagged], tags: tagged.tags }).metadata;
  const remove = new Set(["Old", "Other"]);
  assert.deepEqual(removeTagMemberships(tagged, remove), { ...tagged, tags: ["Keep"] });
  assert.equal(removeTagMemberships({ ...tagged, tags: ["Keep"] }, remove), null);
  const updated = removeTagMetadata(metadata, remove);
  assert.deepEqual(updated.tagGroups, [{ id: "tag:Keep", name: "Keep", count: 1 }]);
  assert.deepEqual(updated.tagCounts, { Keep: 1 });
  assert.equal(updated.total, metadata.total);
  assert.equal(updated.optedInUnique, metadata.optedInUnique);
  assert.deepEqual(updated.consentCounts, metadata.consentCounts);
});
