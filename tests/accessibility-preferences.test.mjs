import test from "node:test";
import assert from "node:assert/strict";
import { defaults, readAccessibility, writeAccessibility } from "../src/services/accessibilityPreferences.js";

test("defaults validate strictly and keep preferences personal", () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  writeAccessibility(storage, "person-a", { ...defaults, textSize: "large", shortcuts: false });
  assert.deepEqual(readAccessibility(storage, "person-a"), { ...defaults, textSize: "large", shortcuts: false });
  assert.deepEqual(readAccessibility(storage, "person-b"), defaults);
  writeAccessibility(storage, "person-b", { textSize: "enormous", highContrast: "true", focus: true });
  assert.deepEqual(readAccessibility(storage, "person-b"), { ...defaults, focus: true });
  assert.deepEqual(readAccessibility(null, "person-a"), defaults);
});
