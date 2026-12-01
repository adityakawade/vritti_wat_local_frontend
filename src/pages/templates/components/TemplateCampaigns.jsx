import { useState } from "react";
import { Link } from "react-router-dom";
import Popover from "../../../components/ui/Popover.jsx";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import useDebouncedSearch from "../../../components/ui/useDebouncedSearch.js";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import { campaignRelationships } from "../../../services/demoCampaigns.js";
import CampaignStatus from "../../campaigns/components/CampaignStatus.jsx";

function CampaignRecords({ index, templateId, ids, onChange, hrefState }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const settledQuery = useDebouncedSearch(query);
  const result = index.page({ templateId, query: settledQuery, page, ids: selectedOnly ? ids : undefined });
  return <div className="grid gap-2" onKeyDown={event => {
    if (event.key === "Enter" && event.target.type === "search") event.preventDefault();
  }}>
    <SearchInput label="Search campaigns" placeholder="Search campaigns" value={query}
      onChange={value => { setQuery(value); setPage(1); }} />
    {ids && <div className="flex flex-wrap items-center justify-between gap-1">
      <label className="flex items-center gap-1"><input type="checkbox" checked={selectedOnly}
        onChange={event => { setSelectedOnly(event.target.checked); setPage(1); }} /> Selected only</label>
      <button type="button" className="text-primary underline" disabled={!ids.length} onClick={() => { onChange([]); setPage(1); }}>Clear campaigns</button>
    </div>}
    {result.records.length ? <ul className="divide-y divide-slate-700">
      {result.records.map(campaign => {
        const id = String(campaign.id);
        return <li key={id} className="py-1.5">
          {ids ? <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 accent-teal-700" checked={ids.includes(id)}
              onChange={event => onChange(event.target.checked ? [...ids, id] : ids.filter(item => item !== id))} />
            <span className="min-w-0 wrap-anywhere">{campaign.name}</span>
          </label> : <div className="grid gap-1">
            <Link className="wrap-anywhere text-primary underline" to={`/campaigns/${encodeURIComponent(id)}`} state={hrefState}>{campaign.name}</Link>
            <div className="flex flex-wrap items-center gap-2"><CampaignStatus status={campaign.status} />
              {campaign.scheduledAt && <time className="text-muted" dateTime={campaign.scheduledAt}>{new Date(campaign.scheduledAt).toLocaleDateString()}</time>}
            </div>
          </div>}
        </li>;
      })}
    </ul> : <p role="status" className="text-muted">No matching campaigns.</p>}
    {result.pages > 1 && <div className="pagination-bar justify-end">
      <PageNavigation page={result.page} pages={result.pages} onPage={setPage} />
    </div>}
    {templateId != null && <Link className="text-primary underline" state={hrefState} to={`/campaigns?template=${encodeURIComponent(templateId)}`}>View in Campaigns</Link>}
  </div>;
}

export function CampaignFilter({ ids, onChange }) {
  return <Popover label={ids.length ? `Campaign (${ids.length})` : "Campaign"}>
    {(_, open) => open && <CampaignOptions ids={ids} onChange={onChange} />}
  </Popover>;
}

function CampaignOptions(props) {
  const [index] = useState(campaignRelationships);
  return <CampaignRecords index={index} {...props} />;
}

export function CampaignUsage({ id, usage, query }) {
  if (!usage?.count) return <span className="text-muted">Not used yet</span>;
  return <Popover title={`View ${usage.count} related campaigns`} icon={false}
    className="flex max-w-full items-center gap-1 text-left text-primary hover:underline"
    label={<><span className="truncate" title={usage.campaign}>{usage.campaign}</span>
      {usage.count > 1 && <span className="shrink-0">+{usage.count - 1}</span>}</>}>
    {(_, open) => open && <CampaignOptions templateId={id} hrefState={{ templateQuery: query }} />}
  </Popover>;
}
