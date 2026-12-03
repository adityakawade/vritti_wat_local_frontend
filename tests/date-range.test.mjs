import test from "node:test";
import assert from "node:assert/strict";
import { datePresets, dateRangeForPreset, selectRangeDay, validDateRange, calendarDays } from "../src/components/ui/dateRange.js";
import { filterCampaignRows } from "../src/pages/campaigns/campaignFilters.js";

test("calendar presets use the local current date and inclusive endpoints", () => {
  const now = new Date(2028, 2, 2, 10);
  assert.deepEqual(datePresets.map(([id]) => dateRangeForPreset(id, now)), [
    { from: "2028-03-02", to: "2028-03-02" },
    { from: "2028-02-25", to: "2028-03-02" },
    { from: "2028-02-02", to: "2028-03-02" },
    { from: "2028-03-01", to: "2028-03-31" },
    { from: "2028-02-01", to: "2028-02-29" },
  ]);
});

test("calendar selects ordered cross-year and same-day ranges and validates bounds", () => {
  const first = selectRangeDay({}, "2028-01-02", false);
  assert.deepEqual(selectRangeDay(first, "2027-12-30", true), { from: "2027-12-30", to: "2028-01-02" });
  assert.deepEqual(selectRangeDay(first, first.from, true), { from: first.from, to: first.from });
  assert.equal(validDateRange({ from: "2024-12-31", to: "2025-01-01" }, "2025-01-01", "2028-12-31"), false);
  assert.equal(validDateRange({ from: "2028-02-29", to: "" }, "2025-01-01", "2028-12-31", true), true);
  assert.equal(calendarDays(2028, 1).filter(Boolean).length, 29);
});

test("campaign creation date intersects search, status and template before paging", () => {
  const row = (id, createdAt, status = "completed", templateId = "t", term = "holiday") =>
    ({ campaign: { id, createdAt, updatedAt: "2028-01-02", status, templateId }, terms: [term], display: {} });
  const rows = [row(1, "2027-12-31"), row(2, "2028-01-02"), row(3, "2028-01-03"), row(4, undefined),
    row(5, "2028-01-02", "draft"), row(6, "2028-01-02", "completed", "other"), row(7, "2028-01-02", "completed", "t", "other")];
  const matches = filterCampaignRows(rows, { query: "holiday", status: "completed", templateIds: new Set(["t"]),
    dateRange: { from: "2027-12-31", to: "2028-01-02" } });
  assert.deepEqual(matches.map(({ campaign }) => campaign.id), [1, 2]);
});
