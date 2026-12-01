import { Fragment, useDeferredValue, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Check, CheckCheck, ChevronDown, ChevronUp, Paperclip, Send, Smile, X } from "lucide-react";
import { findMessageMatches } from "../messageSearch.js";
import { inboxTimestamp } from "../inboxPresentation.js";
import ConversationHeader from "./ConversationHeader.jsx";
import { awaitingInboxTemplateReply, closedWindowMessage } from "../../../services/inboxModel.js";
import { attachmentError } from "../../../services/inboxActions.js";
import { InboxAttachment, InboxMessageContent } from "./InboxMessageContent.jsx";
import InboxTemplateDrawer from "./InboxTemplateDrawer.jsx";
import Popover from "../../../components/ui/Popover.jsx";
import { compactButton, compactPrimary, quietButton } from "../../../components/ui/controlStyles.js";

const emojis = [0x1f642, 0x1f60a, 0x1f44d, 0x1f64f, 0x1f44b, 0x2705, 0x1f389, 0x2764, 0x1f4e6, 0x1f4de, 0x1f4ac, 0x2728]
  .map(code => String.fromCodePoint(code));
const messageDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });

const ConversationChat = ({ conversation, minutesLeft, onSend, onUpdate, onBack, onDetails, panel, now, settings, actor, workload, cannedReplies = [] }) => {
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const filePicker = useRef(null);
  const [shown, setShown] = useState(50);
  const messageList = useRef(null);
  const composer = useRef(null);
  const atBottom = useRef(true);
  const olderOffset = useRef(null);
  const previous = useRef({ count: 0, panel });
  const [hasNew, setHasNew] = useState(false);
  const [dismissedReply, setDismissedReply] = useState("");
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const replyList = useId();
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [match, setMatch] = useState(0);
  const searchField = useRef(null);
  const beforeSearch = useRef(null);
  const restoreHistory = useRef(null);
  const searchQuery = useDeferredValue(search.trim().toLowerCase());
  const matches = useMemo(() => findMessageMatches(conversation.messages, searchOpen ? searchQuery : ""),
    [conversation.messages, searchOpen, searchQuery]);
  const resultIndex = Math.min(match, Math.max(0, matches.length - 1));
  const result = matches[resultIndex];
  const matchingIds = useMemo(() => new Set(matches.map(item => item.id)), [matches]);
  const repliesPaused = conversation.replyMode === "paused";
  const canTemplate = conversation.status !== "resolved" && !repliesPaused && Boolean(actor.current);
  const windowActive = minutesLeft > 0;
  const canReply = canTemplate && windowActive;
  const waiting = !windowActive && awaitingInboxTemplateReply(conversation.messages, conversation.lastInboundAt);
  const replyOpen = canReply && message.startsWith("/") && !message.includes("\n") && message !== dismissedReply;
  const replyQuery = replyOpen ? message.slice(1).trim().toLowerCase() : "";
  const suggestions = replyOpen ? cannedReplies.filter(item =>
    item.shortcut.toLowerCase().includes(replyQuery) || item.body.toLowerCase().includes(replyQuery)).slice(0, 8) : [];
  const activeSuggestion = Math.min(suggestionIndex, Math.max(0, suggestions.length - 1));

  function updateDraft(value) { setMessage(value); setDismissedReply(""); setSuggestionIndex(0); }
  function pickReply(reply) { updateDraft(reply.body); setDismissedReply(reply.body); composer.current?.focus(); }

  function openSearch() {
    if (!searchOpen) beforeSearch.current = messageList.current?.scrollTop ?? 0;
    setSearchOpen(true);
    requestAnimationFrame(() => searchField.current?.focus({ preventScroll: true }));
  }

  function closeSearch() {
    restoreHistory.current = beforeSearch.current;
    setSearchOpen(false);
    setSearch("");
    setMatch(0);
    requestAnimationFrame(() => composer.current?.focus({ preventScroll: true }));
  }

  function stepSearch(delta) {
    if (matches.length) setMatch((resultIndex + delta + matches.length) % matches.length);
  }

  useLayoutEffect(() => {
    if (searchOpen && result) {
      messageList.current?.querySelector('[data-message-id="' + CSS.escape(result.id) + '"]')
        ?.scrollIntoView({ block: "nearest" });
    } else if (!searchOpen && restoreHistory.current != null) {
      messageList.current.scrollTop = restoreHistory.current;
      restoreHistory.current = null;
    }
  }, [searchOpen, result, searchQuery]);

  useLayoutEffect(() => {
    const field = composer.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = Math.min(field.scrollHeight + 2, 112) + "px";
  }, [message, canReply, panel]);

  useLayoutEffect(() => {
    const list = messageList.current;
    if (!list) return;
    if (!searchOpen && (!previous.current.count || previous.current.panel !== panel ||
      (conversation.messages.length > previous.current.count && atBottom.current))) list.scrollTop = list.scrollHeight;
    previous.current = { count: conversation.messages.length, panel };
  }, [conversation.messages.length, panel, searchOpen]);

  useLayoutEffect(() => {
    if (olderOffset.current == null) return;
    const list = messageList.current;
    list.scrollTop = list.scrollHeight - olderOffset.current;
    olderOffset.current = null;
  }, [shown]);

  function jumpLatest() {
    const list = messageList.current;
    list.scrollTop = list.scrollHeight;
    atBottom.current = true;
    setHasNew(false);
  }

  function trackScroll() {
    const list = messageList.current;
    atBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 32;
    setHasNew(!atBottom.current);
  }

  function insertEmoji(emoji) {
    const field = composer.current;
    const { selectionStart, selectionEnd } = field;
    const next = message.slice(0, selectionStart) + emoji + message.slice(selectionEnd);
    if (next.length > 2000) return;
    setMessage(next);
    requestAnimationFrame(() => {
      field.focus({ preventScroll: true });
      field.setSelectionRange(selectionStart + emoji.length, selectionStart + emoji.length);
    });
  }

  function composerKeys(event) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (replyOpen) {
      if (event.key === "Escape") { event.preventDefault(); setDismissedReply(message); return; }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (suggestions.length) setSuggestionIndex((activeSuggestion + (event.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        if (suggestions[activeSuggestion]) pickReply(suggestions[activeSuggestion]);
        return;
      }
    }
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    event.currentTarget.form.requestSubmit();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current || !canReply || (!message.trim() && !attachment)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await onSend(message.trim(), attachment);
      jumpLatest();
      setMessage("");
      setAttachment(null);
      if (filePicker.current) filePicker.current.value = "";
    } catch (cause) { setError(cause.message); }
    finally { pending.current = false; setBusy(false); }
  }

  function selectAttachment(event) {
    const file = event.target.files[0];
    const problem = attachmentError(file);
    setError(problem);
    if (problem) event.target.value = "";
    else setAttachment(file ?? null);
  }

  const searchOffset = result ? Math.max(0, result.index - 25) : 0;
  const visibleMessages = searchOpen && result ? conversation.messages.slice(searchOffset, searchOffset + 50) : conversation.messages.slice(-shown);
  return (
    <section aria-label="Message history and composer" className="flex min-h-0 min-w-0 flex-col panel-surface">
      <ConversationHeader conversation={conversation} minutesLeft={minutesLeft} onUpdate={onUpdate} onBack={onBack} onDetails={onDetails} actor={actor} workload={workload} onSearch={openSearch} />

      {searchOpen && <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-700 bg-panel p-1.5">
        <input ref={searchField} type="search" aria-label="Search messages" value={search} placeholder="Search messages"
          className="min-w-24 flex-1 rounded border border-slate-700 bg-field px-2 py-1.5 text-xs"
          onChange={event => { setSearch(event.target.value); setMatch(0); }}
          onKeyDown={event => {
            if (event.key === "Escape") closeSearch();
            if (event.key === "Enter") { event.preventDefault(); stepSearch(event.shiftKey ? -1 : 1); }
          }} />
        <span role="status" className="whitespace-nowrap text-xs tabular-nums text-muted">
          {matches.length ? `${resultIndex + 1} of ${matches.length}` : searchQuery ? "No matches" : ""}
        </span>
        <button type="button" aria-label="Previous match" disabled={!matches.length} className={quietButton} onClick={() => stepSearch(-1)}><ChevronUp size={15} /></button>
        <button type="button" aria-label="Next match" disabled={!matches.length} className={quietButton} onClick={() => stepSearch(1)}><ChevronDown size={15} /></button>
        <button type="button" aria-label="Close message search" className={quietButton} onClick={closeSearch}><X size={15} /></button>
      </div>}
      <div className="relative flex min-h-0 flex-1 flex-col">
      <ol ref={messageList} onScroll={trackScroll} aria-label="Messages" tabIndex={0} className="audience-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain bg-field p-3 focus-visible:-outline-offset-2 sm:p-4">
        {!searchOpen && conversation.messages.length > shown && <li className="mx-auto">
          <button type="button" className={compactButton} onClick={() => { const list = messageList.current; olderOffset.current = list.scrollHeight - list.scrollTop; setShown(value => value + 50); }}>Show older messages</button>
        </li>}
        {visibleMessages.map((message, index) => {
          const { id, from, status } = message;
          const stamp = inboxTimestamp(message, now);
          const date = stamp.dateTime && messageDate.format(new Date(stamp.dateTime));
          const earlier = visibleMessages[index - 1]?.timestamp;
          const separator = date && (!Number.isFinite(earlier) || messageDate.format(new Date(earlier)) !== date);
          const StatusIcon = status === "sent" ? Check : ["delivered", "read"].includes(status) ? CheckCheck : null;
          return (
            <Fragment key={id}>
            {separator && <li className="mx-auto shrink-0 rounded border border-slate-700 bg-panel px-2 py-0.5 text-[11px] text-muted">{date}</li>}
            {from === "system" ? <li data-activity={message.action} className="mx-auto w-fit max-w-full shrink-0 rounded border border-slate-700 bg-panel px-2 py-1 text-center text-[11px] text-muted">
              {message.actorName || "Member"} {message.text} <time dateTime={stamp.dateTime} className="whitespace-nowrap">{stamp.time}</time>
            </li> : <li data-message-id={id} aria-current={result?.id === id ? "true" : undefined}
              className={`max-w-[92%] ${result?.id === id ? "ring-2 ring-primary" : ""} shrink-0 rounded-lg border px-2.5 py-1.5 text-sm leading-relaxed wrap-anywhere sm:max-w-[84%] ${from === "agent" ? "self-end rounded-br-sm border-teal-200/50 bg-teal-50 dark:border-teal-800 dark:bg-teal-950" : "self-start rounded-bl-sm border-slate-700 bg-panel"}`}>
              <InboxMessageContent message={message} organizationId={conversation.organizationId} query={matchingIds.has(id) ? searchQuery : ""} />
              <p className="mt-1 text-xs text-muted">
                {from === "agent" ? "You" : conversation.name} {"\u00b7"} <time dateTime={stamp.dateTime}>
                  {stamp.time}
                </time>
                {from === "agent" && status && (StatusIcon
                  ? <span className={status === "read" ? "ml-1 inline-flex text-primary" : "ml-1 inline-flex text-muted"} aria-label={status} title={status}><StatusIcon size={14} /></span>
                  : <span className={status === "failed" ? "ml-1 text-red-300" : "ml-1 capitalize"}>{status}</span>)}
              </p>
            </li>}
            </Fragment>
          );
        })}
      </ol>
      {hasNew && !searchOpen && <button type="button" aria-label="Scroll to latest messages" title="Scroll to latest messages"
        onClick={jumpLatest} className={quietButton + " absolute right-3 bottom-2 border border-slate-700 bg-panel shadow"}>
        <ArrowDown size={16} aria-hidden="true" />
      </button>}
      </div>

      <form onSubmit={handleSubmit} className={`${canReply ? "grid" : "hidden"} relative shrink-0 gap-1.5 border-t border-slate-700 p-2.5`}>
        {replyOpen && <ul id={replyList} role="listbox" aria-label="Canned replies"
          className="absolute inset-x-2 bottom-full z-10 max-h-40 overflow-y-auto rounded-lg border border-slate-700 bg-panel p-1 shadow-lg">
          {suggestions.map((reply, index) => <li key={reply.id} id={replyList + "-" + index} role="option"
            aria-selected={index === activeSuggestion}>
            <button type="button" className={`flex w-full gap-2 rounded px-2 py-1.5 text-left text-xs ${index === activeSuggestion ? "bg-field" : "hover:bg-field"}`}
              onMouseDown={event => event.preventDefault()} onClick={() => pickReply(reply)}>
              <span className="shrink-0 text-primary">/{reply.shortcut}</span><span className="truncate text-muted">{reply.body}</span>
            </button>
          </li>)}
          {!suggestions.length && <li role="presentation" className="p-2 text-xs text-muted">No canned replies match.</li>}
        </ul>}
        {attachment && <div className="max-h-40 overflow-y-auto">
          <InboxAttachment key={attachment.name + attachment.lastModified} file={attachment} />
          <button type="button" aria-label="Remove attachment" title="Remove attachment" className={quietButton} disabled={busy} onClick={() => {
            setAttachment(null); filePicker.current.value = "";
          }}><X size={15} aria-hidden="true" /></button>
        </div>}
        <div className="flex min-w-0 items-end gap-1 rounded-lg border border-slate-700 bg-field p-1">
          {canReply && <Popover title="Choose emoji" icon={false} className={quietButton + " shrink-0"} label={<Smile size={18} aria-hidden="true" />}>
            {close => <div className="grid grid-cols-6 gap-1">{emojis.map(emoji => <button key={emoji} type="button"
              className={quietButton + " text-lg"} onClick={() => { close(); insertEmoji(emoji); }}>{emoji}</button>)}</div>}
          </Popover>}
          <input ref={filePicker} aria-label="Attach image, video or PDF" type="file" accept="image/jpeg,image/png,video/mp4,video/3gpp,application/pdf"
            disabled={!canReply || busy} onChange={selectAttachment} className="hidden" />
          <button type="button" aria-label="Choose attachment" title="Choose attachment" disabled={!canReply || busy} onClick={() => filePicker.current?.click()}
            className={quietButton + " shrink-0"}><Paperclip size={17} aria-hidden="true" /></button>
          <textarea ref={composer} id="inbox-message" aria-label="Message" disabled={!canReply} rows={1} value={message} maxLength={2000}
            aria-controls={replyOpen ? replyList : undefined}
            aria-activedescendant={replyOpen && suggestions.length ? replyList + "-" + activeSuggestion : undefined}
            onKeyDown={composerKeys} onChange={event => updateDraft(event.target.value)} placeholder="Write a demo reply"
            className="min-h-8 min-w-0 flex-1 resize-none rounded bg-transparent px-1.5 py-1.5 text-sm" />
          {canTemplate && <button type="button" className={quietButton + " shrink-0 text-xs text-primary"} aria-label="Send template" title="Send template"
            onClick={() => setTemplateOpen(true)}>Template</button>}
          <button type="submit" aria-label="Send demo reply" title="Send" disabled={!canReply || busy || (!message.trim() && !attachment)} className={compactPrimary + " shrink-0"}>
            <Send size={15} aria-hidden="true" /><span className="sr-only">Send demo reply</span>
          </button>
        </div>
      </form>
      {error && error !== closedWindowMessage && <p role="alert" className="shrink-0 px-2.5 py-1 text-xs text-red-300">{error}</p>}
      {(!canReply || conversation.replyMode === "ai") && <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-700 px-2.5 py-1.5">
        {!canReply && <div className="min-w-0 text-xs text-muted">
          <p>{repliesPaused ? "Replies are paused for this conversation." : !canTemplate
            ? "Replies are unavailable for this conversation." : closedWindowMessage}</p>
          {waiting && <p role="status" className="mt-0.5">Template sent. Waiting for customer reply.</p>}
        </div>}
        {repliesPaused && <button type="button" className={compactButton} onClick={() => onUpdate({ replyMode: "manual" })}>Resume manual replies</button>}
        {conversation.replyMode === "ai" && <p role="status" className="text-xs text-muted">
          AI Reply selected. Automation is unavailable. You can still reply manually.
        </p>}
        {!canReply && canTemplate && <button type="button" className={compactButton} onClick={() => setTemplateOpen(true)}>Send template</button>}
      </div>}
      {templateOpen && <InboxTemplateDrawer settings={settings} conversation={conversation} onClose={() => setTemplateOpen(false)} />}
    </section>
  );
};

export default ConversationChat;
