import { archiveFeedback } from "../../services/archiveModel.js";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useLocation, useOutletContext, useSearchParams } from "react-router-dom";
import ArchiveConfirmation from "../archive/ArchiveConfirmation.jsx";
import { Plus } from "lucide-react";
import { Modal } from "../../components/ui/Modal.jsx";
import SearchInput from "../../components/ui/SearchInput.jsx";
import PageNavigation from "../../components/ui/PageNavigation.jsx";
import { RelationshipFilter, RelationshipLinks } from "../../components/ui/RelationshipLinks.jsx";
import { ListingHeading, ListingMeta, ListingPage } from "../../components/ui/ListingLayout.jsx";
import useDebouncedSearch from "../../components/ui/useDebouncedSearch.js";
import { button, compactPrimary, menuCommand, primary, quietButton } from "../../components/ui/controlStyles.js";
import { loadSegments } from "../../services/demoSegments.js";
import { campaignsForOrganization, loadCampaigns } from "../../services/demoCampaigns.js";
import { buildTagCampaignRelationships } from "../../services/tagCampaignRelationships.js";
import usePersistedCampaigns from "../../services/usePersistedCampaigns.js";
import CampaignStatus from "../campaigns/components/CampaignStatus.jsx";
import ContactEditor from "./components/ContactEditor.jsx";
import ContactImport from "./components/ContactImport.jsx";
import ContactsTable, { Checkbox } from "./components/ContactsTable.jsx";
import ContactsToolbar, { ContactListActions } from "./components/ContactsToolbar.jsx";
import TagSelector from "./components/TagSelector.jsx";
import ContactPopover from "./components/ContactPopover.jsx";
import TagEditor from "./components/TagEditor.jsx";
import { exportContacts } from "./contactCsv.js";
import SegmentsPanel from "./SegmentsPanel.jsx";
import { normalizePhone } from "./contactData.js";
import { readContactData } from "./contactStore.js";
import { getImportJob, isImportRunning, showImport, subscribeImportJob } from "./contactImportJob.js";
import { searchText } from "../../services/searchValues.js";
import { contactPage, defaultFilters, queryContacts, tagCatalog } from "./contactQuery.js";
import { contactSearchIntent, emptyContactMetadata, fetchContactMetadata, matchingContacts, readContactMetadata, saveContactChanges, saveTagChange, searchContactPage } from "./contactRepository.js";
import { tagResults, tagSorts } from "./tagModel.js";
import "./contacts.css";

const tabs = ["Contacts", "Tags", "Segments"];
const emptyContact = { name: "", phone: "", consent: "unknown", tags: [] };
const emptyPage = contactPage([], 1, 50);

function BulkTags({ mode, count, tags, onApply, onClose }) {
  const [value, setValue] = useState([]);
  const [error, setError] = useState("");
  const remove = mode === "remove";
  const title = remove ? "Remove tags" : "Assign tags";
  return <Modal title={title} onClose={onClose} footer={<div className="flex justify-end gap-2">
    <button type="button" className={button} onClick={onClose}>Cancel</button>
    <button type="button" className={primary + " disabled:opacity-50"} disabled={!value.length} onClick={async () => setError(await onApply(value) ?? "")}>
      {remove ? "Confirm removal" : "Assign tags"}
    </button>
  </div>}>
    <p className="mb-3 text-sm">{remove ? "Remove the chosen tags from" : "Add the chosen tags to"} {count.toLocaleString()} selected contacts.</p>
    <TagSelector tags={tags} value={value} onChange={setValue} allowCreate={!remove} />
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
  </Modal>;
}

function ContactsWorkspace({ action, routeKey, importedTag, linkedTagId, requestedTab, campaignFilter }) {
  const { settings } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const [metadata, setMetadata] = useState(() => readContactMetadata(settings.organizationId));
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [response, setResponse] = useState(null);
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState(!linkedTagId && !action && requestedTab === "segments" ? "Segments" : requestedTab === "tags" && !linkedTagId && !action ? "Tags" : "Contacts");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(() => importedTag ? { ...defaultFilters, tags: [importedTag] } : defaultFilters);
  const [tagSearch, setTagSearch] = useState("");
  const [tagPage, setTagPage] = useState(1);
  const [segmentEditor, setSegmentEditor] = useState(null);
  const [tagSelection, setTagSelection] = useState(() => ({ organizationId: settings.organizationId, ids: new Set() }));
  const [tagSort, setTagSort] = useState("name");
  const [tagEditor, setTagEditor] = useState(null);
  const [tagDelete, setTagDelete] = useState(null);
  const [tagError, setTagError] = useState("");
  const [deletingTag, setDeletingTag] = useState(false);
  const [revealedTag, setRevealedTag] = useState(null);
  const [showOutsideSearch, setShowOutsideSearch] = useState(false);
  const deletePending = useRef(false);
  const addTagButton = useRef(null);
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(50);
  const [selected, setSelected] = useState(() => new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [editor, setEditor] = useState(action === "add" ? emptyContact : null);
  const [importing, setImporting] = useState(() => action === "import" && !getImportJob());
  const [bulk, setBulk] = useState("");
  const [notice, setNotice] = useState("");
  const [archiveTargets, setArchiveTargets] = useState(null);
  const scroll = useRef(null);
  const tagScroll = useRef(null);
  const handledRoute = useRef(linkedTagId ? null : routeKey);
  const { tags, total, countries, hasDates, tagCounts, tagGroups } = metadata ?? emptyContactMetadata;
  const linkedTagName = linkedTagId ? metadata?.tagGroups.find(tag => tag.id === linkedTagId)?.name : undefined;
  const metadataReady = Boolean(metadata);
  const persisted = usePersistedCampaigns(tab === "Tags");
  const relationships = useMemo(() => buildTagCampaignRelationships(tab === "Tags" ? persisted : null, tab === "Tags" ? metadata : null, settings.organizationId),
    [tab, persisted, metadata, settings.organizationId]);
  const selectedCampaign = relationships.campaignOptions.get(campaignFilter);
  const relatedTagIds = useMemo(() => selectedCampaign
    ? new Set(relationships.byCampaign.get(selectedCampaign.id)?.map(({ id }) => id)) : null, [selectedCampaign, relationships.byCampaign]);
  const tagQuery = useDebouncedSearch(searchText(tagSearch));
  const matchingTags = useMemo(() => tab === "Tags"
    ? tagResults(relatedTagIds ? tagGroups.filter(({ id }) => relatedTagIds.has(id)) : tagGroups, tagCounts, tagQuery, tagSort) : null,
  [tab, tagGroups, tagCounts, tagQuery, tagSort, relatedTagIds]);
  const visibleTags = matchingTags && contactPage(matchingTags, tagPage, 50);
  const recentTag = revealedTag && tagGroups.find(tag => tag.id === revealedTag);
  const outsideSearch = recentTag && !searchText(recentTag.name).includes(tagQuery);
  const pinnedTag = recentTag && (!relatedTagIds || relatedTagIds.has(recentTag.id)) && (!outsideSearch || showOutsideSearch) ? recentTag : null;
  const tagRows = pinnedTag && visibleTags ? [pinnedTag, ...visibleTags.records.filter(tag => tag.id !== pinnedTag.id)] : visibleTags?.records;
  const selectedTags = useMemo(() => tagSelection.organizationId === settings.organizationId
    ? tagGroups.filter(tag => tagSelection.ids.has(tag.id)) : [], [settings.organizationId, tagGroups, tagSelection]);
  const selectedTagIds = new Set(selectedTags.map(tag => tag.id));
  const displayedSelected = tagRows?.filter(tag => selectedTagIds.has(tag.id)).length ?? 0;
  const allDisplayedSelected = displayedSelected > 0 && displayedSelected === tagRows.length;
  const hiddenSelected = tab === "Tags" && (tagQuery || relatedTagIds)
    ? selectedTags.filter(tag => tag.id !== pinnedTag?.id &&
      ((relatedTagIds && !relatedTagIds.has(tag.id)) || !searchText(tag.name).includes(tagQuery))).length : 0;
  const intent = contactSearchIntent(search, filters);
  const waiting = Boolean(intent.active && intent.query && intent.query !== debouncedQuery);
  const ready = tab === "Contacts" && intent.active && !waiting;
  const criteria = useMemo(() => ({ query: intent.query, filters, sort, page, size }), [intent.query, filters, sort, page, size]);

  useEffect(() => {
    if (!intent.query) return;
    const timer = setTimeout(() => setDebouncedQuery(intent.query), 300);
    return () => clearTimeout(timer);
  }, [intent.query]);

  useEffect(() => {
    const timer = setTimeout(() => setTagSelection(current => {
      if (current.organizationId !== settings.organizationId) return { organizationId: settings.organizationId, ids: new Set() };
      if (!metadata || !current.ids.size) return current;
      const available = new Set(metadata.tagGroups.map(tag => tag.id));
      const ids = new Set([...current.ids].filter(id => available.has(id)));
      return ids.size === current.ids.size ? current : { ...current, ids };
    }), 0);
    return () => clearTimeout(timer);
  }, [metadata, settings.organizationId]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchContactPage(criteria, { signal: controller.signal }).then(result => {
        if (cancelled) return;
        if (result.metadata) setMetadata(result.metadata);
        setResponse({ criteria, revision, result });
      }, () => {
        if (!cancelled) setResponse({ criteria, revision, error: true });
      });
    }, 0);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer); };
  }, [criteria, ready, revision]);

  useEffect(() => {
    let cancelled = false;
    let processed = 0;
    const unsubscribe = subscribeImportJob(() => {
      const job = getImportJob();
      if (!job) { processed = 0; return; }
      if (job.organizationId !== settings.organizationId || isImportRunning(job) || !job.linked || processed === job.linked) return;
      processed = job.linked;
      void fetchContactMetadata(settings.organizationId).then(next => {
        if (!cancelled) { setMetadata(next); setRevision(value => value + 1); }
      }, () => { if (!cancelled) setNotice("Unable to refresh contact filters."); });
    });
    return () => { cancelled = true; unsubscribe(); };
  }, [settings.organizationId]);

  const current = ready && response?.criteria === criteria && response.revision === revision ? response : null;
  const results = current?.result ?? emptyPage;
  const loading = intent.active && !current;
  const selectionCount = current?.result ? (allMatching ? Math.max(0, results.total - selected.size) : selected.size) : 0;
  const pageSelection = allMatching ? new Set(results.records.filter(({ id }) => !selected.has(id)).map(({ id }) => id)) : selected;
  const campaignTag = filters.tags.length === 1 && tagGroups.some(group => group.name === filters.tags[0] && group.count) ? filters.tags[0] : "";
  const empty = current?.error ? "Unable to retrieve contacts." : loading ? "Searching contacts..." :
    intent.invalidDates ? "Choose a valid date range." : intent.tooShort ? "Enter at least two letters or digits to search." :
      intent.active ? "No matching contacts." : metadata?.total === 0 ? "No contacts yet." : "Search by name, phone number or apply a filter to find contacts.";

  useEffect(() => {
    if ((!metadataReady && linkedTagId) || handledRoute.current === routeKey) return;
    const request = setTimeout(() => {
      handledRoute.current = routeKey;
      if (requestedTab === "tags" && !linkedTagId && !importedTag) {
        setTab("Tags"); setTagPage(1); setRevealedTag(null);
      }
      if (requestedTab === "segments" && !linkedTagId && !importedTag) setTab("Segments");
      const tag = linkedTagId ? linkedTagName : importedTag;
      if (tag) {
        setTab("Contacts"); setSearch(""); setFilters({ ...defaultFilters, tags: [tag] });
        setPage(1); setSelected(new Set()); setAllMatching(false);
      }
      if (linkedTagId && !linkedTagName) {
        setTab("Contacts"); setSearch(""); setFilters(defaultFilters); setNotice("This tag is unavailable.");
      }
      if (action !== "add" && action !== "import") return;
      setTab("Contacts");
      setEditor(action === "add" ? emptyContact : null);
      if (action === "import" && getImportJob()) showImport(true);
      else setImporting(action === "import");
    }, 0);
    return () => clearTimeout(request);
  }, [action, routeKey, importedTag, linkedTagId, requestedTab, linkedTagName, metadataReady]);

  useEffect(() => {
    if (!linkedTagId && requestedTab !== "tags" && requestedTab !== "segments") return;
    let active = true;
    void fetchContactMetadata(settings.organizationId).then(next => {
      if (active) setMetadata(next);
    }, () => { if (active) setNotice("Unable to load contact filters."); });
    return () => { active = false; };
  }, [linkedTagId, requestedTab, settings.organizationId]);

  useEffect(() => {
    if (tab !== "Tags" || !campaignFilter || selectedCampaign || !relationships.campaignsAvailable) return;
    const next = new URLSearchParams(params);
    next.delete("campaign");
    setParams(next, { replace: true });
  }, [tab, campaignFilter, selectedCampaign, relationships.campaignsAvailable, params, setParams]);

  function filterTagsByCampaign(id) {
    const next = new URLSearchParams(params);
    for (const key of ["tag", "tagId", "action"]) next.delete(key);
    next.set("tab", "tags");
    if (id) next.set("campaign", id);
    else next.delete("campaign");
    setParams(next);
    setRevealedTag(null);
    changeTagPage(1);
  }

  function clearSelection() {
    setSelected(new Set());
    setAllMatching(false);
  }
  function resetPage() {
    setPage(1);
    clearSelection();
    if (scroll.current) scroll.current.scrollTop = 0;
  }
  function changeFilters(next) { setFilters(next); resetPage(); }
  function changePage(next) {
    setPage(next);
    if (!allMatching) clearSelection();
    if (scroll.current) scroll.current.scrollTop = 0;
  }
  function changeTagPage(next) {
    setTagPage(next);
    if (tagScroll.current) tagScroll.current.scrollTop = 0;
  }
  function selectTags(rows, checked) {
    setTagSelection(current => {
      const ids = new Set(current.organizationId === settings.organizationId ? current.ids : []);
      for (const tag of rows) {
        if (checked) ids.add(tag.id);
        else ids.delete(tag.id);
      }
      return { organizationId: settings.organizationId, ids };
    });
  }
  function selectIds(ids, add) {
    setSelected(current => {
      const next = new Set(current);
      for (const id of ids) {
        const chosen = allMatching ? !next.has(id) : next.has(id);
        if ((add ?? !chosen) !== allMatching) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }
  async function refreshMetadata() {
    try {
      const next = await fetchContactMetadata(settings.organizationId);
      setMetadata(next);
      return next;
    } catch {
      setNotice("Unable to load contact filters.");
      return null;
    }
  }
  const refreshSegmentMetadata = useEffectEvent(() => { void refreshMetadata(); });
  useEffect(() => {
    if (tab !== "Segments") return;
    const refresh = () => refreshSegmentMetadata();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [tab]);

  function openEditor() {
    refreshMetadata();
    setEditor({ ...emptyContact, tags: filters.tags });
  }
  function openImport() {
    if (getImportJob()) { showImport(true); return; }
    refreshMetadata();
    setImporting(true);
  }
  async function persist(next, message, changedContacts) {
    setMetadata(await saveContactChanges(next, changedContacts));
    setRevision(value => value + 1);
    setNotice(message);
  }
  async function saveContact(values) {
    const phone = normalizePhone(values.phone);
    if (!phone) return { message: "Enter a valid phone number with a country code." };
    try {
      const data = await readContactData();
      const current = editor.id && data.contacts.find(contact => contact.id === editor.id);
      if (editor.id && JSON.stringify(current) !== JSON.stringify(editor)) {
        return { message: "This contact changed while you were editing. Reopen it to review the latest details.", existing: current };
      }
      const existing = data.contacts.find(contact => contact.id !== editor.id && normalizePhone(contact.phone) === phone);
      if (existing) return { message: "A contact with this phone number already exists.", existing };
      const catalog = tagCatalog(data.tags);
      const contact = {
        ...values, name: values.name.trim(), phone, tags: [...new Set(values.tags.map(catalog.resolve).filter(Boolean))],
        id: editor.id ?? crypto.randomUUID(),
        ...(editor.id ? {} : { createdAt: Date.now() }),
      };
      const updated = editor.id ? data.contacts.map(item => item.id === editor.id ? contact : item) : [contact, ...data.contacts];
      const matches = queryContacts([contact], criteria.query, filters, sort).length > 0;
      const label = contact.name || contact.phone;
      const feedback = !intent.active
        ? `Contact saved. Search for ${label} to find it.`
        : matches ? `Contact saved · ${label}` : `Contact saved · ${label} is outside the current search or filters.`;
      await persist({ ...data, contacts: updated, tags: catalog.values() }, feedback, [contact]);
      setEditor(null);
      if (editor.id && !matches) {
        setSelected(current => { const next = new Set(current); next.delete(contact.id); return next; });
      }
    } catch (error) {
      return { message: error.message };
    }
  }
  async function mutateTags(originals, name) {
    if (isImportRunning(getImportJob())) throw Error("Wait for the contact import to finish, then try again.");
    const next = await saveTagChange({ originals, original: originals[0], name });
    setMetadata(next);
    setRevision(value => value + 1);
    const names = new Set(originals.map(tag => tag.name));
    if (filters.tags.some(tag => names.has(tag))) {
      changeFilters({ ...filters, tags: filters.tags.flatMap(tag => !names.has(tag) ? [tag] : name ? [name] : []) });
    }
    return next;
  }
  async function saveTag(name) {
    const original = tagEditor.original;
    const next = await mutateTags(original ? [original] : [], name);
    setRevealedTag(next.tagGroups.find(tag => tag.name === name).id);
    setShowOutsideSearch(false);
    setNotice(`${original ? "Tag renamed" : "Tag added"} · ${name}`);
    if (tagScroll.current) tagScroll.current.scrollTop = 0;
    setTagEditor(null);
  }
  function confirmTagDelete(targets, bulk = false) {
    const ids = new Set(targets.map(tag => tag.id));
    const affected = new Set(loadSegments(settings.organizationId)
      .filter(segment => segment.type === "dynamic" && segment.tagIds?.some(id => ids.has(id)))
      .map(segment => segment.id));
    const drafts = campaignsForOrganization(loadCampaigns(), settings.organizationId)
      .filter(({ status, audienceSelection }) => status === "draft" && (audienceSelection?.tagIds?.some(id => ids.has(id)) ||
        audienceSelection?.segmentIds?.some(id => affected.has(id)))).length;
    setTagError("");
    setTagDelete({ targets, drafts, bulk });
  }
  async function deleteTag() {
    if (deletePending.current) return;
    deletePending.current = true;
    setDeletingTag(true);
    setTagError("");
    try {
      const { targets, bulk } = tagDelete;
      await mutateTags(targets, null);
      selectTags(targets, false);
      if (targets.some(tag => tag.id === revealedTag)) setRevealedTag(null);
      setNotice(bulk ? `${targets.length.toLocaleString()} ${targets.length === 1 ? "tag" : "tags"} deleted.` : `Tag deleted · ${targets[0].name}`);
      setTagDelete(null);
      requestAnimationFrame(() => addTagButton.current?.focus({ preventScroll: true }));
    } catch (error) {
      setTagError(error.message);
    } finally {
      deletePending.current = false;
      setDeletingTag(false);
    }
  }
  function resolveSelected(data) {
    if (allMatching) return matchingContacts(criteria, data).filter(({ id }) => !selected.has(id));
    return matchingContacts(criteria, { contacts: data.contacts.filter(({ id }) => selected.has(id)) });
  }
  async function archiveSelection() {
    const organizationId = settings.organizationId;
    try {
      const data = allMatching ? await readContactData(organizationId) : null;
      const targets = allMatching ? resolveSelected(data).map(({ id }) => ({ id })) : [...selected].map(id => ({ id }));
      if (targets.length !== selectionCount || (allMatching && data.version !== results.version)) {
        setNotice("The matching contacts changed. Refresh your selection and try again.");
        return;
      }
      if (targets.length) setArchiveTargets(targets);
    } catch {
      setNotice("The selected contacts could not be loaded.");
    }
  }
  async function finishArchive(result) {
    setArchiveTargets(null);
    clearSelection();
    setNotice(archiveFeedback(result, false));
    setRevision(value => value + 1);
    await refreshMetadata();
  }
  async function applyBulk(values) {
    try {
      const data = await readContactData();
      const targets = new Set(resolveSelected(data).map(contact => contact.id));
      const catalog = tagCatalog(data.tags);
      const changes = new Set(values.map(catalog.resolve).filter(Boolean));
      const changed = [];
      const updated = data.contacts.map(contact => {
        if (!targets.has(contact.id)) return contact;
        const assigned = bulk === "remove" ? contact.tags.filter(tag => !changes.has(tag)) : [...new Set([...contact.tags, ...changes])];
        if (assigned.length === contact.tags.length) return contact;
        const next = { ...contact, tags: assigned };
        changed.push(next);
        return next;
      });
      await persist({ ...data, contacts: updated, tags: catalog.values() }, `Updated tags on ${changed.length.toLocaleString()} contacts.`, changed);
      setBulk("");
      clearSelection();
    } catch (error) {
      return error.message;
    }
  }
  async function copyPhone(phone) {
    try { await navigator.clipboard.writeText(phone); setNotice("Phone number copied."); }
    catch { setNotice("Could not copy the phone number."); }
  }
  async function exportScope(scope) {
    try {
      const data = await readContactData();
      exportContacts(scope === "all" ? data.contacts.filter(contact => !contact.archivedAt) : scope === "filtered" ? matchingContacts(criteria, data) : resolveSelected(data));
    } catch {
      setNotice("Unable to export contacts.");
    }
  }

  const contactCount = current?.result
    ? `${results.total.toLocaleString()} contacts${total === null ? "" : ` · ${total.toLocaleString()} total`}`
    : total === null ? null : `${total.toLocaleString()} contacts`;
  const addAction = tab === "Contacts"
    ? <button type="button" className={compactPrimary} onClick={openEditor}><Plus size={16} aria-hidden="true" />Add contact</button>
    : tab === "Tags" ? <button ref={addTagButton} type="button" className={compactPrimary}
      onClick={() => setTagEditor({})}><Plus size={16} aria-hidden="true" />Add tag</button> : <button type="button" className={compactPrimary} onClick={() => setSegmentEditor({})}>
        <Plus size={16} aria-hidden="true" />New Segment</button>;

  return <ListingPage scrollable={tab === "Contacts"} className={tab === "Contacts" ? "contacts-workspace" : "contacts-workspace tags-workspace"}>
    <ListingHeading title={tab === "Segments" ? "Segments" : "Contacts"} action={addAction} />
    {tab === "Contacts" && <ContactsToolbar tags={tags} filters={filters} onFilter={changeFilters} search={search}
      onSearch={value => { if (!value.trim()) setDebouncedQuery(""); setSearch(value); resetPage(); }} sort={sort} onSort={value => { setSort(value); resetPage(); }}
      countries={countries} hasDates={hasDates} onOpenFilters={refreshMetadata}
      onImport={openImport} selected={selectionCount} filtered={results.total ?? 0} total={total} onExport={exportScope} />}
    {tab === "Tags" && <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      <SearchInput label="Search tags" placeholder="Search tags" value={tagSearch} className="w-full sm:w-76"
        onChange={value => { setTagSearch(value); setRevealedTag(null); changeTagPage(1); }} />
      <ContactPopover title="Sort tags" label={tagSorts.find(([key]) => key === tagSort)[1]}>
        {close => <div role="group" aria-label="Tag sort order">{tagSorts.map(([key, label]) => <button key={key} type="button"
          aria-pressed={tagSort === key} className={menuCommand + (tagSort === key ? " bg-field font-semibold text-primary" : "")}
          onClick={() => { setTagSort(key); setRevealedTag(null); changeTagPage(1); close(); }}>{label}</button>)}</div>}
      </ContactPopover>
      <RelationshipFilter label="Campaign" all="All campaigns" searchLabel="Search campaign names"
        items={relationships.campaigns} selected={selectedCampaign} onChange={filterTagsByCampaign}
        empty={relationships.campaignsAvailable ? "No matching campaigns." : "Campaign data unavailable."}
        detail={item => item.status && <CampaignStatus status={item.status} />} />
    </div>}
    <ListingMeta count={tab === "Contacts" ? contactCount : matchingTags ? `${matchingTags.length.toLocaleString()} ${matchingTags.length === 1 ? "tag" : "tags"}` : null}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
        <div role="group" aria-label="Contact views" className="flex flex-wrap gap-0.5">
          {tabs.map(label => <button key={label} type="button" aria-pressed={tab === label}
            onClick={() => { if (label !== "Contacts") refreshMetadata(); if (label !== tab) setRevealedTag(null); setTab(label); clearSelection(); }} className="view-tab">{label}</button>)}
        </div>
        {tab === "Contacts" && <ContactListActions filters={filters} onFilter={changeFilters} campaignTag={campaignTag}
          onBulk={mode => mode === "archive" ? archiveSelection() : setBulk(mode)} selected={selectionCount} filtered={results.total ?? 0} onExport={exportScope}
          onSelectAll={() => { setSelected(new Set()); setAllMatching(true); }} onClearSelection={clearSelection} />}
      </div>
    </ListingMeta>
    {tab === "Tags" && <div className="panel-surface flex min-h-0 flex-1 flex-col overflow-clip">
      <div ref={tagScroll} data-relationship-scroll role="region" aria-label="Tag results" tabIndex={0}
        className="audience-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain focus-visible:-outline-offset-2">
        <table className="data-table min-w-144 table-fixed">
          <colgroup>
            <col className="w-8 sm:w-11" />
            <col className="w-[33%]" />
            <col className="w-18" />
            <col />
            <col className="w-26 sm:w-32" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-field">
            <tr>
              <th scope="col" className="text-center">
                <Checkbox label="Select all displayed tags on this page" checked={allDisplayedSelected} disabled={!tagRows.length}
                  mixed={displayedSelected > 0 && !allDisplayedSelected} onChange={event => selectTags(tagRows, event.target.checked)} />
              </th>
              <th scope="col">Tag name</th>
              <th scope="col"><span className="block w-12 text-right">Contacts</span></th>
              <th scope="col">Used in campaigns</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>{tagRows.map(tag => <tr key={tag.id} aria-selected={selectedTagIds.has(tag.id)}
            className={selectedTagIds.has(tag.id) ? "bg-field" : pinnedTag?.id === tag.id ? "bg-teal-500/10" : undefined}>
            <td className="text-center">
              <Checkbox label={`Select ${tag.name}`} checked={selectedTagIds.has(tag.id)} onChange={event => selectTags([tag], event.target.checked)} />
            </td>
            <th scope="row" className="font-medium">
              <button type="button" title={tag.name} onClick={() => { changeFilters({ ...defaultFilters, tags: [tag.name] }); setTab("Contacts"); }}
                className="block max-w-full truncate py-2 text-left text-primary underline underline-offset-4">{tag.name}</button>
            </th>
            <td><span className="block w-12 text-right text-muted tabular-nums">{(tagCounts[tag.name] ?? 0).toLocaleString()}</span></td>
            <td><RelationshipLinks title="Used in campaigns" searchLabel="Search campaigns" items={relationships.byTag.get(tag.id)}
              empty={relationships.campaignsAvailable ? "Not used" : "Campaign data unavailable"}
              view={{ href: "/campaigns?audienceTag=" + encodeURIComponent(tag.id), label: "View campaigns" }}
              detail={item => <CampaignStatus status={item.status} />} /></td>
            <td><div className="flex items-center gap-0.5">
              <button type="button" className={quietButton} aria-label={`Rename ${tag.name}`} onClick={() => setTagEditor({ original: tag })}>Rename</button>
              <button type="button" className={quietButton + " text-red-300"} aria-label={`Delete ${tag.name}`} onClick={() => confirmTagDelete([tag])}>Delete</button>
            </div></td>
          </tr>)}</tbody>
        </table>
        {!tagRows.length && <p role="status" className="empty-message">No matching tags.</p>}
      </div>
      <footer className="grid shrink-0 gap-1 border-t border-slate-700 px-2 py-1 text-xs sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-h-8 min-w-0 items-center justify-between gap-1 sm:justify-start sm:gap-3">
          {selectedTags.length > 0 && <>
            <div role="status" className="shrink-0 leading-4">
              <div className="font-semibold">{selectedTags.length.toLocaleString()} selected</div>
              {hiddenSelected > 0 && <div className="text-muted">{hiddenSelected.toLocaleString()} outside {relatedTagIds ? "filters" : "search"}</div>}
            </div>
            <button type="button" className={quietButton} onClick={() => setTagSelection({ organizationId: settings.organizationId, ids: new Set() })}>Clear selection</button>
            <button type="button" className={quietButton + " text-red-300"} onClick={() => confirmTagDelete(selectedTags, true)}>Delete selected</button>
          </>}
        </div>
        {visibleTags.pages > 1 && <div aria-label="Tags pagination" className="flex justify-end">
          <PageNavigation page={visibleTags.page} pages={visibleTags.pages} onPage={page => { setRevealedTag(null); changeTagPage(page); }} />
        </div>}
      </footer>
    </div>}
    {tab === "Segments" && <SegmentsPanel metadata={metadata ?? emptyContactMetadata} organizationId={settings.organizationId}
      editor={segmentEditor} setEditor={setSegmentEditor}
      onConsent={consent => { changeFilters({ ...defaultFilters, consent }); setTab("Contacts"); }} />}
    {tab === "Contacts" &&
      <ContactsTable page={results} filteredActive={Boolean(current?.result)} loading={loading}
        error={current?.error} onRetry={() => setRevision(value => value + 1)}
        size={size} selected={pageSelection} onSelect={id => selectIds([id])} onPageSelect={add => selectIds(results.records.map(contact => contact.id), add)}
        onEdit={setEditor} onExport={exportContacts} onCopy={copyPhone} onArchive={contact => setArchiveTargets([{ id: contact.id }])} onPage={changePage} onSize={value => { setSize(value); resetPage(); }}
        scroll={scroll} empty={empty} />}
    {notice && <div className={tab === "Contacts" ? "absolute right-3 bottom-14 z-20 flex max-w-[calc(100%-1.5rem)] items-center gap-2 panel-surface px-3 py-2 shadow-lg" : "flex items-center gap-2"}>
      <p role="status" className="min-w-0 wrap-anywhere text-xs text-content">{notice}{tab === "Tags" && outsideSearch ? " · Outside the current search." : ""}</p>
      {tab === "Tags" && outsideSearch && !showOutsideSearch && <button type="button" className="shrink-0 text-xs text-primary underline"
        onClick={() => { setShowOutsideSearch(true); if (tagScroll.current) tagScroll.current.scrollTop = 0; }}>Show tag</button>}
      <button type="button" aria-label="Dismiss notification" className="px-1 text-muted" onClick={() => setNotice("")}>×</button>
    </div>}
    {tagEditor && <TagEditor original={tagEditor.original} tags={tags} onSave={saveTag} onCancel={() => setTagEditor(null)} />}
    {tagDelete && <Modal title={tagDelete.bulk ? `Delete ${tagDelete.targets.length.toLocaleString()} selected ${tagDelete.targets.length === 1 ? "tag" : "tags"}?` : "Delete tag?"}
      onClose={() => { if (!deletePending.current) setTagDelete(null); }}
      footer={<div className="flex justify-end gap-2">
        <button type="button" className={button} disabled={deletingTag} onClick={() => setTagDelete(null)}>Cancel</button>
        <button type="button" className={button + " text-red-300"} disabled={deletingTag} onClick={deleteTag}>
          {deletingTag ? "Deleting…" : tagDelete.bulk ? "Delete selected tags" : "Delete tag"}
        </button>
      </div>}>
      {tagDelete.bulk ? <>
        <ul className="mb-2 list-inside list-disc text-sm">
          {tagDelete.targets.slice(0, 5).map(tag => <li key={tag.id} className="wrap-anywhere">{tag.name}</li>)}
        </ul>
        {tagDelete.targets.length > 5 && <p className="mb-2 text-sm text-muted">And {(tagDelete.targets.length - 5).toLocaleString()} more.</p>}
        <p className="text-sm">The selected tags and memberships will be removed. Associated contact records will be kept.</p>
      </> : <>
        <p className="mb-2 font-medium wrap-anywhere">{tagDelete.targets[0].name}</p>
        <p className="text-sm">{(tagCounts[tagDelete.targets[0].name] ?? 0).toLocaleString()} associated contacts. Their contact records will be kept.</p>
      </>}
      {tagDelete.drafts > 0 && <p className="mt-2 text-sm text-muted">Review the audience when resuming {tagDelete.drafts.toLocaleString()} affected campaign {tagDelete.drafts === 1 ? "draft" : "drafts"}. Existing send plans retain their recipient snapshots.</p>}
      {tagError && <p className="mt-2 text-sm text-red-300" role="alert">{tagError}</p>}
    </Modal>}
    {editor && <ContactEditor key={editor.id ?? "new"} contact={{ ...editor, consent: editor.consent || "unknown" }} tags={tags}
      onSave={saveContact} onCancel={() => setEditor(null)} onEdit={setEditor} onOpenTags={refreshMetadata} />}
    {importing && <ContactImport tags={tags} initialTags={filters.tags} onCancel={() => setImporting(false)} onOpenTags={refreshMetadata} />}
    {archiveTargets && <ArchiveConfirmation category="Contacts" targets={archiveTargets} settings={settings}
      onClose={() => setArchiveTargets(null)} onDone={finishArchive} />}
    {bulk && <BulkTags mode={bulk} count={selectionCount} tags={tags} onApply={applyBulk} onClose={() => setBulk("")} />}
  </ListingPage>;
}

export default function ContactsPage() {
  const { settings } = useOutletContext();
  const { key, search } = useLocation();
  const params = new URLSearchParams(search);
  return <ContactsWorkspace key={settings.organizationId} routeKey={key} action={params.get("action")} importedTag={params.get("tag")} linkedTagId={params.get("tagId")}
    requestedTab={params.get("tab")} campaignFilter={params.get("campaign")} />;
}
