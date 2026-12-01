import { useId, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { quietButton } from "../../../components/ui/controlStyles.js";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import { campaignTemplateChoices, templatePageSize, templateStatusLabel } from "../campaignTemplateChoices.js";
import { CampaignDropdownPagination, CampaignDropdownTrigger } from "./CampaignDropdownControls.jsx";

export default function CampaignTemplatePicker({ templates, selected, selectedId, onSelect }) {
  const id = useId();
  const trigger = useRef(null);
  const panel = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(-1);
  const result = useMemo(() => campaignTemplateChoices(templates, selectedId, query, page - 1),
    [templates, selectedId, query, page]);
  const { records, page: currentPage, pages, selectedPage } = result;
  const selectedLabel = selected?.name ?? (selectedId ? "Previously selected template is unavailable" : "Select template");
  const optionId = index => id + "-option-" + index;

  function focusSearch() {
    panel.current?.querySelector("input")?.focus({ preventScroll: true });
  }

  function show() {
    setPage(selectedPage);
    setOpen(true);
    requestAnimationFrame(focusSearch);
  }

  function close(restoreFocus = false) {
    setOpen(false);
    setQuery("");
    setActive(-1);
    if (restoreFocus) trigger.current.focus({ preventScroll: true });
  }

  function choose(value) {
    onSelect(value);
    close(true);
  }

  function turnPage(next, index = -1) {
    setPage(next);
    setActive(index);
  }

  function navigate(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      if (records[active]) choose(String(records[active].id));
      return;
    }
    if (!records.length || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    const direction = event.key === "ArrowDown" ? 1 : -1;
    if (direction === 1 && active === records.length - 1 && currentPage < pages) {
      turnPage(currentPage + 1, 0);
    } else if (direction === -1 && active === 0 && currentPage > 1) {
      turnPage(currentPage - 1, templatePageSize - 1);
    } else {
      setActive(direction < 0 && active < 0 ? records.length - 1 : Math.min(records.length - 1, Math.max(0, active + direction)));
    }
  }

  return <div className="campaign-template-picker min-w-0"
    onBlur={event => { if (open && !event.currentTarget.contains(event.relatedTarget)) close(); }}
    onKeyDown={event => {
      if (open && event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
    }}>
    <span id={id + "-label"} className="block text-sm font-semibold">Select template <span aria-hidden="true">*</span></span>
    <div className="mt-2 flex min-w-0 items-center gap-1">
      <CampaignDropdownTrigger ref={trigger} controls={id + "-dropdown"} open={open}
        aria-labelledby={selectedId ? id + "-label " + id + "-value" : id + "-label"} title={selectedLabel}
        onClick={() => { if (open) close(); else show(); }}
        onKeyDown={event => {
          if (event.key === "ArrowDown" && !open) { event.preventDefault(); show(); }
        }}>
        <span id={id + "-value"}>{selectedLabel}</span>
      </CampaignDropdownTrigger>
      {selectedId && <button type="button" aria-label="Clear template" className={quietButton + " shrink-0"}
        onClick={() => choose("")}><X size={15} aria-hidden="true" /></button>}
    </div>
    <div id={id + "-dropdown"} ref={panel} hidden={!open} className={open ? "mt-1 grid min-w-0 gap-1" : undefined}>
      {open && <>
        <SearchInput label="Search templates" placeholder="Search templates" value={query} onKeyDown={navigate}
          inputProps={{ role: "combobox", "aria-expanded": true, "aria-controls": id + "-results", "aria-autocomplete": "list",
            "aria-activedescendant": records[active] ? optionId(active) : undefined }}
          onChange={value => { setQuery(value); turnPage(1); }} />
        <ul id={id + "-results"} role="listbox" aria-label="Template choices"
          className="campaign-audience-options min-w-0 rounded-md border border-slate-700 bg-field">
          {records.map(({ id, name, status }, index) => <li key={id} id={optionId(index)} role="option" aria-selected={String(id) === selectedId}
            className={"campaign-audience-option flex min-w-0 cursor-pointer items-center gap-2 border-b border-slate-700/60 px-2 text-sm last:border-b-0 hover:bg-panel " +
              (active === index ? "bg-panel outline -outline-offset-1 outline-current" : "")}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(String(id))}>
            <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
            <span className="shrink-0 text-right text-xs text-muted">{templateStatusLabel(status)}</span>
          </li>)}
          {!records.length && <li role="presentation">
            <p role="status" className="p-2 text-xs text-muted">{query.trim() ? "No matching templates." : "No eligible templates available."}</p>
          </li>}
        </ul>
        <CampaignDropdownPagination result={result} noun="template" onPage={next => { focusSearch(); turnPage(next); }} />
      </>}
    </div>
  </div>;
}

