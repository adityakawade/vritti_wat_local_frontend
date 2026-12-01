import { previewContacts } from "./contactCsv.js";
import { readStoredContactData } from "./contactStore.js";

let rows = [];

async function readCsvText(file) {
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw Error("The selected file could not be opened. Reselect the CSV file and try again.");
  }
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" :
    bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw Error("The CSV encoding could not be read. Save the file as UTF-8 CSV and try again.");
  }
}

async function storedPhones(organizationId) {
  try {
    const { contacts } = await readStoredContactData(organizationId);
    return contacts.map(({ phone }) => phone);
  } catch {
    throw Error("Saved contacts could not be read to check duplicates. Open Contacts and verify that the workspace loads, then try again.");
  }
}
self.onmessage = async event => {
  try {
    const { file, phones, useDatabase, offset, size, organizationId } = event.data;
    if (file) {
      rows = [];
      const text = await readCsvText(file);
      const parsed = previewContacts(text, useDatabase ? await storedPhones(organizationId) : phones);
      rows = parsed.rows;
      const issues = [];
      for (const row of rows) if (row.kind !== "new" && issues.length < 15) issues.push(row);
      self.postMessage({ preview: { rows: rows.slice(0, 15), issues, total: rows.length, counts: parsed.counts, columns: parsed.columns } });
    } else {
      self.postMessage({ batch: rows.slice(offset, offset + size) });
    }
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
