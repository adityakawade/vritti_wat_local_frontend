import { button, compactButton, compactPrimary } from "../../components/ui/controlStyles.js";
import FilterSelect from "../../components/ui/FilterSelect.jsx";
import DateRangePicker from "../../components/ui/DateRangePicker.jsx";
import { filterDateKey } from "../../components/ui/dateRange.js";
import SearchInput from "../../components/ui/SearchInput.jsx";
import { RelationshipLinks, TruncatedLink } from "../../components/ui/RelationshipLinks.jsx";
import { ListingHeading, ListingMeta, ListingPage, ListingPagination } from "../../components/ui/ListingLayout.jsx";
import RowActionMenu from "../../components/ui/RowActionMenu.jsx";
import useDebouncedSearch from "../../components/ui/useDebouncedSearch.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Tag } from "lucide-react";
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import CampaignStatus from "./components/CampaignStatus.jsx";
import { campaignStatuses } from "./campaignDisplay.js";
import { campaignListingRows, filterCampaignRows, orderCampaignRows, templateFilterCatalog } from "./campaignFilters.js";
import TemplateFilter from "./components/TemplateFilter.jsx";
import AudienceTagFilter from "./components/AudienceTagFilter.jsx";
import { Checkbox } from "../contacts/components/ContactsTable.jsx";
import { campaignSelectionCounts, toggleCampaignSelection } from "./campaignSelection.js";
import { contactPage } from "../contacts/contactQuery.js";
import useRelationshipTagMetadata from "../contacts/useRelationshipTagMetadata.js";
import { buildTagCampaignRelationships } from "../../services/tagCampaignRelationships.js";
import usePersistedCampaigns from "../../services/usePersistedCampaigns.js";
import { loadTemplates, templateCatalogEvent } from "../../services/demoTemplates.js";
import { Modal } from "../../components/ui/Modal.jsx";
import { searchText } from "../../services/searchValues.js";
import ArchiveConfirmation from "../archive/ArchiveConfirmation.jsx";
import { activeRecord, archiveFeedback, canArchiveCampaign } from "../../services/archiveModel.js";

const columns = ["Campaign", "State", "Template / Sender", "Scheduled", "Performance", "Actions"];
const statusOptions = [{ value: "", label: "Any status" },
  ...Object.entries(campaignStatuses).map(([value, label]) => ({ value, label }))];
const pageSizes = [25, 50, 100];
const contactCount = tag => tag.count == null ? "" : `${tag.count.toLocaleString()} contacts`;

function CampaignWorkspace({ campaigns, duplicateCampaign, deleteDraft, settings }) {
  const [archiveRequest, setArchiveRequest] = useState(null);
  const [archiveNotice, setArchiveNotice] = useState("");
  const [selection, setSelection] = useState(() => new Set());
  const [showSelected, setShowSelected] = useState(false);
  const [failureSummary, setFailureSummary] = useState([]);
  const failureReasons = useRef(new Map());
  const activeCampaigns = useMemo(() => campaigns.filter(activeRecord), [campaigns]);
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const requestedTags = useMemo(() => params.getAll("audienceTag").filter(Boolean), [params]);
  const tagMetadata = useRelationshipTagMetadata(settings.organizationId);
  const persisted = usePersistedCampaigns();
  const relationships = useMemo(() => buildTagCampaignRelationships(persisted, tagMetadata, settings.organizationId),
    [persisted, tagMetadata, settings.organizationId]);
  const tagIds = useMemo(() => new Set(requestedTags.filter(id => !tagMetadata || relationships.tagOptions.has(id))),
    [requestedTags, tagMetadata, relationships.tagOptions]);
  const templateIds = useMemo(() => new Set(params.getAll("template").filter(Boolean)), [params]);
  const [search, setSearch] = useState("");
  const statusParam = params.get("status");
  const status = statusParam && Object.hasOwn(campaignStatuses, statusParam) ? statusParam : "";
  function setStatus(value) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (value) next.set("status", value);
      else next.delete("status");
      return next;
    }, { state });
  }
  const [dateRange, setDateRange] = useState({});
  const maxYear = useMemo(() => activeCampaigns.reduce((year, campaign) =>
    Math.max(year, Number(filterDateKey(campaign.createdAt).slice(0, 4))), new Date().getFullYear()), [activeCampaigns]);
  const query = useDebouncedSearch(searchText(search));
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const scroll = useRef(null);
  const [templates, setTemplates] = useState(loadTemplates);
  const [deleting, setDeleting] = useState(null);
  const { catalog, options } = useMemo(() => templateFilterCatalog(templates, campaigns, settings), [templates, campaigns, settings]);
  useEffect(() => {
    const refresh = () => setTemplates(loadTemplates());
    window.addEventListener(templateCatalogEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(templateCatalogEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const allRows = useMemo(() => campaignListingRows(activeCampaigns, catalog), [activeCampaigns, catalog]);
  const rows = useMemo(() => {
    const matches = filterCampaignRows(allRows, { query, status, templateIds, dateRange });
    if (!tagIds.size) return orderCampaignRows(matches);
    const ids = new Set([...tagIds].flatMap(tagId => relationships.byTag.get(tagId)?.map(({ id }) => id) ?? []));
    return orderCampaignRows(matches.filter(({ campaign }) => ids.has(String(campaign.id))));
  }, [allRows, query, status, templateIds, dateRange, tagIds, relationships.byTag]);
  const selected = useMemo(() => new Set(activeCampaigns.filter(campaign => selection.has(campaign.id)).map(({ id }) => id)),
    [activeCampaigns, selection]);
  const selectedOnly = showSelected && selected.size > 0;
  const visibleRows = useMemo(() => selectedOnly ? orderCampaignRows(allRows.filter(({ campaign }) => selected.has(campaign.id))) : rows,
    [allRows, rows, selected, selectedOnly]);
  const result = contactPage(visibleRows, page, pageSize);
  const counts = campaignSelectionCounts(selected, visibleRows, result.records);
  const entirePage = result.records.length > 0 && counts.onPage === result.records.length;

  useEffect(() => {
    if (!tagMetadata || requestedTags.length === tagIds.size) return;
    const next = new URLSearchParams(params);
    next.delete("audienceTag");
    for (const id of tagIds) next.append("audienceTag", id);
    setParams(next, { replace: true, state });
  }, [requestedTags, tagIds, tagMetadata, params, setParams, state]);

  function changePage(next) {
    setPage(next);
    if (scroll.current) scroll.current.scrollTop = 0;
  }

  function changeTemplates(ids) {
    const next = new URLSearchParams(params);
    next.delete("template");
    for (const id of ids) next.append("template", id);
    setParams(next, { state });
    setShowSelected(false);
    changePage(1);
  }

  function clearFilters() {
    setSearch("");
    setDateRange({});
    setShowSelected(false);
    const next = new URLSearchParams(params);
    next.delete("template");
    next.delete("audienceTag");
    next.delete("status");
    if (statusParam || templateIds.size || requestedTags.length) setParams(next, { state });
    changePage(1);
  }

  function changeAudienceTags(ids) {
    const next = new URLSearchParams(params);
    next.delete("audienceTag");
    for (const id of ids) next.append("audienceTag", id);
    setParams(next, { state });
    setShowSelected(false);
    changePage(1);
  }

  const duplicate = (campaign) => {
    const copy = duplicateCampaign(campaign);
    navigate(`/campaigns/new?draft=${encodeURIComponent(copy.id)}`);
  };

  function selectRows(targetRows, checked) {
    setSelection(current => toggleCampaignSelection(current, targetRows, checked));
  }

  function requestLifecycle(ids, deleting, bulk = false) {
    const targets = ids.map(id => ({ id, archivedAt: null }));
    failureReasons.current.clear();
    const requested = new Set(ids);
    const eligibleCount = activeCampaigns.filter(campaign => requested.has(campaign.id) && canArchiveCampaign(campaign)).length;
    setArchiveRequest({ organizationId: settings.organizationId, targets, deleting, bulk, eligibleCount });
  }

  function lifecycleDone(result) {
    const successes = new Set(result.successful);
    const byReason = new Map();
    for (const id of result.failed) {
      const reason = failureReasons.current.get(id) ?? "Campaign could not be updated.";
      byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
    }
    setFailureSummary([...byReason]);
    setArchiveNotice(archiveFeedback(result, false, archiveRequest.deleting));
    setArchiveRequest(null);
    const next = new Set([...selected].filter(id => !successes.has(id)));
    setSelection(next);
    if (!next.size) setShowSelected(false);
    if (successes.size) {
      const remaining = visibleRows.reduce((count, { campaign }) => count + Number(!successes.has(campaign.id)), 0);
      changePage(Math.min(page, Math.max(1, Math.ceil(remaining / pageSize))));
    }
  }

  return (
    <ListingPage scrollable={false} className="list-workspace">
      <ListingHeading title="Campaigns" action={<Link to="/campaigns/new" className={compactPrimary}>
        <Plus size={16} aria-hidden="true" />New campaign
      </Link>} />
      <div className="listing-toolbar">
        <SearchInput label="Search campaigns" placeholder="Name, template, or number" value={search}
          className="w-full sm:w-76" onChange={value => { setSearch(value); setShowSelected(false); changePage(1); }} />
        <FilterSelect label="Campaign status" options={statusOptions} value={status}
          onChange={value => { setStatus(value); setShowSelected(false); changePage(1); }} />
        <TemplateFilter options={options} selected={templateIds} onChange={changeTemplates} />
        <AudienceTagFilter tags={relationships.tags} selected={tagIds} onChange={changeAudienceTags}
          empty={tagMetadata ? "No matching tags." : tagMetadata === undefined ? "Loading tags…" : "Tag data unavailable."} />
        <DateRangePicker label="Campaign creation date range" value={dateRange} maxYear={maxYear} onChange={value => {
          setDateRange(value);
          setShowSelected(false);
          changePage(1);
        }} />
        {(search || status || templateIds.size > 0 || tagIds.size > 0 || dateRange.from || dateRange.to) && <button type="button" className="inline-flex h-8 items-center px-2 text-xs text-primary hover:underline" onClick={clearFilters}>Clear filters</button>}
      </div>
      <ListingMeta count={`${visibleRows.length.toLocaleString()} ${visibleRows.length === 1 ? "campaign" : "campaigns"} · Sample data`}>
        {selected.size > 0 && <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-1">
          <span className="font-semibold" role="status">{selected.size.toLocaleString()} selected</span>
          <button type="button" className="text-primary underline" aria-pressed={selectedOnly}
            onClick={() => { setShowSelected(!selectedOnly); changePage(1); }}>{selectedOnly ? "Show matching" : "Show selected"}</button>
          <button type="button" className="text-primary underline" onClick={() => {
            setSelection(new Set()); setShowSelected(false); if (selectedOnly) changePage(1);
          }}>Clear selection</button>
          {counts.filteredOut > 0 && <span className="text-muted">{counts.filteredOut.toLocaleString()} outside search or filters</span>}
          {counts.outsidePage > 0 && <span className="text-muted">{counts.outsidePage.toLocaleString()} on other pages</span>}
        </div>}
        {templateIds.size > 0 && <Link to="/templates" state={state} className="text-primary underline">Back to templates</Link>}
        <div role="group" className="ml-auto flex min-w-0 flex-wrap items-center gap-1.5" aria-label="Campaign bulk actions">
          <button type="button" className={compactButton} disabled={selectedOnly || !rows.length || searchText(search) !== query}
            onClick={() => selectRows(rows, true)}>Select all {rows.length ? rows.length.toLocaleString() + " matching" : ""}</button>
          <div className="flex items-center gap-1.5">
            <button type="button" className={compactPrimary} disabled={!selected.size}
              onClick={() => requestLifecycle([...selected], false, true)}>Archive selected ({selected.size.toLocaleString()})</button>
            <button type="button" className={compactButton + " text-red-700 dark:text-red-300"} disabled={!selected.size}
              onClick={() => requestLifecycle([...selected], true, true)}>Delete selected ({selected.size.toLocaleString()})</button>
          </div>
        </div>
      </ListingMeta>
      {archiveNotice && <div role="status" className="shrink-0 text-xs text-muted">
        <p>{archiveNotice}</p>
        {failureSummary.length > 0 && <ul className="text-red-700 dark:text-red-300">
          {failureSummary.map(([reason, count]) => <li key={reason}>{count.toLocaleString()}: {reason}</li>)}
        </ul>}
      </div>}
      {state?.savedDraft && <p role="status" className="shrink-0 wrap-anywhere text-xs text-muted">Draft saved · {state.savedDraft}</p>}
      <div className="listing-panel">
        <div ref={scroll} data-relationship-scroll className="listing-results" tabIndex={0} role="region" aria-label="Campaign results">
          <table className="data-table min-w-196 table-fixed">
            <caption className="sr-only">Sample campaigns</caption>
            <colgroup><col className="w-8" /><col /><col className="w-26" /><col className="w-42" /><col className="w-38" /><col className="w-24" /><col className="w-28" /></colgroup>
            <thead className="sticky top-0 z-10">
              <tr><th scope="col" className="text-center">
                <Checkbox label="Select all campaigns on this page" checked={entirePage} disabled={!result.records.length}
                  mixed={counts.onPage > 0 && !entirePage} onChange={event => selectRows(result.records, event.target.checked)} />
              </th>{columns.map(column => <th key={column} scope="col" className={column === "Performance" ? "text-right" : undefined}>{column}</th>)}</tr>
            </thead>
            <tbody>
              {result.records.map(({ campaign, display }) => {
                const cost = campaign.costInPaise == null || !Number.isFinite(Number(campaign.costInPaise)) ? "—" : display.cost;
                return (
                  <tr key={campaign.id} aria-selected={selected.has(campaign.id)} className={selected.has(campaign.id) ? "bg-field" : undefined}>
                    <td className="text-center"><Checkbox label={`Select ${campaign.name || "Untitled campaign"}`}
                      checked={selected.has(campaign.id)} onChange={event => selectRows([{ campaign }], event.target.checked)} /></td>
                    <th scope="row" className="font-medium">
                      <div className="min-w-0">
                      <TruncatedLink item={{
                        href: campaign.status === "draft" ? `/campaigns/new?draft=${encodeURIComponent(campaign.id)}` : `/campaigns/${campaign.id}`,
                        name: campaign.name || "Untitled campaign",
                      }} state={{ ...state, campaignListQuery: params.toString() }}
                        className="block truncate font-semibold text-primary hover:underline" />
                      <div className="mt-0.5 flex min-w-0 items-center gap-1 text-xs font-normal">
                        <Tag size={12} className="shrink-0 text-muted" aria-hidden="true" />
                        <RelationshipLinks visibleCount={1} title="Audience tags" searchLabel="Search tags"
                          items={relationships.byCampaign.get(String(campaign.id))}
                          empty={relationships.campaignOptions.get(String(campaign.id))?.audienceLabel ?? "Audience tags unavailable"}
                          view={{ href: "/contacts?tab=tags&campaign=" + encodeURIComponent(campaign.id), label: "View tags" }} detail={contactCount} />
                      </div>
                      </div>
                    </th>
                    <td><CampaignStatus status={campaign.status} />
                      {campaign.status === "draft" && catalog.get(String(campaign.templateId))?.status === "pending"
                        && <span className="block text-muted">Awaiting template approval</span>}
                    </td>
                    <td>
                      <span className="block truncate font-medium" title={display.templateName}>{display.templateName}</span>
                      <span className="block truncate text-muted" title={display.number}>{display.number}</span>
                    </td>
                    <td><span className="block truncate" title={display.scheduled}>{display.scheduled}</span></td>
                    <td className="text-right tabular-nums">
                      <span className="block truncate" title="Messages sent">{campaign.sent ?? "—"}</span>
                      <span className="block truncate text-muted" title={cost}>{cost}</span>
                    </td>
                    <td>
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        {campaign.status === "draft" && <Link to={`/campaigns/new?draft=${encodeURIComponent(campaign.id)}`} className={compactButton}>Resume</Link>}
                        <RowActionMenu name={campaign.name || "Untitled campaign"} commands={campaign.status === "draft"
                          ? [["Delete draft", () => setDeleting(campaign), true]]
                          : [["Duplicate", () => duplicate(campaign)]]}
                          inlineCommands={canArchiveCampaign(campaign) ? [
                            ["Archive", () => requestLifecycle([campaign.id], false)],
                            ["Delete", () => requestLifecycle([campaign.id], true), true],
                          ] : undefined} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {visibleRows.length === 0 && <tr><td colSpan={columns.length + 1} className="empty-message">{activeCampaigns.length ? "No campaigns match your filters." : "No campaigns yet."}</td></tr>}
            </tbody>
          </table>
        </div>
        <ListingPagination label="Campaigns" page={result.page} pages={result.pages} from={result.from} to={result.to}
          size={pageSize} sizes={pageSizes} onPage={changePage} onSize={size => { setPageSize(size); changePage(1); }} />
      </div>
      {archiveRequest?.organizationId === settings.organizationId && <ArchiveConfirmation category="Campaigns"
        targets={archiveRequest.targets} settings={settings} deleting={archiveRequest.deleting} onClose={() => setArchiveRequest(null)}
        description={archiveRequest.bulk
          ? `${archiveRequest.eligibleCount.toLocaleString()} of ${archiveRequest.targets.length.toLocaleString()} selected campaigns are currently eligible. Only completed campaigns will be changed. Ineligible campaigns stay selected. History and references are preserved.`
          : undefined}
        onFailure={(id, reason) => failureReasons.current.set(id, reason)} onDone={lifecycleDone} />}
      {deleting && <Modal title="Delete campaign draft?" onClose={() => setDeleting(null)}>
        <p className="mb-3 text-sm">{deleting.name || "Untitled campaign"}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={button} onClick={() => setDeleting(null)}>Keep draft</button>
          <button type="button" className={button + " text-red-300"} onClick={() => { deleteDraft(deleting.id); setDeleting(null); changePage(Math.min(page, Math.max(1, Math.ceil((rows.length - 1) / pageSize)))); }}>Delete draft</button>
        </div>
      </Modal>}
    </ListingPage>
  );
}

export default function CampaignsPage() {
  const workspace = useOutletContext();
  return <CampaignWorkspace key={workspace.settings.organizationId} {...workspace} />;
}
