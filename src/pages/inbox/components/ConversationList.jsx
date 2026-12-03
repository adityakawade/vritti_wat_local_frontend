import { moveMenuFocus } from "../../../components/ui/optionKeyboard.js";
import { menuCommand, quietButton } from "../../../components/ui/controlStyles.js";
import AgentAssignment from "./AgentAssignment.jsx";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import { ListingMeta } from "../../../components/ui/ListingLayout.jsx";
import Popover from "../../../components/ui/Popover.jsx";
import { inboxSorts } from "../inboxOrdering.js";
import ConversationFilters from "./ConversationFilters.jsx";
import { ArrowDownUp, Check, Clock3, FileText, Image, ListChecks, Paperclip, UserRound, Video } from "lucide-react";
import { inboxTimestamp } from "../inboxPresentation.js";
import ContactAvatar from "./ContactAvatar.jsx";

const mediaIcons = { image: Image, video: Video, document: FileText };
const replyOptions = [["all", "All"], ["replied", "Replied"], ["no-reply", "No reply"]];
const assignmentOptions = [
  { value: "all", label: "All" },
  { value: "me", label: "Mine" },
  { value: "unassigned", label: "Unassigned" },
];

function ConversationSort({ value, onChange, busy }) {
  return <div className="mr-2">
      <Popover title="Sort conversations" onKeyDown={moveMenuFocus} align="end" maxWidth={224} disabled={busy}
        className={quietButton + " min-h-7 gap-1 text-xs whitespace-nowrap hover:text-primary"}
        label={<><ArrowDownUp size={14} aria-hidden="true" />Sort</>}>
        {close => <div role="group" aria-label="Conversation sort order">
          {inboxSorts.map(([id, label]) => <button key={id} type="button" aria-pressed={value === id}
            data-popover-focus={value === id ? "" : undefined}
            className={menuCommand + (value === id ? " bg-field font-semibold text-primary" : "")}
            onClick={() => { close(); if (value !== id) void onChange(id); }}>
            <span className="flex items-center justify-between gap-2">{label}
              {value === id && <Check size={14} className="shrink-0" aria-hidden="true" />}
            </span>
          </button>)}
        </div>}
      </Popover>
      {busy && <span role="status" className="sr-only">Calculating waiting times...</span>}
    </div>;
}

const ConversationList = ({
  conversations, selectedId, onSelect, filters, assignment, onAssignment, now, total, loading, bulk, page, pages, onPage, reply, onReply, sort, onSort, sorting,
}) => (
  <section aria-label="Conversation list" className="@container flex min-h-0 flex-col overflow-hidden panel-surface">
    <div className="grid shrink-0 gap-1.5 px-2 pt-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Conversations</h2>
        <div className="flex items-center gap-1">
          <span role="status" aria-label="Conversation count" className="text-xs tabular-nums text-muted">{total.toLocaleString()}</span>
          {bulk && !bulk.active && <button type="button" aria-label="Select conversations" title="Select conversations"
            className={quietButton + " min-h-6 min-w-6"} onClick={bulk.onToggle}><ListChecks size={15} /></button>}
        </div>
      </div>
      <ConversationFilters {...filters} />
      <div role="group" aria-label="Reply status" className="flex flex-wrap gap-1">
        {replyOptions.map(([value, label]) => <button key={value} type="button" aria-pressed={reply === value}
          onClick={() => onReply(value)} className={`min-h-7 rounded-md border px-2 text-xs font-medium ${reply === value
            ? "border-primary bg-teal-50 text-primary dark:bg-teal-950" : "border-slate-700 text-muted hover:bg-field"}`}>{label}</button>)}
      </div>
    </div>
    <ListingMeta actions={<ConversationSort value={sort} onChange={onSort} busy={sorting} />}>
      <div role="group" aria-label="Assignment filter" className="flex px-2">
        {assignmentOptions.map(({ value, label }) => <button key={value} type="button" aria-pressed={assignment === value}
          onClick={() => onAssignment(value)} className="view-tab">{label}</button>)}
      </div>
    </ListingMeta>
    {bulk?.notice && <p role="status" className="px-2 py-1 text-xs text-primary">{bulk.notice}</p>}
    {bulk?.active && <div className="grid shrink-0 gap-1 border-b border-slate-700 px-2 py-1 text-xs">
      <div className="flex items-center justify-between gap-1">
        <label className="flex items-center gap-1"><input type="checkbox" disabled={bulk.busy || !conversations.length}
          checked={Boolean(conversations.length && bulk.ids.length === conversations.length)} onChange={bulk.onSelectPage} />Select page</label>
        <span role="status">{bulk.ids.length} selected</span>
      </div>
      <div className="flex items-center gap-1">
        <AgentAssignment bulk members={bulk.members} workload={bulk.workload} disabled={!bulk.ids.length || bulk.busy} onChange={bulk.onAssign} />
        <button type="button" disabled={bulk.busy} className={quietButton} onClick={bulk.onToggle}>Cancel</button>
      </div>
      {bulk.reassigned > 0 && <p className="text-muted">{bulk.reassigned} already assigned</p>}
    </div>}

    <ul key={page} aria-label="Conversation results" tabIndex={0}
      className="audience-scrollbar min-h-0 flex-1 empty:hidden divide-y divide-slate-700 overflow-y-auto overscroll-contain focus-visible:-outline-offset-2">
      {conversations.map(({ id, name, unread, preview: lastMessage, minutesLeft, status: conversationStatus, assignmentName, assignedTo }) => {
        const MediaIcon = mediaIcons[lastMessage?.mediaType] ?? Paperclip;
        const stamp = inboxTimestamp(lastMessage, now);
        const windowOpen = minutesLeft > 0;
        const windowStyle = !windowOpen ? "bg-field text-muted" : minutesLeft <= 180
          ? "bg-amber-950 text-amber-200" : "bg-teal-950 text-teal-200";
        const windowLabel = windowOpen ? `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m left`
          : "Window closed";

        return <li key={id} className="flex items-stretch">
          {bulk?.active && <label className="grid shrink-0 place-items-center px-2">
            <input type="checkbox" aria-label={"Select " + name} checked={bulk.ids.includes(id)} disabled={bulk.busy} onChange={() => bulk.onSelect(id)} />
          </label>}
          <button type="button" data-thread aria-pressed={id === selectedId} onClick={() => onSelect(id)}
            className={`flex h-[76px] min-w-0 flex-1 gap-2 border-l-2 px-2 py-2 text-left focus-visible:-outline-offset-2 ${id === selectedId
              ? "border-primary bg-teal-50 dark:bg-teal-950/60" : "border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}>
            <ContactAvatar name={name} compact />
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={`min-w-0 flex-1 truncate text-sm ${unread ? "font-semibold" : "font-medium"}`} title={name}>{name}</span>
                <time dateTime={stamp.dateTime} title={stamp.earlierDate ? stamp.earlierDate + " " + stamp.time : undefined}
                  className={`shrink-0 whitespace-nowrap text-xs tabular-nums ${unread ? "text-primary" : "text-muted"}`}>
                  {stamp.earlierDate || stamp.time}
                </time>
                {unread > 0 && <span aria-label={`${unread} unread`} className="grid size-4 shrink-0 place-items-center rounded-full bg-action text-[10px] font-semibold text-slate-950">{unread}</span>}
              </span>
              <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted">
                {(lastMessage?.attachment || lastMessage?.mediaType) && <MediaIcon size={12} aria-hidden="true" className="shrink-0" />}
                <span className="truncate">{lastMessage?.from === "agent" ? "You: " : ""}{lastMessage?.text || lastMessage?.attachment || (lastMessage?.type === "template" ? "Template message" : lastMessage?.type === "media" ? "Attachment" : lastMessage ? "Unsupported message" : "")}</span>
              </span>
              <span className="mt-1.5 flex min-w-0 items-center gap-x-1.5">
                <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1 py-px text-[11px] font-medium tabular-nums ${windowStyle}`}>
                  <Clock3 size={11} aria-hidden="true" />{windowLabel}
                </span>
                {conversationStatus !== "open" && <span className="shrink-0 capitalize text-[11px] text-muted">{conversationStatus}</span>}
                <span className="inline-flex items-center gap-1 whitespace-nowrap min-w-0 text-[11px] text-muted">
                  <UserRound size={11} className="shrink-0" aria-hidden="true" /><span className="truncate" title={assignmentName}>{assignmentName ?? (assignedTo && assignedTo !== "unassigned" ? "Unavailable member" : "Unassigned")}</span>
                </span>
              </span>
            </span>
          </button>
        </li>;
      })}
    </ul>
    {pages > 1 && <footer aria-label="Conversation pagination" className="pagination-bar justify-end">
      <PageNavigation page={page} pages={pages} onPage={onPage} />
    </footer>}
    {conversations.length === 0 && <p role="status" className="empty-message flex-1">{loading ? "Loading conversations..." : "No conversations match your filters."}</p>}
  </section>
);

export default ConversationList;
