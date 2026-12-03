import { useDeferredValue, useMemo } from "react";
import { useEffect, useRef, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { demoOrganizationId, loadSettings } from "../../services/demoSettings.js";
import { cannedRepliesFor } from "../../services/cannedReplies.js";
import { ensureInboxSeed } from "../../services/demoInbox.js";
import { importLegacyInbox, listInboxThreads, readInboxThread, loadThreadMessages, changeInboxThread, assignInboxThreads, backfillInboxWaiting } from "../../services/inboxStore.js";
import { inboxActor, inboxEvent, campaignReply, canAccessThread, assignedMember, minutesRemaining, nextWindowUpdate } from "../../services/inboxModel.js";
import { syncCompletedInboxCampaigns } from "../../services/inboxCampaignSync.js";
import { sendInboxReply } from "../../services/inboxActions.js";
import { seedInboxMediaExamples } from "../../services/inboxDemoSamples.js";
import { contactPage } from "../contacts/contactQuery.js";
import { readInboxContact } from "../contacts/contactStore.js";
import { phoneMatches, phoneQuery, searchText } from "../../services/searchValues.js";
import { ListingHeading, ListingPage } from "../../components/ui/ListingLayout.jsx";
import ContactDetails from "./components/ContactDetails.jsx";
import ConversationChat from "./components/ConversationChat.jsx";
import ConversationList from "./components/ConversationList.jsx";
import { agentWorkloads, conversationOrder } from "./inboxOrdering.js";
import "./inbox.css";

const statusOptions = ["open", "closing-soon", "pending", "resolved", "closed"];
function InboxWorkspace({ settings, organizationId }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [now, setNow] = useState(Date.now);
  const [conversations, setConversations] = useState([]);
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState("all");
  const [sort, setSort] = useState("latest");
  const [sorting, setSorting] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkIds, setBulkIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNotice, setBulkNotice] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const actor = useMemo(() => inboxActor(settings), [settings]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const assignmentParam = searchParams.get("assignment");
  const assignment = ["me", "unassigned"].includes(assignmentParam) ? assignmentParam : "all";
  const activeOnly = searchParams.get("activity") === "active";
  function setAssignment(value) {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      if (value === "all") next.delete("assignment"); else next.set("assignment", value);
      next.delete("activity");
      return next;
    });
  }
  const [agent, setAgent] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [campaign, setCampaign] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [panel, setPanel] = useState("list");
  const workspace = useRef(null);
  const focusPane = useRef(false);

  function openPanel(next) {
    focusPane.current = window.matchMedia("(width < 64rem)").matches;
    if (next === "list") setDetailsOpen(false);
    setPanel(next);
  }

  useEffect(() => {
    if (!focusPane.current) return;
    focusPane.current = false;
    const selector = panel === "list" ? '[data-inbox-pane="list"] button[aria-pressed="true"][data-thread]'
      : '[data-inbox-pane="' + panel + '"] h2';
    workspace.current?.querySelector(selector)?.focus({ preventScroll: true });
  }, [panel]);

  function showDetails() {
    setDetailsOpen(true);
    requestAnimationFrame(() => workspace.current?.querySelector('[data-inbox-pane="details"] h2')?.focus({ preventScroll: true }));
  }

  function closeDetails() {
    setDetailsOpen(false);
    requestAnimationFrame(() => workspace.current?.querySelector('[aria-label="Conversation actions"]')?.focus({ preventScroll: true }));
  }

  useEffect(() => {
    let active = true;
    let timer;
    async function refresh() {
      try {
        const rows = await listInboxThreads(organizationId);
        if (active) {
          setNow(Date.now());
          setConversations(rows.sort((a, b) => b.updatedAt - a.updatedAt));
          setRevision(value => value + 1);
        }
      } catch {
        if (active) setError("Unable to load conversations.");
      }
    }
    function changed(event) {
      const { organizationId: changedOrg, id } = event.detail;
      if (changedOrg !== organizationId) return;
      if (id) {
        readInboxThread(organizationId, id).then(row => {
          if (!active || !row) return;
          setNow(Date.now());
          setConversations(previous => [...previous.filter(item => item.id !== id), row].sort((a, b) => b.updatedAt - a.updatedAt));
          setRevision(value => value + 1);
        }).catch(() => { if (active) setError("Unable to load the updated conversation."); });
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(refresh, 150);
    }
    async function initialize() {
      try {
        const records = await ensureInboxSeed(settings, organizationId);
        await importLegacyInbox(organizationId, records, settings.members?.find(member => member.status === "Active")?.id);
        await refresh();
        await syncCompletedInboxCampaigns(organizationId);
        await seedInboxMediaExamples(settings, records);
        await refresh();
      } catch {
        if (active) setError("Unable to synchronize some Inbox history. Reopen Inbox to retry.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialize();
    window.addEventListener(inboxEvent, changed);
    return () => { active = false; clearTimeout(timer); window.removeEventListener(inboxEvent, changed); };
  }, [settings, organizationId]);

  const { current: member } = actor;
  const statusParam = searchParams.get("status");
  const status = statusParam === "closed" ? "resolved" : statusOptions.includes(statusParam) ? statusParam : "all";
  const query = searchText(useDeferredValue(search));
  const digits = phoneQuery(query);
  const authorized = useMemo(() => conversations.filter(row => canAccessThread(row, actor)), [conversations, actor]);
  const workload = useMemo(() => agentWorkloads(authorized, actor), [authorized, actor]);
  const campaigns = useMemo(() => [...new Map(authorized.flatMap(item => item.campaigns)
    .map(item => [item.id, item])).values()], [authorized]);
  const filterClock = status === "closing-soon" || sort === "expiring" ? now : 0;
  const visibleConversations = useMemo(() => authorized.filter(conversation => {
    const minutesLeft = status === "closing-soon" ? minutesRemaining(conversation.lastInboundAt, filterClock) : 0;
    if (activeOnly && !["open", "pending"].includes(conversation.status)) return false;
    const matchesStatus = status === "closing-soon"
      ? conversation.status === "open" && minutesLeft > 0 && minutesLeft <= 180
      : status === "all" || conversation.status === status;
    const memberId = assignedMember(conversation, member);
    const matchesAssignment = assignment === "all" || (assignment === "me" ? memberId === member?.id : !memberId);
    const matchesSearch = !query || searchText(conversation.name).includes(query) || phoneMatches(conversation.phone, digits);
    const response = campaignReply(conversation, campaign);
    return matchesStatus && matchesAssignment && (!agent || memberId === agent) && matchesSearch && (!campaign || response) && (reply === "all" || reply === response);
  }).sort(conversationOrder(sort, filterClock)), [authorized, filterClock, activeOnly, status, member, assignment, agent, query, digits, campaign, reply, sort]);
  const selected = visibleConversations.find(({ id }) => id === selectedId) ?? visibleConversations[0];
  const threadId = selected?.id;
  const contactId = selected?.contactId;
  const contactPhone = selected?.phone;

  useEffect(() => {
    if (!threadId) return;
    let active = true;
    async function read() {
      try {
        const [messages, contact] = await Promise.all([
          loadThreadMessages(organizationId, threadId, actor),
          readInboxContact(organizationId, contactId, contactPhone),
        ]);
        if (active) setHistory({ id: threadId, messages, contact });
      } catch { if (active) setError("Unable to load this conversation."); }
    }
    void read();
    return () => { active = false; };
  }, [threadId, contactId, contactPhone, revision, organizationId, actor]);

  async function updateConversation(id, update) {
    try { await changeInboxThread(organizationId, id, actor, update); setError(""); return true; }
    catch (cause) { setError(cause.message); return false; }
  }

  function selectConversation(id) {
    setSelectedId(id);
    openPanel("chat");
    void updateConversation(id, conversation => ({
      ...conversation, messages: conversation.messages.map(message => message.from === "customer" && message.status === "received"
        ? { ...message, status: "read" } : message),
    }));
  }

  function updateHeader(changes) {
    if ("assignedTo" in changes && (!actor.admin ||
      (changes.assignedTo !== "unassigned" && !actor.eligible.some(member => member.id === changes.assignedTo)))) return;
    void updateConversation(selected.id, conversation => ({ ...conversation, ...changes }));
  }

  function movePage(value) { setPage(value); setBulkIds([]); }

  async function changeSort(value) {
    if (value === "waiting") {
      setSorting(true);
      try {
        const rows = await backfillInboxWaiting(organizationId, authorized);
        if (rows) setConversations(rows);
      } catch {
        setError("Unable to calculate waiting times.");
        return;
      } finally { setSorting(false); }
    }
    setSort(value);
    movePage(1);
  }

  const changeStatus = (value) => {
    movePage(1);
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      params.delete("activity");
      if (value === "all") params.delete("status");
      else params.set("status", value);
      return params;
    });
  };

  const current = selected && history?.id === selected.id ? {
    ...selected, messages: history.messages, contact: history.contact,
    name: history.contact?.name || selected.name,
  } : null;
  const minutesLeft = minutesRemaining(selected?.lastInboundAt, now);
  const resultPage = contactPage(visibleConversations, page, 50);
  const displayed = resultPage.records.map(conversation => ({
    ...conversation, minutesLeft: minutesRemaining(conversation.lastInboundAt, now),
    assignmentName: actor.eligible.find(member => member.id === assignedMember(conversation, actor.current))?.name,
  }));

  const nextWindowTick = nextWindowUpdate(now, [
    selected?.lastInboundAt, ...resultPage.records.map(row => row.lastInboundAt),
  ]);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setTimeout(update, Math.max(1, nextWindowTick - Date.now()));
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("pageshow", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("pageshow", update);
    };
  }, [nextWindowTick]);

  const selectedOnPage = displayed.filter(row => bulkIds.includes(row.id));
  const reassigned = selectedOnPage.filter(row => Boolean(assignedMember(row, actor.current))).length;
  function toggleBulk() { setBulkMode(value => !value); setBulkIds([]); setBulkNotice(""); }

  async function assignBulk(memberId) {
    if (bulkBusy || !selectedOnPage.length) return;
    const name = actor.eligible.find(item => item.id === memberId)?.name;
    if (reassigned && !window.confirm(`Assign ${selectedOnPage.length} conversations to ${name}? ${reassigned} already have an agent.`)) return;
    setBulkBusy(true);
    try {
      const updated = await assignInboxThreads(organizationId, selectedOnPage.map(row => row.id), actor, memberId);
      const byId = new Map(updated.map(row => [row.id, row]));
      setConversations(previous => previous.map(row => byId.get(row.id) ?? row));
      setBulkMode(false);
      setBulkIds([]);
      setBulkNotice(`${updated.length} conversations assigned to ${name}.`);
    } catch (cause) { setError(cause.message); }
    finally { setBulkBusy(false); }
  }

  const showList = !selected || panel === "list";

  return (
    <ListingPage scrollable={false} className="inbox-workspace">
      <ListingHeading title="Inbox" />
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div ref={workspace} className="inbox-grid">
        <div data-inbox-pane="list" className={showList ? "inbox-pane flex" : "inbox-pane hidden lg:flex"}>
          <ConversationList
            conversations={displayed}
            total={visibleConversations.length}
            loading={loading}
            page={resultPage.page}
            pages={resultPage.pages}
            onPage={movePage}
            reply={reply}
            onReply={value => { setReply(value); movePage(1); }}
            now={now}
            selectedId={selected?.id}
            onSelect={selectConversation}
            assignment={assignment}
            onAssignment={value => { setAssignment(value); if (value !== "all") setAgent(""); movePage(1); }}
            bulk={actor.admin && {
              active: bulkMode, ids: selectedOnPage.map(row => row.id), reassigned, busy: bulkBusy, notice: bulkNotice,
              workload, members: actor.eligible, onToggle: toggleBulk, onAssign: assignBulk,
              onSelect: id => setBulkIds(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]),
              onSelectPage: () => setBulkIds(selectedOnPage.length === displayed.length ? [] : displayed.map(row => row.id)),
            }}
            sort={sort}
            onSort={changeSort}
            sorting={sorting}
            filters={{
              search, onSearch: value => { setSearch(value); movePage(1); },
              status, onStatus: changeStatus, agents: actor.eligible, agent,
              onAgent: value => { setAgent(value); if (value) setAssignment("all"); movePage(1); },
              campaign, campaigns, onCampaign: value => { setCampaign(value); movePage(1); },
              onReset: () => { setAgent(""); setCampaign(""); changeStatus("all"); },
            }}
          />
        </div>

        {selected ? (
          <div className={`inbox-thread ${panel === "chat" ? "grid" : "hidden lg:grid"}`} data-details-open={detailsOpen && Boolean(current)}>
            <div data-inbox-pane="chat" className="inbox-pane flex">
              {current ? <ConversationChat
                key={"chat:" + selected.id}
                conversation={current}
                minutesLeft={minutesLeft}
                panel={panel}
                now={now}
                onSend={(text, file) => sendInboxReply(settings, current, text, file)}
                settings={settings}
                actor={actor}
                workload={workload}
                cannedReplies={cannedRepliesFor(settings, organizationId)}
                onUpdate={updateHeader}
                onBack={() => openPanel("list")}
                onDetails={showDetails}
              /> : <p role="status" className="panel-surface empty-message">Loading messages...</p>}
            </div>
            <div data-inbox-pane="details" className="inbox-details-track" inert={!detailsOpen} aria-hidden={!detailsOpen}
              onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) closeDetails(); }}>
              {current && <ContactDetails
                key={"contact:" + selected.id}
                conversation={current}
                settings={settings}
                actor={actor}
                onContactChange={contact => setHistory(previous => previous?.id === threadId ? { ...previous, contact } : previous)}
                onBack={closeDetails}
                onAddNote={(note) => updateConversation(selected.id, (conversation) => ({
                  ...conversation,
                  notes: [...conversation.notes, { id: crypto.randomUUID(), text: note, authorId: actor.current.id, author: actor.current.name, timestamp: Date.now(), contactId: selected.contactId }],
                }))}
              />}
            </div>
          </div>
        ) : (
          <p className="hidden panel-surface empty-message lg:grid lg:place-items-center">
            Select a conversation to view its messages.
          </p>
        )}
      </div>
    </ListingPage>
  );
}

export default function InboxPage() {
  const { settings } = useOutletContext() ?? {};
  const organizationId = settings?.organizationId ?? demoOrganizationId;
  const [fallback] = useState(loadSettings);
  return <InboxWorkspace key={organizationId} settings={settings ?? fallback} organizationId={organizationId} />;
}
