import SearchInput from "../../../components/ui/SearchInput.jsx";
import { ListingToolbar } from "../../../components/ui/ListingLayout.jsx";
import { Filter } from "lucide-react";
import { Link } from "react-router-dom";
import { compactButton, compactField, menuCommand as command, quietButton as quiet } from "../../../components/ui/controlStyles.js";
import { consentLabels } from "../contactData.js";
import { defaultFilters, sortOptions } from "../contactQuery.js";
import ContactPopover from "./ContactPopover.jsx";
import TagSelector from "./TagSelector.jsx";

const advancedLabels = {
  consent: value => consentLabels[value],
  tagged: value => value === "tagged" ? "Tagged" : "Untagged",
  country: value => value,
  from: value => "Created from " + value,
  to: value => "Created through " + value,
};

const activeFilters = filters => Object.keys(advancedLabels).filter(key => filters[key]);

export function ContactListActions({ filters, onFilter, campaignTag, onBulk, selected, filtered, onExport, onSelectAll, onClearSelection }) {
  const active = activeFilters(filters);
  const filterCount = active.length + Number(filters.tags.length > 0);
  const set = (key, value) => onFilter({ ...filters, [key]: value });
  const details = selected ? <>
    <span className="shrink-0 font-semibold">{selected.toLocaleString()} selected</span>
    <ContactPopover label="Bulk actions" className={quiet}>
      {close => <>
        <button type="button" className={command} onClick={() => { close(); onBulk("assign"); }}>Assign tags</button>
        <button type="button" className={command} onClick={() => { close(); onBulk("remove"); }}>Remove tags</button>
        <button type="button" className={command} onClick={() => { close(); onBulk("archive"); }}>Archive selected contacts</button>
        <button type="button" className={command} onClick={() => { close(); onExport("selected"); }}>Export selected contacts</button>
      </>}
    </ContactPopover>
    {selected < filtered && <button type="button" className="text-primary underline" onClick={onSelectAll}>Select all {filtered.toLocaleString()} matching contacts</button>}
    <button type="button" className="text-primary underline" onClick={onClearSelection}>Clear selection</button>
  </> : filterCount > 0 || campaignTag ? <>
    {filters.tags.slice(0, 2).map(tag => <button type="button" key={tag} aria-label={"Remove tag filter " + tag}
      title={tag} className="max-w-40 truncate text-primary underline" onClick={() => set("tags", filters.tags.filter(item => item !== tag))}>
      {tag} ×</button>)}
    {filters.tags.length > 2 && <button type="button" className="text-primary underline" onClick={() => set("tags", [])}>
      Clear {filters.tags.length} tag filters</button>}
    {active.map(key => <button type="button" key={key} onClick={() => set(key, "")}
      className="text-primary underline">{advancedLabels[key](filters[key])} ×</button>)}
    {filterCount > 0 && <button type="button" onClick={() => onFilter(defaultFilters)} className="text-primary underline">Clear all filters</button>}
    {campaignTag && <Link className="text-primary underline" to={`/campaigns/new?tag=${encodeURIComponent(campaignTag)}`}>Campaign for this tag</Link>}
  </> : null;

  return details && <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-1">{details}</div>;
}

export default function ContactsToolbar({ tags, filters, onFilter, search, onSearch, sort, onSort, countries, hasDates, onImport, selected, filtered, total, onExport, onOpenFilters }) {
  const filterCount = activeFilters(filters).length + Number(filters.tags.length > 0);
  const set = (key, value) => onFilter({ ...filters, [key]: value });
  return <ListingToolbar
    search={<SearchInput className="w-full shrink-0 sm:w-76" label="Search contacts" placeholder="Search by name or phone" value={search} onChange={onSearch} />}>
    <TagSelector tags={tags} value={filters.tags} onChange={value => onFilter({ ...filters, tags: value, tagged: value.length && filters.tagged === "untagged" ? "" : filters.tagged })} label="Filter by tags" chips={false} onOpen={onOpenFilters}>
      <fieldset className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <legend className="mb-1 font-semibold">Match selected tags</legend>
        {["any", "all"].map(value => <label key={value} className="flex items-center gap-1">
          <input type="radio" name="contact-tag-match" checked={filters.match === value} onChange={() => set("match", value)} />{value.toUpperCase()}
        </label>)}
        <label className="flex items-center gap-1"><input type="checkbox" checked={filters.tagged === "untagged"}
          onChange={event => onFilter({ ...filters, tags: event.target.checked ? [] : filters.tags, tagged: event.target.checked ? "untagged" : "" })} />Untagged contacts</label>
      </fieldset>
    </TagSelector>
    <ContactPopover label={<><Filter size={14} aria-hidden="true" />Filters{filterCount ? ` (${filterCount})` : ""}</>} onOpen={onOpenFilters}>
      {close => <div className="grid gap-2">
        <label className="grid gap-1">Opt-in status<select className={compactField} value={filters.consent} onChange={event => set("consent", event.target.value)}>
          <option value="">Any status</option>{Object.entries(consentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label className="grid gap-1">Tag status<select className={compactField} value={filters.tagged} onChange={event => onFilter({
          ...filters, tagged: event.target.value, tags: event.target.value === "untagged" ? [] : filters.tags,
        })}><option value="">Any tag status</option><option value="tagged">Tagged</option><option value="untagged">Untagged</option></select></label>
        <label className="grid gap-1">Country code<select className={compactField} value={filters.country} onChange={event => set("country", event.target.value)}>
          <option value="">Any country code</option>{countries.map(value => <option key={value}>{value}</option>)}
        </select></label>
        {hasDates && <fieldset className="grid min-w-0 grid-cols-2 gap-1">
          <legend>Created date</legend>
          <label className="grid min-w-0 gap-1">From<input type="date" value={filters.from} max={filters.to || undefined} onChange={event => set("from", event.target.value)} className={compactField + " w-full"} /></label>
          <label className="grid min-w-0 gap-1">Through<input type="date" value={filters.to} min={filters.from || undefined} onChange={event => set("to", event.target.value)} className={compactField + " w-full"} /></label>
        </fieldset>}
        <div className="flex justify-between gap-2">
          <button type="button" className="text-primary underline" onClick={() => onFilter(defaultFilters)}>Clear all filters</button>
          <button type="button" className={compactButton} onClick={close}>Done</button>
        </div>
      </div>}
    </ContactPopover>
    <ContactPopover title="Sort contacts" label={sortOptions.find(([value]) => value === sort)[1]}>
      {close => <div role="group" aria-label="Sort order">{sortOptions.map(([value, label]) => <button type="button" key={value}
        aria-pressed={sort === value} className={command + (sort === value ? " bg-field font-semibold text-primary" : "")}
        onClick={() => { onSort(value); close(); }}>{label}</button>)}</div>}
    </ContactPopover>
    <button type="button" className={compactButton} onClick={onImport}>Import CSV</button>
    <ContactPopover label="Export CSV">
      {close => [["all", "all", total], ["filtered", "filtered", filtered], ["selected", "selected", selected]].map(([key, label, count]) => <button
        type="button" className={command} key={key} disabled={count === 0} onClick={() => { close(); onExport(key); }}>Export {label} contacts{count === null ? "" : ` (${count.toLocaleString()})`}</button>)}
    </ContactPopover>
  </ListingToolbar>;
}
