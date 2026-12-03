import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import DateRangePicker from "../../../components/ui/DateRangePicker.jsx";
import { ListingPagination } from "../../../components/ui/ListingLayout.jsx";
import { compactButton } from "../../../components/ui/controlStyles.js";
import { campaignCatalogEvent, campaignStorageKey } from "../../../services/demoCampaigns.js";
import { inboxEvent } from "../../../services/inboxModel.js";
import { contactPage } from "../../contacts/contactQuery.js";
import { downloadUsageCsv, loadUsage } from "../usageRepository.js";
import { filterUsage, formatUsageCost, formatUsageDay, usageCsv, usageMessagesCsv, validateUsageRange } from "../usageSummary.js";

export default function UsageSummary({ settings }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [exportError, setExportError] = useState("");
  const [revision, setRevision] = useState(0);
  const [{ from, to }, setRange] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);

  useEffect(() => {
    let timer;
    let controller;
    function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      loadUsage(settings, request.signal).then(value => {
        if (request.signal.aborted) return;
        setReport(value);
        setError("");
      }, () => {
        if (request.signal.aborted) return;
        setReport(null);
        setError("Usage history could not be loaded.");
      });
    }
    function changed(event) {
      if (event.type === "storage" && event.key && event.key !== campaignStorageKey) return;
      if (event.type === inboxEvent && event.detail?.organizationId !== settings.organizationId) return;
      clearTimeout(timer);
      timer = setTimeout(refresh, 150);
    }
    refresh();
    window.addEventListener(campaignCatalogEvent, changed);
    window.addEventListener(inboxEvent, changed);
    window.addEventListener("storage", changed);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      window.removeEventListener(campaignCatalogEvent, changed);
      window.removeEventListener(inboxEvent, changed);
      window.removeEventListener("storage", changed);
    };
  }, [revision, settings]);

  const rangeError = validateUsageRange(from, to);
  const rows = useMemo(() => report && !rangeError ? filterUsage(report.records, from, to) : [], [report, rangeError, from, to]);
  const messageRows = useMemo(() => report && !rangeError ? filterUsage(report.messages, from, to) : [], [report, rangeError, from, to]);
  const result = contactPage(rows, page, size);
  const loading = !report && !error;

  function changeDate(value) {
    setRange(value);
    setPage(1);
    setExportError("");
  }
  function exportCsv(messages) {
    try {
      downloadUsageCsv(messages ? "demo-messages.csv" : "demo-usage.csv",
        messages ? usageMessagesCsv(messageRows) : usageCsv(rows));
      setExportError("");
    } catch {
      setExportError("The CSV could not be downloaded.");
    }
  }

  return <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
    <h2 className="section-heading">Usage Summary</h2>
    <div className="listing-toolbar">
      <DateRangePicker label="Usage date range" triggerLabel="Date range" value={{ from, to }}
        allowOpenEnded onChange={changeDate} />
      <div className="ml-auto flex flex-wrap gap-1.5">
        <button type="button" className={compactButton} disabled={!rows.length} onClick={() => exportCsv(false)}>
          <Download size={14} aria-hidden="true" />Export usage CSV
        </button>
        <button type="button" className={compactButton} disabled={!messageRows.length} onClick={() => exportCsv(true)}>
          <Download size={14} aria-hidden="true" />Export messages CSV
        </button>
      </div>
    </div>
    <div className="listing-meta">
      <p className="text-muted">Demo data only. Message CSV includes available outbound history; some campaign totals have no matching message detail.</p>
      <span className="ml-auto text-muted">{report && !rangeError && `${rows.length.toLocaleString()} matching`}</span>
    </div>
    {(rangeError || exportError) && <p role="alert" className="shrink-0 text-xs text-red-700 dark:text-red-300">{rangeError || exportError}</p>}
    <div className="listing-panel">
      <div className="listing-results" role="region" aria-label="Usage results" aria-busy={loading} tabIndex={0}>
        <table className="data-table table-fixed">
          <thead className="sticky top-0 z-10">
            <tr><th scope="col">Day</th><th scope="col">Category</th><th scope="col" className="text-right">Messages</th><th scope="col" className="text-right">Cost</th></tr>
          </thead>
          <tbody>
            {result.records.map(row => <tr key={row.id}>
              <th scope="row" className="font-semibold">{formatUsageDay(row.day)}</th>
              <td className="truncate" title={row.category}>{row.category}</td>
              <td className="text-right tabular-nums"><span className="block truncate" title={row.messages.toLocaleString("en-IN")}>{row.messages.toLocaleString("en-IN")}</span></td>
              <td className="text-right tabular-nums"><span className="block truncate" title={formatUsageCost(row.costPaise)}>{formatUsageCost(row.costPaise)}</span></td>
            </tr>)}
            {!result.records.length && <tr><td colSpan={4}><div className="empty-message" role={error ? "alert" : "status"}>
              {error ? <>{error} <button type="button" className="text-primary underline" onClick={() => {
                setError(""); setRevision(value => value + 1);
              }}>Retry</button></> : loading ? "Loading usage history..." : rangeError ? "Correct the date range to view usage." : "No usage matches this date range."}
            </div></td></tr>}
          </tbody>
        </table>
      </div>
      <ListingPagination label="Usage" page={result.page} pages={result.pages} from={report ? result.from : undefined}
        to={result.to} size={size} sizes={[10, 25, 50]} onPage={setPage} onSize={value => { setSize(value); setPage(1); }} />
    </div>
  </section>;
}
