import { useMemo, useRef, useState } from "react";
import Popover from "../../../components/ui/Popover.jsx";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import useDebouncedSearch from "../../../components/ui/useDebouncedSearch.js";
import { searchText } from "../../../services/searchValues.js";
import { contactPage } from "../../contacts/contactQuery.js";

const pageSize = 40;

export default function TemplateFilter({ options, selected, onChange }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const list = useRef(null);
  const term = useDebouncedSearch(searchText(search));
  const byId = useMemo(() => new Map(options.map(option => [option.id, option])), [options]);
  const extra = useMemo(() => [...selected].filter(id => !byId.has(id)).map(id => ({
    id, name: "Unavailable template", detail: id, term: "unavailable template",
  })), [selected, byId]);
  const matches = useMemo(() => [...options, ...extra].filter(option =>
    (!selected.size || !selectedOnly || selected.has(option.id)) && option.term.includes(term)), [options, extra, selectedOnly, selected, term]);
  const result = contactPage(matches, page, pageSize);

  function goTo(next) {
    setPage(next);
    if (list.current) list.current.scrollTop = 0;
  }

  function toggle(id) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    if (!selected.size || !next.size) setSelectedOnly(false);
    onChange(next);
  }

  return <Popover label={selected.size ? `Template (${selected.size.toLocaleString()})` : "Template"}>
    {(_, open) => <>
      <SearchInput label="Search template names" placeholder="Search templates" value={search} className="mb-2"
        onChange={value => { setSearch(value); goTo(1); }}
        onKeyDown={event => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          list.current?.querySelector("input")?.focus();
        }} />
      {selected.size > 0 && <label className="mb-1 flex items-center gap-2 px-2 py-1">
        <input type="checkbox" checked={selectedOnly} onChange={event => { setSelectedOnly(event.target.checked); goTo(1); }} />
        Show selected only
      </label>}
      <div ref={list} aria-label="Template options" className="audience-scrollbar max-h-44 overflow-y-auto overscroll-contain"
        onKeyDown={event => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          const inputs = [...event.currentTarget.querySelectorAll("input")];
          const index = inputs.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1);
          inputs[index]?.focus();
        }}>
        {open && result.records.map(option => <label key={option.id} className="flex min-w-0 cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-field">
          <input type="checkbox" className="shrink-0 accent-teal-700 dark:accent-teal-300"
            checked={selected.has(option.id)} onChange={() => toggle(option.id)} />
          <span className="min-w-0">
            <span className="block truncate" title={option.name}>{option.name}</span>
            {option.detail && <span className="block truncate text-muted" title={option.detail}>{option.detail}</span>}
          </span>
        </label>)}
        {!matches.length && <p role="status" className="px-2 py-2 text-muted">No templates match.</p>}
      </div>
      {result.pages > 1 && <div className="pagination-bar justify-end">
        <PageNavigation page={result.page} pages={result.pages} onPage={goTo} />
      </div>}
      {selected.size > 0 && <button type="button" className="mt-1 px-2 py-1 text-primary hover:underline"
        onClick={() => { onChange(new Set()); setSelectedOnly(false); goTo(1); }}>Clear templates</button>}
    </>}
  </Popover>;
}

