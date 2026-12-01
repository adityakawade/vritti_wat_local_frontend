import { button, compactButton, compactField, compactPrimary } from "../../components/ui/controlStyles.js";
import SearchInput from "../../components/ui/SearchInput.jsx";
import { RelationshipFilter, RelationshipLinks } from "../../components/ui/RelationshipLinks.jsx";
import { ListingHeading, ListingMeta, ListingPage } from "../../components/ui/ListingLayout.jsx";
import PageNavigation from "../../components/ui/PageNavigation.jsx";
import useDebouncedSearch from "../../components/ui/useDebouncedSearch.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Tag } from "lucide-react";
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import CampaignStatus from "./components/CampaignStatus.jsx";
import { campaignStatuses } from "./campaignDisplay.js";
import { campaignListingRows, filterCampaignRows, templateFilterCatalog } from "./campaignFilters.js";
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
import "./campaigns.css";

const columns = ["Campaign", "State", "Template", "Number", "Scheduled", "Sent", "Cost", "Actions"];
const pageSize = 100;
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
    if (!tagId) return matches;
    const ids = new Set(relationships.byTag.get(tagId)?.map(({ id }) => id));
    return matches.filter(({ campaign }) => ids.has(String(campaign.id)));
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
    <ListingPage scrollable={false} className="campaigns-workspace">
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
      <div className="panel-surface flex min-h-0 flex-1 flex-col overflow-clip">
        <div ref={scroll} data-relationship-scroll className="audience-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain focus-visible:-outline-offset-2" tabIndex={0} role="region" aria-label="Campaign results">
          <table className="data-table min-w-208">
            <caption className="sr-only">Sample campaigns</caption>
            <thead className="sticky top-0 z-10">
              <tr>{columns.map(column => <th key={column} scope="col" className={column === "Sent" || column === "Cost" ? "text-right" : undefined}>{column}</th>)}</tr>
            </thead>
            <tbody>
              {result.records.map(({ campaign, display }) => (
                <tr key={campaign.id}>
                  <th scope="row" className="font-medium">
                    <div className="w-52 max-w-64 sm:w-56">
                    <Link to={campaign.status === "draft" ? `/campaigns/new?draft=${encodeURIComponent(campaign.id)}` : `/campaigns/${campaign.id}`}
                      state={{ ...state, campaignListQuery: params.toString() }}
                      title={campaign.name || "Untitled campaign"}
                      className="block max-w-64 truncate text-primary underline underline-offset-4">{campaign.name || "Untitled campaign"}</Link>
                    <div className="mt-0.5 flex min-w-0 items-center gap-1 text-xs font-normal">
                      <Tag size={12} className="shrink-0 text-muted" aria-hidden="true" />
                      <RelationshipLinks title="Audience tags" searchLabel="Search tags"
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
                  <td><span className="block max-w-48 truncate" title={display.templateName}>{display.templateName}</span></td>
                  <td className="whitespace-nowrap">{display.number}</td>
                  <td >{display.scheduled}</td>
                  <td className="text-right tabular-nums">{campaign.sent}</td>
                  <td className="text-right whitespace-nowrap tabular-nums">{display.cost}</td>
                  <td >
                    {campaign.status === "draft" ? <div className="flex min-w-max gap-1 whitespace-nowrap">
                      <Link to={`/campaigns/new?draft=${encodeURIComponent(campaign.id)}`} className={compactButton}>Resume</Link>
                      <button type="button" className={compactButton + " text-red-300"} onClick={() => setDeleting(campaign)}>Delete draft</button>
                    </div> : <div className="flex gap-1"><button type="button" onClick={() => duplicate(campaign)} aria-label={`Duplicate ${campaign.name}`} className={compactButton}>
                      Duplicate
                    </button>{canArchiveCampaign(campaign) && <button type="button" className={compactButton}
                      onClick={() => setArchiveRequest({ organizationId: settings.organizationId, id: campaign.id })}>Archive</button>}</div>}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={columns.length} className="empty-message">No campaigns match your filters.</td></tr>}
            </tbody>
          </table>
        </div>
        {result.pages > 1 && <footer className="pagination-bar justify-end" aria-label="Campaign pagination">
          <PageNavigation page={result.page} pages={result.pages} onPage={changePage} />
        </footer>}
      </div>
      {archiveRequest?.organizationId === settings.organizationId && <ArchiveConfirmation category="Campaigns"
        targets={[archiveRequest]} settings={settings} onClose={() => setArchiveRequest(null)}
        onDone={result => { setArchiveNotice(archiveFeedback(result, false)); setArchiveRequest(null); }} />}
      {deleting && <Modal title="Delete campaign draft?" onClose={() => setDeleting(null)}>
        <p className="mb-3 text-sm">{deleting.name || "Untitled campaign"}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={button} onClick={() => setDeleting(null)}>Keep draft</button>
          <button type="button" className={button + " text-red-300"} onClick={() => { deleteDraft(deleting.id); setDeleting(null); }}>Delete draft</button>
        </div>
      </Modal>}
    </ListingPage>
  );
};

export default CampaignsPage;
