import { button, compactButton, compactField, compactPrimary } from "../../components/ui/controlStyles.js";
import SearchInput from "../../components/ui/SearchInput.jsx";
import { RelationshipFilter, RelationshipLinks, TruncatedLink } from "../../components/ui/RelationshipLinks.jsx";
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
import { contactPage } from "../contacts/contactQuery.js";
import useRelationshipTagMetadata from "../contacts/useRelationshipTagMetadata.js";
import { buildTagCampaignRelationships } from "../../services/tagCampaignRelationships.js";
import usePersistedCampaigns from "../../services/usePersistedCampaigns.js";
import { loadTemplates, templateCatalogEvent } from "../../services/demoTemplates.js";
import { Modal } from "../../components/ui/Modal.jsx";
import { searchText } from "../../services/searchValues.js";
import ArchiveConfirmation from "../archive/ArchiveConfirmation.jsx";
import { archiveFeedback, canArchiveCampaign } from "../../services/archiveModel.js";

const columns = ["Campaign", "State", "Template / Sender", "Scheduled", "Performance", "Actions"];
const pageSizes = [25, 50, 100];
const contactCount = tag => tag.count == null ? "" : `${tag.count.toLocaleString()} contacts`;

const CampaignsPage = () => {
  const { campaigns, duplicateCampaign, deleteDraft, settings } = useOutletContext();
  const [archiveRequest, setArchiveRequest] = useState(null);
  const [archiveNotice, setArchiveNotice] = useState("");
  const activeCampaigns = useMemo(() => campaigns.filter(campaign => !campaign.archivedAt), [campaigns]);
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const requestedTag = params.get("audienceTag") ?? "";
  const tagMetadata = useRelationshipTagMetadata(settings.organizationId);
  const persisted = usePersistedCampaigns();
  const relationships = useMemo(() => buildTagCampaignRelationships(persisted, tagMetadata, settings.organizationId),
    [persisted, tagMetadata, settings.organizationId]);
  const tagId = tagMetadata && !relationships.tagOptions.has(requestedTag) ? "" : requestedTag;
  const templateIds = useMemo(() => new Set(params.getAll("template").filter(Boolean)), [params]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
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
    const matches = filterCampaignRows(allRows, { query, status, templateIds });
    if (!tagId) return orderCampaignRows(matches);
    const ids = new Set(relationships.byTag.get(tagId)?.map(({ id }) => id));
    return orderCampaignRows(matches.filter(({ campaign }) => ids.has(String(campaign.id))));
  }, [allRows, query, status, templateIds, tagId, relationships.byTag]);
  const result = contactPage(rows, page, pageSize);

  useEffect(() => {
    if (!requestedTag || !tagMetadata || tagId) return;
    const next = new URLSearchParams(params);
    next.delete("audienceTag");
    setParams(next, { replace: true, state });
  }, [requestedTag, tagId, tagMetadata, params, setParams, state]);

  function changePage(next) {
    setPage(next);
    if (scroll.current) scroll.current.scrollTop = 0;
  }

  function changeTemplates(ids) {
    const next = new URLSearchParams(params);
    next.delete("template");
    for (const id of ids) next.append("template", id);
    setParams(next, { state });
    changePage(1);
  }

  function clearFilters() {
    setSearch("");
    setStatus("");
    const next = new URLSearchParams(params);
    next.delete("template");
    next.delete("audienceTag");
    if (templateIds.size || requestedTag) setParams(next, { state });
    changePage(1);
  }

  function changeAudienceTag(id) {
    const next = new URLSearchParams(params);
    if (id) next.set("audienceTag", id);
    else next.delete("audienceTag");
    setParams(next, { state });
    changePage(1);
  }

  const duplicate = (campaign) => {
    const copy = duplicateCampaign(campaign);
    navigate(`/campaigns/new?draft=${encodeURIComponent(copy.id)}`);
  };

  return (
    <ListingPage>
      <ListingHeading title="Campaigns" action={<Link to="/campaigns/new" className={compactPrimary}>
        <Plus size={16} aria-hidden="true" />New campaign
      </Link>} />
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <SearchInput label="Search campaigns" placeholder="Name, template, or number" value={search}
          className="w-full sm:w-76" onChange={value => { setSearch(value); changePage(1); }} />
        <select aria-label="Campaign status" value={status} onChange={event => { setStatus(event.target.value); changePage(1); }} className={compactField}>
          <option value="">Any status</option>
          {Object.entries(campaignStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <TemplateFilter options={options} selected={templateIds} onChange={changeTemplates} />
        <RelationshipFilter label="Audience tags" all="All tags" items={relationships.tags} selected={relationships.tagOptions.get(tagId)}
          onChange={changeAudienceTag} searchLabel="Search audience tags"
          empty={tagMetadata ? "No matching tags." : tagMetadata === undefined ? "Loading tags…" : "Tag data unavailable."} detail={contactCount} />
        {(search || status || templateIds.size > 0 || tagId) && <button type="button" className="px-2 text-xs text-primary hover:underline" onClick={clearFilters}>Clear filters</button>}
      </div>
      <ListingMeta count={`${rows.length.toLocaleString()} ${rows.length === 1 ? "campaign" : "campaigns"} · Sample data`}>
      {templateIds.size > 0 && <Link to="/templates" state={state} className="text-primary underline">Back to templates</Link>}
      </ListingMeta>
      {archiveNotice && <p role="status" className="shrink-0 text-xs text-muted">{archiveNotice}</p>}
      {state?.savedDraft && <p role="status" className="shrink-0 wrap-anywhere text-xs text-muted">Draft saved · {state.savedDraft}</p>}
      <div className="listing-panel">
        <div ref={scroll} data-relationship-scroll className="listing-results" tabIndex={0} role="region" aria-label="Campaign results">
          <table className="data-table min-w-196 table-fixed">
            <caption className="sr-only">Sample campaigns</caption>
            <colgroup><col /><col className="w-26" /><col className="w-42" /><col className="w-38" /><col className="w-24" /><col className="w-28" /></colgroup>
            <thead className="sticky top-0 z-10">
              <tr>{columns.map(column => <th key={column} scope="col" className={column === "Performance" ? "text-right" : undefined}>{column}</th>)}</tr>
            </thead>
            <tbody>
              {result.records.map(({ campaign, display }) => {
                const cost = campaign.costInPaise == null || !Number.isFinite(Number(campaign.costInPaise)) ? "—" : display.cost;
                return (
                  <tr key={campaign.id}>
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
                          ? [["Delete draft", () => setDeleting(campaign)]]
                          : [["Duplicate", () => duplicate(campaign)], ...(canArchiveCampaign(campaign)
                            ? [["Archive", () => setArchiveRequest({ organizationId: settings.organizationId, id: campaign.id })]] : [])]} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={columns.length} className="empty-message">{activeCampaigns.length ? "No campaigns match your filters." : "No campaigns yet."}</td></tr>}
            </tbody>
          </table>
        </div>
        <ListingPagination label="Campaigns" page={result.page} pages={result.pages} from={result.from} to={result.to}
          size={pageSize} sizes={pageSizes} onPage={changePage} onSize={size => { setPageSize(size); changePage(1); }} />
      </div>
      {archiveRequest?.organizationId === settings.organizationId && <ArchiveConfirmation category="Campaigns"
        targets={[archiveRequest]} settings={settings} onClose={() => setArchiveRequest(null)}
        onDone={result => { setArchiveNotice(archiveFeedback(result, false)); setArchiveRequest(null);
          if (result.successful.length) changePage(Math.min(page, Math.max(1, Math.ceil((rows.length - 1) / pageSize)))); }} />}
      {deleting && <Modal title="Delete campaign draft?" onClose={() => setDeleting(null)}>
        <p className="mb-3 text-sm">{deleting.name || "Untitled campaign"}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={button} onClick={() => setDeleting(null)}>Keep draft</button>
          <button type="button" className={button + " text-red-300"} onClick={() => { deleteDraft(deleting.id); setDeleting(null); changePage(Math.min(page, Math.max(1, Math.ceil((rows.length - 1) / pageSize)))); }}>Delete draft</button>
        </div>
      </Modal>}
    </ListingPage>
  );
};

export default CampaignsPage;
