import { consentLabels, normalizePhone } from "./contactData.js";
import { tagCatalog } from "./contactQuery.js";

const readRows = (text) => {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let afterQuote = false;

  const addField = () => {
    row.push(field);
    field = "";
    afterQuote = false;
  };

  const addRow = () => {
    addField();
    if (row.some((cell) => cell.trim())) rows.push(row);
    row = [];
  };

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character !== '"') field += character;
      else if (text[index + 1] === '"') {
        field += '"';
        index++;
      } else {
        quoted = false;
        afterQuote = true;
      }
    } else if (character === ",") {
      addField();
    } else if (character === "\r" || character === "\n") {
      addRow();
      if (character === "\r" && text[index + 1] === "\n") index++;
    } else if (character === '"' && !field && !afterQuote) {
      quoted = true;
    } else if (character === '"' || afterQuote) {
      throw new Error("Check the quotation marks in your CSV.");
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("A CSV field has an unclosed quote.");
  addRow();
  return rows;
};


export function previewContacts(text, existingPhones) {
  const [headers = [], ...records] = readRows(text.replace(/^\uFEFF/, ""));
  if (!headers.length) throw Error("The CSV has no contact records.");
  const columns = headers.map(header => header.trim().toLowerCase());
  const phoneColumn = columns.indexOf("phone");
  if (phoneColumn < 0) throw Error('The CSV needs a "phone" column.');
  if (new Set(columns).size !== columns.length) throw Error("Each CSV column must have a unique header.");
  if (columns.includes("")) throw Error("A CSV column is missing a header.");
  if (!records.length) throw Error("The CSV has no contact records.");
  const nameColumn = columns.indexOf("name");
  const consentColumn = columns.includes("opt_in") ? columns.indexOf("opt_in") : columns.indexOf("opt_in_status");
  const sourceColumn = columns.indexOf("opt_in_source");
  const tagColumn = columns.indexOf("tags");
  const existing = new Set(existingPhones.map(normalizePhone).filter(Boolean));
  const seen = new Set();
  const counts = { new: 0, existing: 0, repeated: 0, invalid: 0, missing: 0, phone: 0, country: 0 };
  const rows = records.map((row, index) => {
    const raw = row[phoneColumn]?.trim() ?? "";
    const phone = normalizePhone(raw);
    const name = row[nameColumn]?.trim() ?? "";
    const consent = row[consentColumn]?.trim().toLowerCase() || "";
    const consentSource = row[sourceColumn]?.trim() || "";
    const tags = (row[tagColumn] ?? "").split("|").map(tag => tag.trim()).filter(Boolean);
    let error = "";
    if (row.length !== headers.length) error = "Column count does not match the header.";
    else if (!raw) { counts.missing++; error = "Phone is required."; }
    else if (!phone) {
      if (/^\d+$/.test(raw.replace(/[\s().-]/g, ""))) { counts.country++; error = "Missing country code. Use an international number starting with +."; }
      else { counts.phone++; error = "Invalid phone number."; }
    } else if (consent && !Object.hasOwn(consentLabels, consent)) error = "Unknown opt-in status.";
    const kind = error ? "invalid" : seen.has(phone) ? "repeated" : existing.has(phone) ? "existing" : "new";
    if (!error) seen.add(phone);
    counts[kind]++;
    return { number: index + 1, kind, name, phone: phone || raw, consent, consentSource, tags, error };
  });
  return { rows, counts, columns };
}

export function importTagName(filename, tags, now = new Date()) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
  const base = filename.replace(/\.csv$/i, "").normalize("NFKC").toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || "contacts";
  const existing = new Set(tags.map(name => name.trim().toLowerCase()));
  for (let number = 1; ; number++) {
    const suffix = "_" + date + (number === 1 ? "" : "_" + String(number).padStart(2, "0"));
    const name = base.slice(0, 40 - suffix.length).replace(/[\uD800-\uDBFF]$/u, "").replace(/_+$/, "") + suffix;
    if (!existing.has(name)) return name;
  }
}

export function applyImport(data, preview, mode, sharedTags, { confirmed, optInSource, accountId } = {}) {
  const catalog = tagCatalog(data.tags);
  const byPhone = new Map(data.contacts.map(contact => [normalizePhone(contact.phone), contact]));
  const additions = [];
  const updates = new Map();
  const errors = [];
  let skipped = 0;
  let repeated = 0;
  const timestamp = Date.now();

  for (const row of preview.rows) {
    const { number, kind, phone, name, consent } = row;
    if (kind === "invalid") { errors.push([String(number), phone, row.error]); continue; }
    const existing = byPhone.get(phone);
    if (kind === "repeated" || (existing && (mode === "skip" || existing.archivedAt))) {
      skipped++;
      if (kind === "repeated") repeated++;
      errors.push([String(number), phone, kind === "repeated" ? "Duplicate within the CSV." : existing.archivedAt ? "Archived contact skipped. Restore it before importing updates." : "Existing contact skipped."]);
      continue;
    }
    const tags = [...new Set([...row.tags, ...sharedTags].map(catalog.resolve).filter(Boolean))];
    const source = row.consentSource || optInSource?.trim();
    if (!existing) {
      additions.push({
        id: crypto.randomUUID(), name, phone, consent: consent || (confirmed === true ? "opted_in" : "unknown"), tags,
        ...(source ? { optInSource: source } : {}),
        ...(accountId ? { importAccountId: accountId } : {}),
        createdAt: timestamp,
      });
      continue;
    }
    const next = { ...existing, tags: [...new Set([...existing.tags, ...tags])] };
    if (mode === "update") {
      if (name) next.name = name;
      if (consent === "opted_out" && existing.consent !== "opted_out") {
        next.consent = "opted_out";
        if (source) next.optInSource = source;
        else delete next.optInSource;
      }
    }
    if (next.name !== existing.name || next.consent !== existing.consent || next.tags.length !== existing.tags.length) {
      updates.set(existing.id, next);
    } else {
      skipped++;
      errors.push([String(number), phone, "Duplicate has no changes."]);
    }
  }
  return {
    data: { ...data, contacts: [...additions, ...data.contacts.map(contact => updates.get(contact.id) ?? contact)], tags: catalog.values() },
    changedContacts: [...additions, ...updates.values()],
    inserted: additions.length, updated: updates.size, skipped, repeated, invalid: errors.length - skipped, errors,
  };
}

export function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function downloadCsv(rows, filename) {
  const blob = new Blob(rows.map(row => row.map(csvCell).join(",") + "\r\n"), { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const exportContacts = contacts => downloadCsv([
  ["name", "phone", "opt_in", "tags", "opt_in_source"],
  ...contacts.map(({ name, phone, consent, tags, optInSource }) => [name, phone, consent, tags.join("|"), optInSource]),
], "demo-contacts.csv");
