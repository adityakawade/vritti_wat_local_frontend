import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Modal } from "../../../components/ui/Modal.jsx";
import { button, primary } from "../../../components/ui/controlStyles.js";
import { downloadCsv } from "../contactCsv.js";
import { cancelImport, dismissImport, getImportJob, importBatchSize, importErrors, isImportRunning, retryImport, showImport, subscribeImportJob } from "../contactImportJob.js";
import ImportSteps from "./ImportSteps.jsx";

export default function ImportStatus({ organizationId }) {
  const job = useSyncExternalStore(subscribeImportJob, getImportJob, () => null);
  if (!job || job.organizationId !== organizationId) return null;
  const running = isImportRunning(job);
  const percent = Math.floor(job.processed / job.total * 100);
  const close = () => running || job.status === "Failed" ? showImport(false) : dismissImport();
  return <>
    <button type="button" className={button + " fixed right-3 bottom-3 z-20 bg-panel shadow-lg"} onClick={() => showImport(true)}>
      {running ? `Contact import · ${percent}%` : `Contact import · ${job.status}`}
    </button>
    {job.visible && <Modal title={running ? "Importing contacts" : "Import result"} onClose={close}
      footer={<div className="flex flex-wrap justify-end gap-2">
        {running ? <>
          <button type="button" className={button} disabled={job.status !== "Processing"} onClick={cancelImport}>Cancel import</button>
          <button type="button" className={primary} onClick={close}>Continue working</button>
        </> : <>
          {job.status === "Failed" && <button type="button" className={button} onClick={retryImport}>Retry current batch</button>}
          <button type="button" className={primary} onClick={dismissImport}>Done</button>
        </>}
      </div>}>
      <ImportSteps stage={running ? 2 : 3} />
      <div className="workspace-layout text-sm">
        <p className="wrap-anywhere font-semibold">{job.filename}</p>
        <p className="wrap-anywhere">Import tag <strong>{job.tag}</strong>{!job.linked && " (pending links)"}</p>
        <p role="status">{job.status} · {percent}% · {job.batches} / {Math.ceil(job.total / importBatchSize)} batches</p>
        <progress className="w-full accent-teal-700" aria-label="Import progress" value={job.processed} max={job.total} />
        <dl className="inset-panel grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          {Object.entries({ Total: job.total, Processed: job.processed, Remaining: job.total - job.processed,
            Imported: job.inserted, "Existing updated": job.updated, "Existing skipped": job.skipped - job.repeated,
            "Repeated in CSV": job.repeated, Invalid: job.invalid, "Failed within remaining": job.failed,
            Linked: job.linked, ...(job.duration == null ? {} : { Duration: (job.duration / 1000).toFixed(1) + " s" }) })
            .map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd>{value.toLocaleString()}</dd></div>)}
        </dl>
        {job.error && <p role="alert" className="text-red-300">{job.error} Completed batches are saved.</p>}
        {job.status === "Cancelled" && <p>Completed batches are saved.</p>}
        {!running && job.linked > 0 && <Link to={`/contacts?tag=${encodeURIComponent(job.tag)}`} className="w-fit text-primary underline" onClick={close}>View imported contacts</Link>}
        {!running && importErrors().length > 0 && <button type="button" className="w-fit text-primary underline"
          onClick={() => downloadCsv([["record", "phone", "error"], ...importErrors()], "contact-import-errors.csv")}>Download error report</button>}
      </div>
    </Modal>}
  </>;
}
