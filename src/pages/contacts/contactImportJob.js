import { applyImport, importTagName } from "./contactCsv.js";
import { contactOrganization } from "./contactData.js";
import { importContactBatch, prepareContactDatabase, usesContactDatabase } from "./contactStore.js";

export const importBatchSize = 1000;
const listeners = new Set();
const campaignResults = new Map();
let current = null;
let source = null;
let cancelRequested = false;

export const getImportJob = () => current;
export const getCampaignImportResult = context => campaignResults.get(context)?.[0] ?? null;
export function subscribeImportJob(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next) {
  current = next;
  for (const listener of listeners) listener();
}

function queueCampaignResult(job) {
  const context = job.campaignContext;
  if (context) campaignResults.set(context, [...(campaignResults.get(context) ?? []), job]);
}

function workerBatch(worker, offset) {
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => data.error ? reject(Error(data.error)) : resolve(data.batch);
    worker.onerror = () => {
      source.workerFailed = true;
      reject(Error("The CSV worker stopped."));
    };
    worker.postMessage({ offset, size: importBatchSize });
  });
}

async function restoreWorker() {
  source.worker.terminate();
  const worker = new Worker(new URL("./contactCsvWorker.js", import.meta.url), { type: "module" });
  source.worker = worker;
  await new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => data.error ? reject(Error(data.error)) : resolve();
    worker.onerror = () => reject(Error("The CSV worker could not restart."));
    const { organizationId } = current;
    worker.postMessage({ file: source.file, phones: [], organizationId, useDatabase: usesContactDatabase(organizationId) });
  });
  source.workerFailed = false;
}

async function processImport() {
  try {
    await prepareContactDatabase(current.organizationId);
    if (source.workerFailed) await restoreWorker();
  } catch (error) {
    publish({ ...current, status: "Failed", error: error.message });
    return;
  }
  while (current.processed < current.total && !cancelRequested) {
    let attempted = 0;
    try {
      const rows = await workerBatch(source.worker, current.processed);
      if (cancelRequested) break;
      if (!rows?.length) throw Error("The next CSV batch could not be read.");
      attempted = rows.length;
      let tag = current.tag;
      const batch = await importContactBatch(rows, latest => {
        if (!current.linked && latest.tags.some(name => name.trim().toLowerCase() === tag)) {
          tag = importTagName(current.filename, [...latest.tags, ...source.shared], new Date(current.startedAt));
        }
        return applyImport(latest, { rows }, source.mode, [...source.shared, tag], source.consent);
      }, current.organizationId);
      source.errors.push(...batch.errors);
      publish({
        ...current, tag, processed: current.processed + rows.length, batches: current.batches + 1,
        inserted: current.inserted + batch.inserted, updated: current.updated + batch.updated,
        skipped: current.skipped + batch.skipped, repeated: current.repeated + batch.repeated, invalid: current.invalid + batch.invalid,
        linked: current.linked + batch.inserted + batch.updated,
      });
    } catch (error) {
      if (cancelRequested && !attempted) break;
      publish({ ...current, status: "Failed", failed: attempted, error: error.message });
      return;
    }
  }
  source.worker.terminate();
  const result = {
    ...current, status: cancelRequested ? "Cancelled" : source.errors.length ? "Completed with issues" : "Completed",
    duration: Date.now() - current.startedAt
  };
  queueCampaignResult(result);
  publish(result);
}

export function startImport({ file, preview, worker, mode, shared, tags, campaignContext, organizationId, confirmed, optInSource, accountId }) {
  if (confirmed !== true) throw Error("Confirm messaging consent before importing.");
  if (organizationId !== contactOrganization()) throw Error("The organization changed. Reopen the contact import.");
  if (current) return false;
  const startedAt = Date.now();
  const tag = importTagName(file.name, [...tags, ...shared], new Date(startedAt));
  source = { file, worker, mode, shared, consent: { confirmed, optInSource, accountId }, errors: [], workerFailed: false };
  cancelRequested = false;
  publish({
    id: crypto.randomUUID(), filename: file.name, tag, startedAt, status: "Processing", visible: true, campaignContext, organizationId,
    processed: 0, batches: 0, total: preview.total, inserted: 0, updated: 0, skipped: 0, repeated: 0, invalid: 0, linked: 0, failed: 0
  });
  void processImport();
  return true;
}

export function cancelImport() {
  if (current?.status === "Processing") {
    cancelRequested = true;
    publish({ ...current, status: "Cancellation requested" });
  }
}

export function retryImport() {
  if (current?.status !== "Failed") return;
  publish({ ...current, status: "Processing", error: undefined, failed: 0 });
  void processImport();
}

export const importErrors = () => source?.errors ?? [];
export function showImport(visible) {
  if (current) publish({ ...current, visible });
}
export function dismissImport() {
  if (!current || isImportRunning(current)) return;
  if (current.status === "Failed") queueCampaignResult(current);
  source.worker.terminate();
  source = null;
  publish(null);
}

export function acknowledgeCampaignImport(context, id) {
  const results = campaignResults.get(context);
  if (results?.[0]?.id !== id) return;
  if (results.length > 1) campaignResults.set(context, results.slice(1));
  else campaignResults.delete(context);
  for (const listener of listeners) listener();
}

export const isImportRunning = job => job?.status === "Processing" || job?.status === "Cancellation requested";
