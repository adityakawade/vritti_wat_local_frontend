import { useEffect, useRef } from "react";
import { menuCommand as command, quietButton as quiet } from "../../../components/ui/controlStyles.js";
import { MoreHorizontal } from "lucide-react";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import ContactPopover from "./ContactPopover.jsx";
import { consentLabels } from "../contactData.js";

const cell = "text-left";
const status = {
  opted_in: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
  opted_out: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300",
  unknown: "bg-gray-100 text-gray-700 dark:bg-slate-700 dark:text-slate-200",
};
const count = value => value.toLocaleString();

export function Checkbox({ label, mixed, ...props }) {
  const input = useRef(null);
  useEffect(() => { input.current.indeterminate = Boolean(mixed); }, [mixed]);
  return <input ref={input} type="checkbox" aria-label={label} aria-checked={mixed ? "mixed" : undefined} {...props}
    className="size-3.5 cursor-pointer align-middle accent-teal-700 dark:accent-teal-300" />;
}

export function ContactTags({ tags, name }) {
  if (!tags.length) return <span className="text-muted">—</span>;
  return <div className="flex min-w-0 items-center gap-1">
    {tags.slice(0, 2).map(tag => <span key={tag} title={tag} className="min-w-0 truncate rounded border border-slate-700 bg-field px-1.5 py-0.5 text-muted">{tag}</span>)}
    {tags.length > 2 && <ContactPopover label={`+${tags.length - 2} more`} title={`Show all tags for ${name}`} icon={false}
      className="shrink-0 rounded px-1.5 py-1 text-primary hover:underline">
      {(_, open) => open && <ul aria-label="Assigned tags" className="audience-scrollbar max-h-44 space-y-1 overflow-y-auto">{tags.map(tag => <li className="wrap-anywhere px-1 py-0.5" key={tag}>{tag}</li>)}</ul>}
    </ContactPopover>}
  </div>;
}

function ContactRow({ contact, selected, onSelect, onEdit, onExport, onCopy, onArchive }) {
  const name = contact.name || "Unnamed contact";
  const consent = Object.hasOwn(consentLabels, contact.consent) ? contact.consent : "unknown";
  return <tr aria-selected={selected} className={selected ? "bg-field" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}>
    <td className={cell + " text-center"}><Checkbox label={`Select ${name} ${contact.phone}`} checked={selected} onChange={onSelect} /></td>
    <th scope="row" className={cell + " font-semibold"}><button type="button" title={name} className="block max-w-full truncate rounded text-left text-primary hover:underline"
      onClick={() => onEdit(contact)}>{name}</button></th>
    <td className={cell + " whitespace-nowrap tabular-nums"}>{contact.phone}</td>
    <td className={cell}><span className={`status-badge whitespace-nowrap ${status[consent]}`}>{consentLabels[consent]}</span></td>
    <td className={cell}><ContactTags tags={contact.tags} name={name} /></td>
    <td className={cell + " text-center"}>
      <ContactPopover label={<MoreHorizontal size={16} aria-hidden="true" />} title={`Actions for ${name}`} icon={false} className={quiet}>
        {close => <>
          <button type="button" className={command} onClick={() => { close(); onEdit(contact); }}>Edit contact</button>
          <button type="button" className={command} onClick={() => { close(); onCopy(contact.phone); }}>Copy phone number</button>
          <button type="button" className={command} onClick={() => { close(); onExport([contact]); }}>Export contact</button>
          <button type="button" className={command} onClick={() => { close(); onArchive(contact); }}>Archive contact</button>
        </>}
      </ContactPopover>
    </td>
  </tr>;
}

export default function ContactsTable({ page, size, selected, onSelect, onPageSelect, onEdit, onExport, onCopy, onArchive, onPage, onSize, scroll, filteredActive, empty, loading, error, onRetry }) {
  const selectedCount = page.records.reduce((sum, contact) => sum + Number(selected.has(contact.id)), 0);
  const allSelected = selectedCount > 0 && selectedCount === page.records.length;
  return <div className="flex min-h-0 flex-1 flex-col panel-surface">
    <div ref={scroll} data-contact-results role="region" aria-label="Contact results" aria-busy={loading} tabIndex={0} className="min-h-0 flex-1 overflow-auto overscroll-contain">
      <table className="data-table min-w-175 table-fixed">
        <caption className="sr-only">Contacts</caption>
        <colgroup>{[32, null, 146, 96, 220, 64].map((width, index) => <col key={index} style={width ? { width } : undefined} />)}</colgroup>
        <thead className="sticky top-0 z-10 bg-field">
          <tr>
            <th scope="col" className="text-center"><Checkbox label="Select all contacts on this page"
              disabled={!page.records.length} checked={allSelected} mixed={selectedCount > 0 && !allSelected} onChange={() => onPageSelect(!allSelected)} /></th>
            {["Name", "Phone", "Opt-in", "Tags", "Actions"].map(label => <th key={label} scope="col" className="text-left">{label}</th>)}
          </tr>
        </thead>
        <tbody>{page.records.map(contact => <ContactRow key={contact.id} contact={contact} selected={selected.has(contact.id)}
          onSelect={() => onSelect(contact.id)} onEdit={onEdit} onExport={onExport} onCopy={onCopy} onArchive={onArchive} />)}</tbody>
      </table>
      {!page.records.length && <p role={error ? "alert" : "status"} className="empty-message">
        {empty} {error && <button type="button" className="text-primary underline" onClick={onRetry}>Retry</button>}
      </p>}
    </div>
    <footer aria-label="Contacts pagination" className="pagination-bar">
      <span role="status">{filteredActive ? `Showing ${count(page.from)}–${count(page.to)}` : ""}</span>
      <div className="flex flex-wrap items-center gap-1">
        <select aria-label="Contacts per page" value={size} onChange={event => onSize(Number(event.target.value))}
          className="h-8 rounded-md border border-slate-600 bg-field px-2">
          {[25, 50, 100].map(value => <option key={value} value={value}>{value} / page</option>)}
        </select>
        <PageNavigation page={page.page} pages={page.pages} onPage={onPage} />
      </div>
    </footer>
  </div>;
}
