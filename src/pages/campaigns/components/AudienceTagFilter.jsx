import { useId, useMemo, useRef, useState } from "react";
import Popover from "../../../components/ui/Popover.jsx";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import { compactButton } from "../../../components/ui/controlStyles.js";
import { moveOptionFocus } from "../../../components/ui/optionKeyboard.js";
import { searchText } from "../../../services/searchValues.js";
import { Checkbox } from "../../contacts/components/ContactsTable.jsx";
import { contactPage } from "../../contacts/contactQuery.js";

export default function AudienceTagFilter({ tags, selected, onChange, empty }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const list = useRef(null);
  const id = useId();
  const indexed = useMemo(() => tags.map(tag => ({ ...tag, term: searchText(tag.name) })), [tags]);
  const term = searchText(search);
  const matches = useMemo(() => indexed.filter(tag => tag.term.includes(term)), [indexed, term]);
  const result = contactPage(matches, page, 40);

  function goTo(nextPage) {
    setPage(nextPage);
    if (list.current) list.current.scrollTop = 0;
  }

  function toggle(tagId) {
    const next = new Set(selected);
    if (next.has(tagId)) next.delete(tagId);
    else next.add(tagId);
    onChange(next);
  }

  function moveFocus(event) {
    moveOptionFocus(event, list.current, "input[type=checkbox]", {
      editor: document.getElementById(id), enter: true,
    });
  }

  const label = selected.size ? `Audience tags (${selected.size})` : "Audience tags";
  return <Popover label={label} panelClassName="[&:popover-open]:flex flex-col gap-2 p-2">
    {(close, open) => <>
      <SearchInput label="Search audience tags" placeholder="Search audience tags" value={search}
        className="shrink-0" inputProps={{ id }} onChange={value => { setSearch(value); goTo(1); }} onKeyDown={moveFocus} />
      <div ref={list} role="group" aria-label="Audience tag options"
        className="dropdown-scroll max-h-44 min-h-0" onKeyDown={moveFocus}>
        {open && result.records.map(({ id: tagId, name, count }) => {
          const checked = selected.has(tagId);
          return <label key={tagId} className={"dropdown-option flex min-w-0 cursor-pointer items-center gap-2 hover:bg-field" +
            (checked ? " dropdown-selected" : "")}>
            <span className="shrink-0"><Checkbox label={name} checked={checked} onChange={() => toggle(tagId)} /></span>
            <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
            {count != null && <span className="shrink-0 text-right tabular-nums text-muted">
              {count.toLocaleString()} {count === 1 ? "contact" : "contacts"}
            </span>}
          </label>;
        })}
        {!matches.length && <p role="status" className="p-2 text-muted">{empty}</p>}
      </div>
      {result.pages > 1 && <div className="pagination-bar shrink-0 justify-end">
        <PageNavigation page={result.page} pages={result.pages} onPage={goTo} />
      </div>}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <button type="button" disabled={!selected.size} className="text-primary enabled:hover:underline disabled:opacity-50"
          onClick={() => onChange(new Set())}>Clear</button>
        <button type="button" className={compactButton} onClick={close}>Done</button>
      </div>
    </>}
  </Popover>;
}
