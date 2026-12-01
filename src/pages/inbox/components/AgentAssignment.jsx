import { useState } from "react";
import Popover from "../../../components/ui/Popover.jsx";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import { compactButton, menuCommand } from "../../../components/ui/controlStyles.js";
import { searchText } from "../../../services/searchValues.js";

export default function AgentAssignment({ members, workload, value, onChange, disabled, bulk = false, busy }) {
  const [query, setQuery] = useState("");
  const current = members.find(member => member.id === value);
  const name = current?.name ?? (value && value !== "unassigned" ? "Unavailable member" : "Unassigned");
  const label = bulk ? "Assign to agent" : name;
  const title = bulk ? label : "Conversation assignment";
  if (disabled) return <button type="button" aria-label={title} className={compactButton} disabled>{label}</button>;
  const matching = members.filter(member => searchText(member.name).includes(searchText(query)));
  return <Popover title={title} label={<span className="max-w-28 truncate" title={label}>{label}</span>} onOpen={() => setQuery("")}>
    {close => <div className="grid gap-1">
      {(members.length > 5 || bulk) && <SearchInput label="Search agents" placeholder="Search agents" value={query} onChange={setQuery} />}
      {!bulk && !query && <button type="button" aria-pressed={value === "unassigned" || !value} className={menuCommand}
        onClick={() => { close(); onChange("unassigned"); }}>Unassigned</button>}
      {matching.map(member => <button key={member.id} type="button" disabled={busy}
        aria-pressed={!bulk && value === member.id} className={menuCommand + " flex items-center justify-between gap-2"}
        onClick={() => { close(); onChange(member.id); }}>
        <span className="min-w-0 truncate">{member.name}</span>
        <span className="shrink-0 tabular-nums text-muted">{(workload.get(member.id) ?? 0).toLocaleString()} active</span>
      </button>)}
      {!matching.length && <p className="p-1 text-muted">No agents match.</p>}
    </div>}
  </Popover>;
}
