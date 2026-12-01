export function searchText(value) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

export const phoneQuery = query => /^[+\d().\s-]+$/.test(query) ? query.replace(/\D/g, "") : "";

export const phoneMatches = (phone, digits) =>
  Boolean(digits && String(phone ?? "").replace(/\D/g, "").includes(digits));

export function timestamp(value) {
  if (typeof value === "number") return Number.isFinite(new Date(value).getTime()) ? value : NaN;
  return typeof value === "string" && value.trim() ? Date.parse(value) : NaN;
}

export function localCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(value + "T00:00:00");
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

const businessDate = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });

export function localDateKey(value = Date.now()) {
  const date = timestamp(value);
  return Number.isFinite(date) ? businessDate.format(date) : "";
}
