import { compactField, compactPrimary } from "../../../components/ui/controlStyles.js";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import useDebouncedSearch from "../../../components/ui/useDebouncedSearch.js";
import { useState } from "react";
import { formatReportDate, outcomes } from "../campaignReport.js";
import { phoneMatches, phoneQuery, searchText } from "../../../services/searchValues.js";

const pageSize = 12;
const columns = ["Contact", "Number", "Outcome", "Reason", "Tries", "Updated"];


const DeliveryReport = ({ recipients, retryCount, onRetry }) => {
  const [search, setSearch] = useState("");
  const [outcome, setOutcome] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebouncedSearch(searchText(search));
  const digits = phoneQuery(query);
  const matches = recipients.filter(({ name, number, status }) =>
    (!outcome || status === outcome) &&
    (searchText(name).includes(query) || searchText(number).includes(query) || phoneMatches(number, digits)),
  );
  const lastPage = Math.max(1, Math.ceil(matches.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const rows = matches.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <section className="section-panel workspace-layout">
      <div className="section-toolbar">
        <h3 id="delivery-report" className="section-heading">Delivery report</h3>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <SearchInput label="Search recipients" placeholder="Search name or number" value={search}
            onChange={value => { setSearch(value); setPage(1); }} className="min-w-40 flex-1" />
          <select aria-label="Filter by delivery outcome" value={outcome} onChange={(event) => { setOutcome(event.target.value); setPage(1); }} className={compactField}>
            <option value="">All recipients</option>
            {Object.entries(outcomes).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {retryCount > 0 && <button type="button" onClick={onRetry} className={compactPrimary}>Queue demo retries ({retryCount})</button>}
        </div>
      </div>
      <div className="panel-surface">
        <div className="min-w-0 overflow-x-auto overscroll-x-contain" tabIndex={0} role="region" aria-label="Delivery report results">
          <table aria-labelledby="delivery-report" className="data-table min-w-196">
            <thead>
              <tr>{columns.map((column) => <th key={column} scope="col" className="font-medium">{column}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(({ id, name, number, status, tries, updated }) => (
                <tr key={id}>
                  <th scope="row" className="font-medium whitespace-nowrap">{name}</th>
                  <td className="whitespace-nowrap">{number}</td>
                  <td><span className="status-badge bg-slate-800">{outcomes[status].label}</span></td>
                  <td className="text-muted">{outcomes[status].reason}</td>
                  <td className="tabular-nums">{tries}</td>
                  <td className="whitespace-nowrap text-muted">{formatReportDate(updated)}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={columns.length} className="empty-message">{recipients.length ? "No recipients match your filters." : "No recipient outcomes yet."}</td></tr>}
            </tbody>
          </table>
        </div>
        {lastPage > 1 && (
          <div className="pagination-bar">
            <p className="text-muted">{matches.length} recipients</p>
            <PageNavigation page={currentPage} pages={lastPage} onPage={setPage} />
          </div>
        )}
      </div>
    </section>
  );
};

export default DeliveryReport;
