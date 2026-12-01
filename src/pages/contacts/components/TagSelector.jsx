import { useMemo, useState } from "react";
import { X } from "lucide-react";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import useDebouncedSearch from "../../../components/ui/useDebouncedSearch.js";
import { contactPage, tagKey, tagLabel } from "../contactQuery.js";
import ContactPopover from "./ContactPopover.jsx";

export default function TagSelector({ tags, value, onChange, label = "Tags", multiple = true, allowCreate = false, chips = true, children, onOpen }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const term = useDebouncedSearch(tagKey(search));
  const options = useMemo(() => [...new Set([...tags, ...value])], [tags, value]);
  const matches = options.filter(tag => tagKey(tag).includes(term));
  const result = contactPage(matches, page, 50);
  const keys = new Set(value);
  const name = tagLabel(search);
  const canCreate = allowCreate && name && name.length <= 40 && !name.includes("|") && !options.some(tag => tagKey(tag) === tagKey(name));
  const toggle = tag => onChange(keys.has(tag) ? value.filter(item => item !== tag) : multiple ? [...value, tag] : [tag]);

  return <div className="min-w-0">
    <ContactPopover label={label + (value.length ? " (" + value.length + ")" : "")} onOpen={onOpen}>
      {(close, open) => <>
        <SearchInput label="Search tags" placeholder="Search tags" value={search}
          onChange={value => { setSearch(value); setPage(1); }} onKeyDown={event => {
            if (event.key === "Enter") event.preventDefault();
            if (event.key === "ArrowDown") {
              event.preventDefault();
              event.currentTarget.closest("[popover]").querySelector("[aria-label='Tag results'] input")?.focus();
            }
          }}
          className="mb-2" />
        {children}
        <div aria-label="Tag results" className="audience-scrollbar max-h-44 overflow-y-auto overscroll-contain"
          onKeyDown={event => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            const inputs = [...event.currentTarget.querySelectorAll("input")];
            inputs[inputs.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
            event.preventDefault();
          }}>
          {open && result.records.map(tag => <label key={tag} className="flex min-w-0 cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-field">
            <input type="checkbox" checked={keys.has(tag)} className="shrink-0 accent-teal-700 dark:accent-teal-300"
              onChange={() => { toggle(tag); if (!multiple) close(); }} />
            <span className="truncate" title={tag}>{tag}</span>
          </label>)}
          {!matches.length && <p className="px-2 py-2 text-muted">{options.length ? "No tags match." : "No tags available."}</p>}
        </div>
        {result.pages > 1 && <div className="pagination-bar justify-end">
          <PageNavigation page={result.page} pages={result.pages} onPage={setPage} />
        </div>}
        <div className="flex flex-wrap gap-2 border-t border-slate-700 pt-2">
          {value.length > 0 && <button type="button" className="text-primary hover:underline" onClick={() => onChange([])}>Clear tags</button>}
          {canCreate && <button type="button" className="min-w-0 truncate text-primary hover:underline" title={name}
            onClick={() => { toggle(name); setSearch(""); setPage(1); if (!multiple) close(); }}>Create tag “{name}”</button>}
        </div>
      </>}
    </ContactPopover>
    {chips && value.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-1">
      {value.slice(0, 3).map(tag => <button type="button" key={tag} aria-label={`Remove tag ${tag}`} title={tag}
        onClick={() => toggle(tag)} className="flex max-w-40 items-center gap-1 rounded border border-slate-700 bg-field px-2 py-1 text-xs">
        <span className="truncate">{tag}</span><X size={12} className="shrink-0" aria-hidden="true" />
      </button>)}
      {value.length > 3 && <span className="text-xs text-muted">+{value.length - 3} more</span>}
    </div>}
  </div>;
}
