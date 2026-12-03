import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { ListingHeading, ListingMeta, ListingPage, ListingPagination } from "../../components/ui/ListingLayout.jsx";
import Popover from "../../components/ui/Popover.jsx";
import SearchInput from "../../components/ui/SearchInput.jsx";
import { compactButton, compactPrimary, menuCommand } from "../../components/ui/controlStyles.js";
import { archiveFeedback, archiveMatches, archiveOrder } from "../../services/archiveModel.js";
import { archivedContactPage } from "../../services/archiveRepository.js";
import { campaignsForOrganization } from "../../services/demoCampaigns.js";
import { archivedTemplatesForOrganization, loadTemplates, templateCatalogEvent, toDetail } from "../../services/demoTemplates.js";
import { Badge } from "../templates/templateUi.jsx";
import usePersistedCampaigns from "../../services/usePersistedCampaigns.js";
import CampaignStatus from "../campaigns/components/CampaignStatus.jsx";
import { Checkbox, ContactTags } from "../contacts/components/ContactsTable.jsx";
import ArchiveConfirmation from "./ArchiveConfirmation.jsx";

const categories = ["Campaigns", "Contacts", "Templates"];
const archiveSorts = [[false, "Recently archived"], [true, "Oldest archived"]];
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
    .filter(campaign => campaign.archivedAt && !campaign.deletedAt), [campaigns, settings.organizationId]);
  const [templates, setTemplates] = useState(loadTemplates);
  const archivedTemplates = useMemo(() => archivedTemplatesForOrganization(templates, settings.organizationId), [templates, settings.organizationId]);
  useEffect(() => {
    const refresh = () => setTemplates(loadTemplates());
    window.addEventListener(templateCatalogEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener(templateCatalogEvent, refresh); window.removeEventListener("storage", refresh); };
  }, []);
  const view = views[category] ?? initial;
  const { query, size, page, oldest, selection, selectedOnly } = view;
  const selectedIds = selectedOnly ? selection : null;
  const activeQuery = selectedOnly ? "" : query;
  const isContacts = category === "Contacts";
  const isTemplates = category === "Templates";
  const catalog = isTemplates ? archivedTemplates : archivedCampaigns;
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

  const matchingCatalog = useMemo(() => catalog.filter(item => (!selectedIds || selectedIds.has(item.id)) && archiveMatches(item, activeQuery))
    .sort(oldest ? (a, b) => archiveOrder(b, a) : archiveOrder), [catalog, oldest, activeQuery, selectedIds]);
  const campaignPage = Math.min(page, Math.max(1, Math.ceil(matchingCatalog.length / size)));
  const contactResult = response?.key === key ? response.result : null;
  const error = isContacts ? response?.key === key && response.error : !isTemplates && campaigns === null;
  const loading = isContacts && !error && !contactResult;
  const { records, matching, total } = isContacts ? contactResult ?? empty : {
    records: matchingCatalog.slice((campaignPage - 1) * size, campaignPage * size),
    matching: matchingCatalog.length, total: catalog.length,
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
      const targets = isContacts ? (await archivedContactPage(settings.organizationId, { query, selection: true })).records : matchingCatalog;
      select(targets, true);
    } catch {
      setNotice("The matching records could not be selected. Try again.");
    } finally {
      setSelecting(false);
    }
  }
  function confirm(targets, deleting = false) {
    setConfirmation({ category, targets, deleting });
  }
  function restored(result) {
    const next = new Map(selection);
    for (const id of result.successful) next.delete(id);
    change({ selection: next, page: 1, selectedOnly: selectedOnly && next.size > 0 }, confirmation.category);
    setConfirmation(null);
    setNotice(archiveFeedback(result, true, confirmation.deleting));
    setRevision(value => value + 1);
  }

  return <ListingPage scrollable={false} className="list-workspace">
    <ListingHeading title="Archive" />
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      <SearchInput label={`Search archived ${category.toLowerCase()}`} placeholder={isContacts ? "Search by name or phone" : isTemplates ? "Search template name" : "Search campaign name"}
        className="w-full shrink-0 sm:w-76" value={query} onChange={value => change({ query: value, page: 1, selectedOnly: false })} />
      <Popover title="Archive order" label={oldest ? "Oldest archived" : "Recently archived"}>
        {close => <div role="group" aria-label="Archive sort order">
          {archiveSorts.map(([value, label]) => <button key={label} type="button" aria-pressed={oldest === value}
            className={menuCommand + (oldest === value ? " bg-field font-semibold text-primary" : "")}
            onClick={() => { change({ oldest: value, page: 1 }); close(); }}>{label}</button>)}
        </div>}
      </Popover>
      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <button type="button" className={compactButton} disabled={selectedOnly || loading || selecting || !matching} onClick={selectAll}>Select all {matching ? matching.toLocaleString() : ""}</button>
        <button type="button" className={compactPrimary} disabled={selecting || loading || error || !selection.size}
          onClick={() => confirm([...selection.values()])}><RotateCcw size={14} aria-hidden="true" />Restore selected ({selection.size.toLocaleString()})</button>
        {!isContacts && <button type="button" className={compactButton + " text-red-700 dark:text-red-300"}
          disabled={selecting || loading || error || !selection.size}
          onClick={() => confirm([...selection.values()], true)}>Delete selected ({selection.size.toLocaleString()})</button>}
      </div>
    </div>
    <ListingMeta count={loading || error ? null : matching.toLocaleString() + " matching"}>
      <div role="group" aria-label="Archive categories" className="flex shrink-0 flex-wrap gap-0.5">
        {categories.map(label => {
          const count = label === "Contacts" ? contactCount : label === "Templates" ? archivedTemplates.length : campaigns === null ? null : archivedCampaigns.length;
          return <button key={label} type="button" aria-pressed={category === label} disabled={selecting}
            className="view-tab"
            onClick={() => { setCategory(label); setNotice(""); }}>
            {label}
            <span className="tabular-nums">{count?.toLocaleString() ?? "—"}</span>
          </button>;
        })}
      </div>
      <p className="text-xs text-muted">Archived items are hidden from active lists. Their history is preserved.</p>
    </ListingMeta>
    {selection.size > 0 && <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
      <button className="text-xs text-primary underline" type="button" aria-pressed={selectedOnly}
        onClick={() => change({ selectedOnly: !selectedOnly, page: 1 })}>{selectedOnly ? "Show matching" : "Show selected"}</button>
      <button className="text-xs text-primary underline" type="button" disabled={selecting}
        onClick={() => change({ selection: new Map(), selectedOnly: false, page: 1 })}>Clear selection</button>
      {selection.size > visibleSelection && <span className="text-xs text-muted">{(selection.size - visibleSelection).toLocaleString()} selected outside this page</span>}
    </div>}
    {notice && <p role="status" className="shrink-0 text-xs text-content">{notice}</p>}
    <div className="listing-panel">
      <div role="region" aria-label={`Archived ${category.toLowerCase()}`} aria-busy={loading} tabIndex={0}
        className="listing-results">
        <table className={`data-table table-fixed ${isContacts || isTemplates ? "min-w-175" : "min-w-144"}`}>
          <thead className="sticky top-0 z-10 bg-field">
            <tr><th scope="col" className="w-9"><Checkbox label="Select all records on this page" checked={allOnPage}
              mixed={visibleSelection > 0 && !allOnPage} disabled={!records.length || selecting} onChange={() => select(records, !allOnPage)} /></th>
              <th scope="col">Name</th>{isTemplates && <th scope="col" className="w-30">Category</th>}<th scope="col" className="w-36">{isContacts ? "Phone" : "Status"}</th>
              {isContacts && <th scope="col" className="w-36">Tags</th>}
              <th scope="col" className="w-42">Archived</th><th scope="col" className={isContacts ? "w-24" : "w-40"}>Actions</th></tr>
          </thead>
          <tbody>{records.map(record => {
            const name = record.name || (isContacts ? "Unnamed contact" : isTemplates ? "Unnamed template" : "Untitled campaign");
            return <tr key={record.id} aria-selected={selection.has(record.id)} className={selection.has(record.id) ? "bg-field" : undefined}>
              <td><Checkbox label={`Select ${name}`} disabled={selecting} checked={selection.has(record.id)} onChange={event => select([record], event.target.checked)} /></td>
              <th scope="row" title={name} className="truncate font-semibold">{isContacts ? name :
                <Link className="text-primary hover:underline" to={isTemplates ? `/templates?preview=${encodeURIComponent(record.id)}` : `/campaigns/${encodeURIComponent(record.id)}`}>{name}</Link>}</th>
              {isTemplates && <td className="truncate" title={record.category}>{record.category}</td>}
              <td>{isContacts ? <span title={record.phone} className="block truncate tabular-nums">{record.phone}</span> : isTemplates ? <Badge status={toDetail(record).status} /> : <CampaignStatus status={record.status} />}</td>
              {isContacts && <td><ContactTags tags={record.tags ?? []} name={name} /></td>}
              <td className="tabular-nums">{new Date(record.archivedAt).toLocaleString()}</td>
              <td><div className="flex items-center gap-1">
                <button className={compactButton} type="button" disabled={selecting} onClick={() => confirm([idTarget(record)])}>Restore</button>
                {!isContacts && <button className={compactButton + " text-red-700 dark:text-red-300"} type="button" disabled={selecting}
                  onClick={() => confirm([idTarget(record)], true)}>Delete</button>}
              </div></td>
            </tr>;
          })}
          {!records.length && <tr><td colSpan={isContacts || isTemplates ? 6 : 5}><div className="empty-message" role={error ? "alert" : "status"}>
          {error ? <>Archive data could not be loaded. <button type="button" className="text-primary underline"
            onClick={() => { if (isContacts) setRevision(value => value + 1); else window.dispatchEvent(new Event("vritti-campaign-catalog")); }}>Retry</button></>
            : loading ? "Loading archived contacts…" : !total ? `No archived ${category.toLowerCase()}.` : !matching ? "No archived records match your search."
              : <button type="button" className="text-primary underline" onClick={() => change({ page: currentPage })}>Show the last available page</button>}
          </div></td></tr>}
          </tbody>
        </table>
      </div>
      <ListingPagination label="Archive" page={currentPage} pages={pages}
        from={records.length ? (currentPage - 1) * size + 1 : 0} to={records.length ? (currentPage - 1) * size + records.length : 0}
        size={size} sizes={[25, 50, 100]} onPage={value => change({ page: value })} onSize={value => change({ size: value, page: 1 })} />
    </div>
    {confirmation && <ArchiveConfirmation {...confirmation} settings={settings} restore onClose={() => setConfirmation(null)} onDone={restored} />}
  </ListingPage>;
}

export default function ArchivePage() {
  const { settings } = useOutletContext();
  return <ArchiveWorkspace key={settings.organizationId} settings={settings} />;
}
