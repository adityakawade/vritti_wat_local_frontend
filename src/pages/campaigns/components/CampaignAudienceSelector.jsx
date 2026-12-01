import SearchInput from "../../../components/ui/SearchInput.jsx";
import useDebouncedSearch from "../../../components/ui/useDebouncedSearch.js";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import { CampaignDropdownPagination, CampaignDropdownTrigger } from "./CampaignDropdownControls.jsx";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { searchText } from "../../../services/searchValues.js";
import { contactSearchIntent } from "../../contacts/contactRepository.js";
import { contactPage, defaultFilters } from "../../contacts/contactQuery.js";
import { audienceSegment, pageAudienceTags, searchAudienceContacts } from "../campaignAudience.js";

function SelectedItems({ title, items, onRemove, tagsOnly }) {
  const [page, setPage] = useState(1);
  const result = contactPage(items, page, 20);
  return <div className="grid gap-1">
    <h4 className="text-sm font-medium">{title} ({items.length})</h4>
    {items.length ? <ul className="divide-y divide-slate-700/60">
      {result.records.map(({ id, name, number, count }) => <li key={id} className="flex min-h-7 items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate" title={name && number ? name + " · " + number : name || number}>
          {name || number}{name && number && <span className="text-xs text-muted"> · {number}</span>}
          {count != null && <span className="text-xs text-muted"> · {count.toLocaleString()} {tagsOnly ? "contacts" : "eligible"}</span>}
        </span>
        <button type="button" aria-label={"Remove " + (name || number)} onClick={() => onRemove(id)}
          className="shrink-0 rounded px-1 text-xs text-primary hover:underline">Remove</button>
      </li>)}
    </ul> : <p className="text-xs text-muted">None selected</p>}
    {result.pages > 1 && <div className="flex justify-end"><PageNavigation page={result.page} pages={result.pages} onPage={setPage} /></div>}
  </div>;
}

export default function CampaignAudienceSelector({ metadata, groups, contacts, audience, recentTagId, onOpen, onGroupToggle, onContactToggle, tagsOnly = false, segments, segmentCounts, organizationId }) {
  const [view, setView] = useState("Tags");
  const [open, setOpen] = useState(Boolean(recentTagId));
  const [search, setSearch] = useState({ Tags: "", "Individual contacts": "" });
  const [page, setPage] = useState(1);
  const [response, setResponse] = useState(null);
  const [shownImport, setShownImport] = useState(recentTagId);
  const trigger = useRef(null);
  const choices = useRef(null);
  const dropdownId = useId();
  const showingTags = view === "Tags";
  const query = searchText(search[view]);
  const tagQuery = useDebouncedSearch(searchText(search.Tags));
  const canSearch = open && !showingTags && contactSearchIntent(query, defaultFilters).active;

  if (shownImport !== recentTagId) {
    setShownImport(recentTagId);
    if (recentTagId) { setView("Tags"); setOpen(true); setPage(1); }
  }

  useEffect(() => {
    if (!canSearch) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchAudienceContacts(query, page, controller.signal, organizationId).then(result => {
        if (!cancelled) setResponse({ query, page, result });
      }, () => {
        if (!cancelled) setResponse({ query, page, error: true });
      });
    }, page === 1 ? 300 : 0);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer); };
  }, [canSearch, query, page, organizationId]);

  const segmentChoices = useMemo(() => tagsOnly ? [] : [...(segments ?? []), audienceSegment(metadata)], [tagsOnly, segments, metadata]);
  const tagPage = useMemo(() => pageAudienceTags(metadata, tagQuery, page, recentTagId, segmentChoices), [metadata, tagQuery, page, recentTagId, segmentChoices]);
  const current = canSearch && response?.query === query && response.page === page ? response : null;
  const loading = canSearch && !current;
  const selectedSegments = segmentChoices.filter(({ id }) => groups.includes(id));
  const selectedGroups = new Set(groups);
  const selectedTags = metadata.tagGroups.filter(({ id }) => selectedGroups.has(id));
  const recentIndex = selectedTags.findIndex(({ id }) => id === recentTagId);
  if (recentIndex > 0) selectedTags.unshift(...selectedTags.splice(recentIndex, 1));
  const result = showingTags ? tagPage : current?.result;
  const items = metadata.total === null && showingTags ? [] : result?.records ?? [];
  const selectedContacts = new Set(contacts.map(({ id }) => id));
  const empty = showingTags
    ? metadata.total === null ? "Loading audience tags…" : "No tags match."
    : current?.error ? "Unable to search opted-in contacts." : loading ? "Searching contacts…"
      : canSearch ? "No opted-in contacts match." : "Enter at least two letters or digits to find opted-in contacts.";
  const { count: uniqueRecipients, totalEntries } = audience ?? { count: 0, totalEntries: 0 };
  const selectedCount = showingTags ? groups.length : contacts.length;

  function showDropdown() {
    setOpen(true);
    if (showingTags) onOpen();
    requestAnimationFrame(() => choices.current?.querySelector("input[type=search]")?.focus({ preventScroll: true }));
  }

  function handleDropdownKeys(event) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current.focus();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!open) {
      if (event.target === trigger.current && event.key === "ArrowDown") {
        event.preventDefault();
        showDropdown();
      }
      return;
    }
    const controls = [...choices.current.querySelectorAll("input:not(:disabled)")];
    const position = controls.indexOf(document.activeElement);
    const target = controls[position + (event.key === "ArrowDown" ? 1 : -1)];
    if (target) { event.preventDefault(); target.focus(); }
  }

  return <div className="grid min-w-0 gap-2" data-segment-selector={tagsOnly ? (open ? "open" : "closed") : undefined}>
    {!tagsOnly && <div className="flex flex-wrap gap-1 border-b border-slate-700" role="group" aria-label="Audience type">
      {["Tags", "Individual contacts"].map(label => <button key={label} type="button" aria-pressed={view === label}
        onClick={() => {
          if (view !== label) { setPage(1); setView(label); setResponse(null); }
          if (label === "Tags" && (open || metadata.total === null)) onOpen();
        }} className="view-tab">{label}</button>)}
    </div>}
    <div className="grid min-w-0 items-stretch gap-2 md:grid-cols-2">
      <section className="section-panel campaign-audience-panel flex min-w-0 flex-col gap-1" aria-labelledby={dropdownId + "-available"}
        onKeyDown={handleDropdownKeys}>
        <h3 id={dropdownId + "-available"} className="font-semibold">Available Audience</h3>
        <CampaignDropdownTrigger ref={trigger} controls={dropdownId} open={open}
          onClick={() => { if (open) setOpen(false); else showDropdown(); }}>
          {showingTags ? "Select tags" : "Select individual contacts"} · {selectedCount.toLocaleString()} selected
        </CampaignDropdownTrigger>
        <div id={dropdownId} ref={choices} inert={!open} aria-hidden={!open}
          className={"grid min-w-0 gap-1 " + (open ? "" : tagsOnly ? "hidden" : "invisible")}>
          <SearchInput label={showingTags ? "Search tags" : "Search contacts by name or mobile"}
            placeholder={showingTags ? "Search tags" : "Search by name or mobile"} value={search[view]}
            onChange={value => {
              if (searchText(value) !== query) { setPage(1); setResponse(null); }
              setSearch({ ...search, [view]: value });
            }} />
          <div className="campaign-audience-options min-w-0 rounded-md border border-slate-700 bg-field" aria-label="Audience options">
            {open && items.map(item => {
              const checked = showingTags ? selectedGroups.has(item.id) : selectedContacts.has(item.id);
              const name = item.name || "Unnamed contact";
              return <label key={item.id} className="campaign-audience-option flex min-w-0 cursor-pointer items-center gap-2 border-b border-slate-700/60 px-2 text-sm last:border-b-0 hover:bg-panel">
                <input type="checkbox" className="size-3.5 shrink-0 accent-teal-700 dark:accent-teal-300"
                  checked={checked} disabled={showingTags && !tagsOnly && !item.count && !checked && !segments?.some(segment => segment.id === item.id)}
                  onChange={() => showingTags ? onGroupToggle(item.id) : onContactToggle(item)} />
                <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
                {item.id === recentTagId && <span className="shrink-0 text-xs text-muted">Imported</span>}
                <span className="shrink-0 text-right text-xs tabular-nums text-muted">
                  {showingTags ? item.count?.toLocaleString() : item.number}
                  {showingTags && !tagsOnly && item.count != null && <span className="sr-only"> eligible</span>}
                </span>
              </label>;
            })}
            {!items.length && <p role={current?.error ? "alert" : "status"} className="p-2 text-xs text-muted">{empty}</p>}
          </div>
          <CampaignDropdownPagination result={items.length ? result : null} onPage={setPage}
            emptyAction={metadata.total !== null && (showingTags ? !metadata.tagGroups.length : !metadata.optedInEntries)
              ? <Link to="/contacts" className="text-xs text-primary underline">Manage contacts</Link> : null} />
        </div>
      </section>
      <section className="section-panel campaign-audience-panel flex min-h-0 min-w-0 flex-col gap-1" aria-labelledby={dropdownId + "-selected"}>
        <h3 id={dropdownId + "-selected"} className="font-semibold">Selected Audience</h3>
        <div role="region" aria-label="Selected audience items" tabIndex={0}
          className="campaign-audience-scroll min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1 focus-visible:-outline-offset-2">
          <SelectedItems title="Tags" items={selectedTags} onRemove={onGroupToggle} tagsOnly={tagsOnly} />
          {!tagsOnly && <SelectedItems title="Individual contacts" items={contacts} onRemove={id => onContactToggle(contacts.find(item => item.id === id))} />}
          {selectedSegments.length > 0 && <SelectedItems title="Segments" items={selectedSegments} onRemove={onGroupToggle} />}
        </div>
      </section>
    </div>
    <div role="status" aria-atomic="true" className="section-panel campaign-audience-summary">
      <dl className={"grid grid-cols-2 gap-2 text-xs" + (tagsOnly ? "" : " sm:grid-cols-4")}>
        {(tagsOnly ? [["Unique contacts", segmentCounts?.count], ["Duplicate memberships", segmentCounts?.duplicates]] : [
          ["Selected memberships", audience?.memberships ?? totalEntries],
          ["Duplicates skipped", totalEntries - uniqueRecipients],
          ["Ineligible contacts", audience?.ineligible ?? 0],
          ["Unique eligible recipients", uniqueRecipients],
        ]).map(([label, count]) => <div key={label}>
          <dt className="text-muted">{label}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-primary">{(tagsOnly ? segmentCounts : audience) ? count?.toLocaleString() : "—"}</dd>
        </div>)}
      </dl>
      {!(tagsOnly ? segmentCounts : audience) && <span className="sr-only">Updating audience estimate</span>}
    </div>
  </div>;
}
