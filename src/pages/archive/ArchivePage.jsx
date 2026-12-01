import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Archive, RotateCcw, Users } from "lucide-react";
import { ListingHeading, ListingPage } from "../../components/ui/ListingLayout.jsx";
import PageNavigation from "../../components/ui/PageNavigation.jsx";
import SearchInput from "../../components/ui/SearchInput.jsx";
import { compactButton, compactField, compactPrimary } from "../../components/ui/controlStyles.js";
import { archiveFeedback, archiveMatches, archiveOrder } from "../../services/archiveModel.js";
import { archivedContactPage } from "../../services/archiveRepository.js";
import { campaignsForOrganization } from "../../services/demoCampaigns.js";
import usePersistedCampaigns from "../../services/usePersistedCampaigns.js";
import CampaignStatus from "../campaigns/components/CampaignStatus.jsx";
import { Checkbox, ContactTags } from "../contacts/components/ContactsTable.jsx";
import ArchiveConfirmation from "./ArchiveConfirmation.jsx";

const categories = [["Campaigns", Archive], ["Contacts", Users]];
const initial = { query: "", page: 1, size: 25, oldest: false, selectedOnly: false, selection: new Map() };
const empty = { records: [], matching: 0, total: 0 };
const idTarget = ({ id, archivedAt }) => ({ id, archivedAt });

function ArchiveWorkspace({ settings }) {
  const [category, setCategory] = useState("Campaigns");
  const [views, setViews] = useState({});
  const [response, setResponse] = useState(null);
  const [contactCount, setContactCount] = useState(null);
  const [revision, setRevision] = useState(0);
  const [confirmation, setConfirmation] = useState(null);
  const [notice, setNotice] = useState("");
  const [selecting, setSelecting] = useState(false);
  const campaigns = usePersistedCampaigns();
  const archivedCampaigns = useMemo(() => campaignsForOrganization(campaigns ?? [], settings.organizationId)
    .filter(campaign => campaign.archivedAt), [campaigns, settings.organizationId]);
  const view = views[category] ?? initial;
  const { query, size, page, oldest, selection, selectedOnly } = view;
  const selectedIds = selectedOnly ? selection : null;
  const activeQuery = selectedOnly ? "" : query;
  const isContacts = category === "Contacts";
  const key = useMemo(() => ({ activeQuery, size, page, oldest, revision, selectedIds }), [activeQuery, size, page, oldest, revision, selectedIds]);

  useEffect(() => {
    const controller = new AbortController();
    archivedContactPage(settings.organizationId,
      isContacts ? { query: activeQuery, size, page, oldest, ids: selectedIds && [...selectedIds.keys()], signal: controller.signal } : { size: 0 })
      .then(result => {
        if (controller.signal.aborted) return;
        setContactCount(result.total);
        if (isContacts) setResponse({ key, result });
      }, () => {
        if (controller.signal.aborted) return;
        setContactCount(null);
        if (isContacts) setResponse({ key, error: true });
      });
    return () => controller.abort();
  }, [settings.organizationId, isContacts, key, activeQuery, size, page, oldest, selectedIds]);

  const matchingCampaigns = useMemo(() => archivedCampaigns.filter(item => (!selectedIds || selectedIds.has(item.id)) && archiveMatches(item, activeQuery))
    .sort(oldest ? (a, b) => archiveOrder(b, a) : archiveOrder), [archivedCampaigns, oldest, activeQuery, selectedIds]);
  const campaignPage = Math.min(page, Math.max(1, Math.ceil(matchingCampaigns.length / size)));
  const contactResult = response?.key === key ? response.result : null;
  const error = isContacts ? response?.key === key && response.error : campaigns === null;
  const loading = isContacts && !error && !contactResult;
  const { records, matching, total } = isContacts ? contactResult ?? empty : {
    records: matchingCampaigns.slice((campaignPage - 1) * size, campaignPage * size),
    matching: matchingCampaigns.length, total: archivedCampaigns.length,
  };
  const pages = Math.max(1, Math.ceil(matching / size));
  const currentPage = Math.min(page, pages);
  const visibleSelection = records.filter(record => selection.has(record.id)).length;
  const allOnPage = records.length > 0 && visibleSelection === records.length;
  function change(patch, target = category) {
    setViews(current => ({ ...current, [target]: { ...(current[target] ?? initial), ...patch } }));
  }
  function select(records, checked) {
    const next = new Map(selection);
    for (const record of records) {
      if (checked) next.set(record.id, idTarget(record));
      else next.delete(record.id);
    }
    change({ selection: next, ...(!next.size && { selectedOnly: false, page: 1 }) });
  }
  async function selectAll() {
    setSelecting(true);
    try {
      const targets = isContacts ? (await archivedContactPage(settings.organizationId, { query, selection: true })).records : matchingCampaigns;
      select(targets, true);
    } catch {
      setNotice("The matching records could not be selected. Try again.");
    } finally {
      setSelecting(false);
    }
  }
  function confirm(targets) {
    setConfirmation({ category, targets });
  }
  function restored(result) {
    const next = new Map(selection);
    for (const id of result.successful) next.delete(id);
    change({ selection: next, page: 1, selectedOnly: selectedOnly && next.size > 0 }, confirmation.category);
    setConfirmation(null);
    setNotice(archiveFeedback(result, true));
    setRevision(value => value + 1);
  }

  return <ListingPage scrollable={false} className="campaigns-workspace">
    <ListingHeading title="Archive" />
    <p className="shrink-0 text-xs text-muted sm:text-sm">Archived items are hidden from active lists. Their history is preserved.</p>
    <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] gap-2 md:grid-cols-[10rem_minmax(0,1fr)] md:grid-rows-1">
      <nav aria-label="Archive categories" className="panel-surface flex flex-wrap gap-1 self-start p-1 md:flex-col">
        {categories.map(([label, Icon]) => {
          const count = label === "Contacts" ? contactCount : campaigns === null ? null : archivedCampaigns.length;
          return <button key={label} type="button" aria-pressed={category === label} disabled={selecting}
            className={`view-tab flex min-w-0 items-center gap-1.5 text-left ${category === label ? "bg-field text-primary" : ""}`}
            onClick={() => { setCategory(label); setNotice(""); }}>
            <Icon size={15} aria-hidden="true" />{label}
            <span className="ml-auto tabular-nums text-muted">{count?.toLocaleString() ?? "—"}</span>
          </button>;
        })}
      </nav>
      <div className="flex min-h-0 min-w-0 flex-col gap-2">
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <SearchInput label={`Search archived ${category.toLowerCase()}`} placeholder={isContacts ? "Search by name or phone" : "Search campaign name"}
            className="w-full sm:w-76" value={query} onChange={value => change({ query: value, page: 1, selectedOnly: false })} />
          <select aria-label="Archive order" className={compactField} value={oldest ? "oldest" : "recent"}
            onChange={event => change({ oldest: event.target.value === "oldest", page: 1 })}>
            <option value="recent">Recently archived</option><option value="oldest">Oldest archived</option>
          </select>
          <button type="button" className={compactButton} disabled={selectedOnly || loading || selecting || !matching} onClick={selectAll}>Select all {matching ? matching.toLocaleString() : ""}</button>
          <button type="button" className={compactPrimary} disabled={selecting || loading || error || !selection.size}
            onClick={() => confirm([...selection.values()])}><RotateCcw size={14} aria-hidden="true" />Restore selected ({selection.size.toLocaleString()})</button>
          {selection.size > 0 && <>
            <button className="text-xs text-primary underline" type="button" aria-pressed={selectedOnly}
              onClick={() => change({ selectedOnly: !selectedOnly, page: 1 })}>{selectedOnly ? "Show matching" : "Show selected"}</button>
            <button className="text-xs text-primary underline" type="button" disabled={selecting}
              onClick={() => change({ selection: new Map(), selectedOnly: false, page: 1 })}>Clear selection</button>
          </>}
        </div>
        {selection.size > visibleSelection && <p className="shrink-0 text-xs text-muted">{(selection.size - visibleSelection).toLocaleString()} selected outside this page</p>}
        {notice && <p role="status" className="shrink-0 text-xs text-content">{notice}</p>}
        <div className="panel-surface flex min-h-0 flex-1 flex-col overflow-clip">
          <div role="region" aria-label={`Archived ${category.toLowerCase()}`} aria-busy={loading} tabIndex={0}
            className="audience-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain">
            <table className={`data-table table-fixed ${isContacts ? "min-w-175" : "min-w-144"}`}>
              <thead className="sticky top-0 z-10">
                <tr><th scope="col" className="w-9"><Checkbox label="Select all records on this page" checked={allOnPage}
                  mixed={visibleSelection > 0 && !allOnPage} disabled={!records.length || selecting} onChange={() => select(records, !allOnPage)} /></th>
                  <th scope="col">Name</th><th scope="col" className="w-36">{isContacts ? "Phone" : "Status"}</th>
                  {isContacts && <th scope="col" className="w-36">Tags</th>}
                  <th scope="col" className="w-42">Archived</th><th scope="col" className="w-24">Actions</th></tr>
              </thead>
              <tbody>{records.map(record => {
                const name = record.name || (isContacts ? "Unnamed contact" : "Untitled campaign");
                return <tr key={record.id} aria-selected={selection.has(record.id)} className={selection.has(record.id) ? "bg-field" : undefined}>
                  <td><Checkbox label={`Select ${name}`} disabled={selecting} checked={selection.has(record.id)} onChange={event => select([record], event.target.checked)} /></td>
                  <th scope="row" title={name} className="truncate font-semibold">{isContacts ? name :
                    <Link className="text-primary hover:underline" to={`/campaigns/${encodeURIComponent(record.id)}`}>{name}</Link>}</th>
                  <td>{isContacts ? <span title={record.phone} className="block truncate tabular-nums">{record.phone}</span> : <CampaignStatus status={record.status} />}</td>
                  {isContacts && <td><ContactTags tags={record.tags ?? []} name={name} /></td>}
                  <td className="tabular-nums">{new Date(record.archivedAt).toLocaleString()}</td>
                  <td><button className={compactButton} type="button" disabled={selecting} onClick={() => confirm([idTarget(record)])}>Restore</button></td>
                </tr>;
              })}</tbody>
            </table>
            {!records.length && <p className="empty-message" role={error ? "alert" : "status"}>
              {error ? <>Archive data could not be loaded. <button type="button" className="text-primary underline"
                onClick={() => { if (isContacts) setRevision(value => value + 1); else window.dispatchEvent(new Event("vritti-campaign-catalog")); }}>Retry</button></>
                : loading ? "Loading archived contacts…" : !total ? `No archived ${category.toLowerCase()}.` : !matching ? "No archived records match your search."
                  : <button type="button" className="text-primary underline" onClick={() => change({ page: currentPage })}>Show the last available page</button>}
            </p>}
          </div>
          <footer className="pagination-bar" aria-label="Archive pagination">
            <span>{matching.toLocaleString()} matching</span>
            <div className="flex items-center gap-1"><select aria-label="Records per page" className={compactField} value={size}
              onChange={event => change({ size: Number(event.target.value), page: 1 })}>
              {[25, 50, 100].map(value => <option key={value} value={value}>{value} / page</option>)}</select>
              <PageNavigation page={currentPage} pages={pages} onPage={value => change({ page: value })} /></div>
          </footer>
        </div>
      </div>
    </div>
    {confirmation && <ArchiveConfirmation {...confirmation} settings={settings} restore onClose={() => setConfirmation(null)} onDone={restored} />}
  </ListingPage>;
}

export default function ArchivePage() {
  const { settings } = useOutletContext();
  return <ArchiveWorkspace key={settings.organizationId} settings={settings} />;
}
