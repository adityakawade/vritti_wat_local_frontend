import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { Modal } from "../../../components/ui/Modal.jsx";
import { button, input, primary } from "../../../components/ui/controlStyles.js";
import { downloadCsv, importTagName } from "../contactCsv.js";
import { startImport, showImport } from "../contactImportJob.js";
import { readContactData, usesContactDatabase } from "../contactStore.js";
import TagSelector from "./TagSelector.jsx";
import ImportSteps from "./ImportSteps.jsx";

const modes = { skip: "Skip duplicates", update: "Update existing contact details", merge: "Merge tags into existing contacts" };
const rowStatus = { new: "Ready", existing: "Existing contact", repeated: "Duplicate in CSV", invalid: "Invalid" };

export default function ContactImport({ tags, initialTags, onCancel, onOpenTags, campaignContext, onStarted }) {
  const { settings } = useOutletContext();
  const [organizationId] = useState(settings.organizationId);
  const accounts = settings.accounts.filter(({ status }) => status === "Active");
  const [accountId, setAccountId] = useState(() => accounts[0]?.id ?? "");
  const [optInSource, setOptInSource] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const accountAvailable = accounts.some(({ id }) => id === accountId);
  const [file, setFile] = useState(null);
  const [shared, setShared] = useState(initialTags);
  const [preview, setPreview] = useState(null);
  const [mode, setMode] = useState("skip");
  const [issues, setIssues] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const worker = useRef(null);
  const picker = useRef(null);
  const stage = preview ? 1 : 0;
  const generated = file && importTagName(file.name, [...tags, ...shared]);
  useEffect(() => () => worker.current?.terminate(), []);

  function choose(next) {
    setError("");
    if (!next) return;
    setConfirmed(false);
    worker.current?.terminate();
    worker.current = null;
    if (!/\.csv$/i.test(next.name) || !next.size) {
      setFile(null);
      setError(next.size ? "Choose a file with the .csv extension." : "The CSV file is empty. Choose a CSV with contact records.");
      return;
    }
    setFile(next);
  }

  async function review() {
    setError("");
    setReading(true);
    let parser;
    const fail = message => {
      if (parser && worker.current !== parser) return;
      parser?.terminate();
      worker.current = null;
      setReading(false);
      setError(message);
    };

    worker.current?.terminate();
    try {
      parser = new Worker(new URL("../contactCsvWorker.js", import.meta.url), { type: "module" });
      worker.current = parser;
    } catch {
      fail("The CSV review could not start. Refresh the page and try again.");
      return;
    }
    parser.onmessage = ({ data }) => {
      if (worker.current !== parser) return;
      if (data.error) fail(data.error);
      else {
        setReading(false);
        setPreview(data.preview);
        setIssues(false);
      }
    };
    parser.onerror = () => fail("The CSV review worker stopped. Refresh the page and review the file again.");
    parser.onmessageerror = () => fail("The CSV review result could not be received. Review the file again.");

    const useDatabase = usesContactDatabase(organizationId);
    let phones = [];
    try {
      if (!useDatabase) phones = (await readContactData(organizationId)).contacts.map(({ phone }) => phone);
    } catch {
      fail("Saved contacts could not be read to check duplicates. Open Contacts and verify that the workspace loads, then try again.");
      return;
    }
    if (worker.current !== parser) return;
    try {
      parser.postMessage({ file, phones, useDatabase, organizationId });
    } catch {
      fail("The selected file could not be sent for review. Reselect the CSV file and try again.");
    }
  }

  function commit() {
    try {
      if (!accountAvailable) throw Error("Choose an active WhatsApp account.");
      if (startImport({ file, preview, worker: worker.current, mode, shared, tags, campaignContext,
        organizationId, confirmed, optInSource, accountId })) {
        worker.current = null;
        onStarted?.();
      } else showImport(true);
      onCancel();
    } catch (failure) {
      setError(failure.message);
    }
  }

  const counts = preview?.counts;
  const display = preview && (issues ? preview.issues : preview.rows);
  return <Modal title="Import CSV" wide onClose={onCancel}
    footer={<div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={button} onClick={stage ? () => { setPreview(null); setError(""); } : onCancel}>{stage ? "Back" : "Cancel"}</button>
        {stage === 0 ? <button type="button" className={primary + " disabled:opacity-50"} disabled={!file || reading || !accountAvailable} onClick={review}>{reading ? "Reading CSV…" : "Review CSV"}</button>
          : <button type="button" className={primary + " disabled:opacity-50"} disabled={!confirmed || !accountAvailable} onClick={commit}>
            {counts.new || (mode !== "skip" && counts.existing) ? "Import contacts" : "Finish review"}
          </button>}
    </div>}>
    <ImportSteps stage={stage} />
    {generated && <p className="mb-3 wrap-anywhere text-sm">Automatic import tag <strong className="status-badge bg-field text-primary">{generated}</strong></p>}
    {error && <p role="alert" className="mb-3 text-sm text-red-300">{error}</p>}
    {stage === 0 && <div className="workspace-layout text-sm">
      <label className="grid gap-1">WhatsApp account
        <select value={accountId} onChange={event => { setAccountId(event.target.value); setConfirmed(false); }} className={input}>
          <option value="" disabled>Select an active WhatsApp account</option>
          {accounts.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <p className="text-muted">Include phone with its country code. Name, opt_in, opt_in_source and pipe-separated tags are optional.</p>
      <div className="grid justify-items-start gap-2 rounded-lg border border-dashed border-slate-600 bg-field p-4"
        onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!reading) choose(event.dataTransfer.files[0]); }}>
        <input hidden ref={picker} type="file" accept=".csv,text/csv" aria-label="CSV file"
          onChange={event => { choose(event.target.files[0]); event.target.value = ""; }} />
        {file && <p className="wrap-anywhere">{file.name} <span className="text-muted">· {new Intl.NumberFormat().format(file.size)} bytes</span></p>}
        <div className="flex flex-wrap gap-2">
          <button className={button + " inline-flex items-center gap-2"} type="button" disabled={reading} onClick={() => picker.current.click()}>
            <Upload size={15} aria-hidden="true" />{file ? "Replace file" : "Browse files"}
          </button>
          {file && <button className={button} type="button" disabled={reading} onClick={() => { setFile(null); setError(""); }}>Remove file</button>}
        </div>
        <p className="text-muted">Or drop a CSV here.</p>
      </div>
      <label className="grid gap-1">Opt-in source (optional)
        <input className={input} value={optInSource} onChange={event => { setOptInSource(event.target.value); setConfirmed(false); }} />
        <span className="text-xs text-muted">Used when the CSV leaves the source blank.</span>
      </label>
      <button type="button" className="w-fit text-primary underline" onClick={() => downloadCsv([
        ["phone", "name", "opt_in", "tags"], ["+12025550120", "Sample contact", "unknown", "Customer|Newsletter"],
      ], "sample-contacts.csv")}>Download sample CSV</button>
      <TagSelector tags={tags} value={shared} onChange={setShared} label="Shared tags (optional)" allowCreate onOpen={onOpenTags} />
    </div>}
    {stage === 1 && <>
      <p className="mb-2 wrap-anywhere text-sm">Detected columns {preview.columns.join(", ")}. Required phone column found.</p>
      {shared.length > 0 && <p className="mb-2 text-sm text-muted">{shared.length} shared tags selected. CSV row tags are applied separately.</p>}
      <dl className="inset-panel mb-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {Object.entries({
          "Total records": preview.total, "Valid new": counts.new, "Duplicates": counts.existing + counts.repeated,
          "Invalid": counts.invalid, "Missing required fields": counts.missing, "Invalid phone numbers": counts.phone, "Missing country codes": counts.country,
        }).map(([label, count]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{count.toLocaleString()}</dd></div>)}
      </dl>
      <label className="grid w-fit gap-1 text-sm">Duplicate handling
        <select value={mode} onChange={event => setMode(event.target.value)} className={input}>
          {Object.entries(modes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {mode === "update" && <p className="mt-2 text-xs text-muted">Updates non-empty names, merges tags and applies opt-outs. Existing contacts keep their consent unless the CSV opts them out.</p>}
      <label className="my-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} className="mt-1 accent-teal-700" />
        <span>I confirm these contacts have provided consent to receive WhatsApp messages. New contacts with a blank consent status will be marked opted in.</span>
      </label>
      <p className="mt-2 text-xs text-muted">Showing up to 15 sample records. Existing contacts are checked again as each batch is saved.</p>
      <label className="my-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={issues} onChange={event => setIssues(event.target.checked)} />Sample duplicates and invalid records</label>
      <div className="table-scroll audience-scrollbar max-h-60" tabIndex={0} role="region" aria-label="CSV preview">
        <table className="data-table min-w-100">
          <thead className="sticky top-0 bg-field"><tr>{["Record", "Name", "Phone", "Status"].map(label => <th key={label} scope="col" className="h-9 px-2">{label}</th>)}</tr></thead>
          <tbody>{display.map(row => <tr key={row.number}>
            {[row.number, row.name || "—", row.phone || "—", row.error || rowStatus[row.kind]].map((value, index) => <td key={index} className="wrap-anywhere">{value}</td>)}
          </tr>)}</tbody>
        </table>
        {!display.length && <p className="empty-message">No duplicate or invalid records.</p>}
      </div>
    </>}
  </Modal>;
}
