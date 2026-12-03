import { localCalendarDate, localDateKey } from "../../services/searchValues.js";

export const firstDate = "2025-01-01";
export const emptyRange = { from: "", to: "" };
export const datePresets = [
  ["today", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"],
  ["this-month", "This month"], ["month", "Last month"],
];

export function dateRangeForPreset(id, now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const date = (monthIndex, dayOfMonth) => localDateKey(new Date(year, monthIndex, dayOfMonth).getTime());
  if (id === "this-month") return { from: date(month, 1), to: date(month + 1, 0) };
  if (id === "month") return { from: date(month - 1, 1), to: date(month, 0) };
  if (id === "yesterday") return { from: date(month, day - 1), to: date(month, day - 1) };
  if (id === "week") {
    const monday = day - ((now.getDay() + 6) % 7);
    return { from: date(month, monday - 7), to: date(month, monday - 1) };
  }
  const days = id === "today" ? 1 : Number(id);
  return days > 0 ? { from: date(month, day - days + 1), to: date(month, day) } : emptyRange;
}

export function selectRangeDay(range, day, awaitingEnd) {
  if (!awaitingEnd) return { from: day, to: "" };
  return day < range.from ? { from: day, to: range.from } : { from: range.from, to: day };
}

export function validDateRange({ from, to }, min, max, allowOpenEnded = false) {
  const validDay = day => Boolean(localCalendarDate(day)) && day >= min && day <= max;
  return Boolean((allowOpenEnded ? from || to : from && to)
    && (!from || validDay(from)) && (!to || validDay(to)) && (!from || !to || from <= to));
}

export function calendarDays(year, month) {
  return [
    ...Array(new Date(year, month, 1).getDay()).fill(null),
    ...Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index) =>
      localDateKey(new Date(year, month, index + 1).getTime())),
  ];
}

export function filterDateKey(value) {
  return localCalendarDate(typeof value === "string" ? value : "") ? value : localDateKey(value);
}
