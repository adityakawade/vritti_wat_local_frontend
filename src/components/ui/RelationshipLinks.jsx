import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import PageNavigation from "./PageNavigation.jsx";
import Popover from "./Popover.jsx";
import SearchInput from "./SearchInput.jsx";
import useDebouncedSearch from "./useDebouncedSearch.js";
import { menuCommand } from "./controlStyles.js";
import { searchText } from "../../services/searchValues.js";

export function TruncatedLink({ item, state, className = "block truncate text-primary underline underline-offset-2" }) {
  const tip = useRef(null);

  function hide() {
    if (tip.current.matches(":popover-open")) tip.current.hidePopover();
  }

  function show(event) {
    const link = event.currentTarget;
    if (link.scrollWidth <= link.clientWidth) return;
    const panel = tip.current;
    const anchor = link.getBoundingClientRect();
    if (!panel.matches(":popover-open")) panel.showPopover();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    panel.style.left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8)) + "px";
    panel.style.top = (anchor.bottom + height + 8 < window.innerHeight ? anchor.bottom + 4 : Math.max(8, anchor.top - height - 4)) + "px";
  }

  return <span className="block min-w-0">
    <Link to={item.href} state={state} className={className}
      onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide}
      onKeyDown={event => { if (event.key === "Escape") hide(); }}>{item.name}</Link>
    <span ref={tip} popover="manual" role="tooltip"
      className="pointer-events-none fixed inset-auto m-0 max-w-[min(20rem,calc(100vw-1rem))] rounded-md border border-slate-600 bg-panel px-2 py-1 text-xs text-content shadow wrap-anywhere">{item.name}</span>
  </span>;
}

function RelationshipOptions({ items, label, empty, renderItem, children }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const term = useDebouncedSearch(searchText(search));
  const list = useRef(null);
  const searchBox = useRef(null);
  const filtered = useMemo(() => items.filter(item => searchText(item.name).includes(term)), [items, term]);
  const limit = 30;
  const pages = Math.max(1, Math.ceil(filtered.length / limit));
  const current = Math.min(page, pages);
  useEffect(() => { searchBox.current?.querySelector("input")?.focus({ preventScroll: true }); }, []);

  function changePage(next) {
    setPage(next);
    if (list.current) list.current.scrollTop = 0;
  }

  function moveFocus(event) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const controls = [...list.current.querySelectorAll("a, button")];
    const current = controls.indexOf(document.activeElement);
    const next = current + (event.key === "ArrowDown" ? 1 : -1);
    if (controls[next]) {
      event.preventDefault();
      controls[next].focus();
    }
  }

  return <>
    <div ref={searchBox}>
      <SearchInput label={label} placeholder={label} value={search} className="mb-2"
        onChange={value => { setSearch(value); changePage(1); }} onKeyDown={moveFocus} />
    </div>
    {children}
    <ul ref={list} aria-label={label.replace("Search", "Matching")} onKeyDown={moveFocus}
      className="audience-scrollbar max-h-40 divide-y divide-slate-700/60 overflow-y-auto overscroll-contain">
      {filtered.slice((current - 1) * limit, current * limit).map(item => <li key={item.id}>{renderItem(item)}</li>)}
    </ul>
    {!filtered.length && <p role="status" className="px-2 py-1.5 text-muted">{empty}</p>}
    {pages > 1 && <PageNavigation page={current} pages={pages} onPage={changePage} />}
  </>;
}

export function RelationshipFilter({ items, selected, onChange, label, all, searchLabel, empty, detail }) {
  return <Popover label={selected ? label + " (1)" : label} title={selected ? label + ": " + selected.name : label}>
    {(close, open) => open && <RelationshipOptions items={items} label={searchLabel} empty={empty} renderItem={item =>
      <button type="button" className={menuCommand + " wrap-anywhere"} aria-pressed={item.id === selected?.id}
        onClick={() => { onChange(item.id); close(); }}>
        {item.name}{detail && <span className="ml-1 text-muted">{detail(item)}</span>}
      </button>}>
      <button type="button" className={menuCommand + " mb-1"} aria-pressed={!selected} onClick={() => { onChange(""); close(); }}>{all}</button>
    </RelationshipOptions>}
  </Popover>;
}

export function RelationshipLinks({ items = [], empty, title, searchLabel, view, detail, visibleCount = 2 }) {
  const hidden = items.length - visibleCount;
  if (!items.length) return <span className="truncate text-muted">{empty}</span>;
  return <div className="flex min-w-0 items-center gap-1 whitespace-nowrap">
    {items.slice(0, visibleCount).map((item, index) => <span key={item.id} className="flex min-w-0 items-center">
      {item.href ? <TruncatedLink item={item} /> : <span title={item.name} className="min-w-0 truncate text-muted">{item.name}</span>}
      {!index && visibleCount > 1 && items.length > 1 && <span className="shrink-0 text-muted" aria-hidden="true">,</span>}
    </span>)}
    {hidden > 0 && <Popover label={`+${hidden.toLocaleString()}${visibleCount === 1 ? "" : " ..."}`} title={`${title}, ${hidden.toLocaleString()} more`} icon={false}
      className="shrink-0 rounded px-0.5 font-medium text-primary underline underline-offset-2">
      {(close, open) => open && <div className="whitespace-normal">
        <h3 className="mb-2 font-semibold">{title} ({items.length.toLocaleString()})</h3>
        <RelationshipOptions items={items} label={searchLabel} empty="No matching relationships." renderItem={item =>
          <div className="flex items-start justify-between gap-2 px-1 py-1.5">
            {item.href ? <Link to={item.href} className="min-w-0 wrap-anywhere text-primary underline" onClick={close}>{item.name}</Link>
              : <span className="min-w-0 wrap-anywhere text-muted">{item.name}</span>}
            {detail && <span className="shrink-0 text-muted">{detail(item)}</span>}
          </div>} />
        <Link to={view.href} className="mt-2 block text-primary underline" onClick={close}>{view.label} →</Link>
      </div>}
    </Popover>}
  </div>;
}
