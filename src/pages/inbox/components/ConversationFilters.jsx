import { SlidersHorizontal, X } from "lucide-react";
import Popover from "../../../components/ui/Popover.jsx";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import { compactButton, compactField } from "../../../components/ui/controlStyles.js";

const statuses = [
  ["all", "All statuses"], ["open", "Open"], ["closing-soon", "Closing soon"], ["pending", "Pending"], ["resolved", "Resolved"],
];

export default function ConversationFilters({ search, onSearch, agents, agent, onAgent, status, onStatus, campaigns, campaign, onCampaign, onReset }) {
  const filters = [
    agent && { label: "Agent", value: agents.find(item => item.id === agent)?.name ?? "Unavailable member", clear: () => onAgent("") },
    status !== "all" && { label: "Status", value: statuses.find(([id]) => id === status)?.[1], clear: () => onStatus("all") },
    campaign && { label: "Campaign", value: campaigns.find(item => item.id === campaign)?.name ?? campaign, clear: () => onCampaign("") },
  ].filter(Boolean);

  return <>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5">
      <SearchInput label="Search conversations" placeholder="Search by name or phone" value={search} onChange={onSearch} />
      <Popover icon={false} className={compactButton + (filters.length ? " border-primary text-primary" : "")}
        title={filters.length ? `Advanced filters (${filters.length} active)` : "Advanced filters"}
        label={<><SlidersHorizontal size={15} aria-hidden="true" />{filters.length > 0 && <span aria-hidden="true">{filters.length}</span>}</>}>
        {close => <div className="grid gap-2" role="group" aria-label="Advanced conversation filters">
          <label className="grid gap-1">Assigned agent
            <select aria-label="Assigned agent" className={compactField} value={agent} onChange={event => onAgent(event.target.value)}>
              <option value="">All agents</option>
              {agents.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
              {agent && !agents.some(member => member.id === agent) && <option value={agent} disabled>Unavailable member</option>}
            </select>
          </label>
          <label className="grid gap-1">Conversation status
            <select aria-label="Conversation status" className={compactField} value={status} onChange={event => onStatus(event.target.value)}>
              {statuses.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="grid gap-1">Campaign filter
            <select aria-label="Campaign filter" className={compactField} value={campaign} onChange={event => onCampaign(event.target.value)}>
              <option value="">All campaigns</option>
              {campaigns.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              {campaign && !campaigns.some(item => item.id === campaign) && <option value={campaign} disabled>Unavailable campaign</option>}
            </select>
          </label>
          <div className="flex justify-between gap-2">
            <button type="button" className="text-primary underline disabled:opacity-50" disabled={!filters.length} onClick={onReset}>Reset</button>
            <button type="button" className={compactButton} onClick={close}>Done</button>
          </div>
        </div>}
      </Popover>
    </div>
    {filters.length > 0 && <div role="group" aria-label="Active advanced filters" className="flex flex-wrap gap-1">
      {filters.map(({ label, value, clear }) => <button key={label} type="button"
        className="inline-flex min-h-6 max-w-full items-center gap-1 rounded border border-slate-700 bg-field px-1.5 text-[11px] text-primary"
        aria-label={`Remove ${label.toLowerCase()} filter: ${value}`} title={value} onClick={clear}>
        <span className="truncate">{value}</span><X size={11} className="shrink-0" aria-hidden="true" />
      </button>)}
    </div>}
  </>;
}
