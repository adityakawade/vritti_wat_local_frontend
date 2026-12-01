import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SearchInput from "../../components/ui/SearchInput.jsx";
import PageNavigation from "../../components/ui/PageNavigation.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { button, input, primary } from "../../components/ui/controlStyles.js";
import { loadSegments, saveSegment, segmentCatalogEvent, segmentStorageKey } from "../../services/demoSegments.js";
import { fetchSegmentCounts, segmentDefinitions } from "../../services/segmentRepository.js";
import { writeAudienceSnapshot } from "../../services/audienceSnapshots.js";
import { searchText } from "../../services/searchValues.js";
import CampaignAudienceSelector from "../campaigns/components/CampaignAudienceSelector.jsx";
import { contactPage } from "./contactQuery.js";
import "../campaigns/campaignWizard.css";

const sorts = [
  ["name", "Name (A–Z)"], ["reverse", "Name (Z–A)"],
  ["most", "Most contacts"], ["fewest", "Fewest contacts"],
];

function SegmentEditor({ organizationId, segment, metadata, onClose, onSave }) {
  const form = useId();
  const [name, setName] = useState(segment.name ?? "");
  const [type, setType] = useState(segment.type ?? "dynamic");
  const [ids, setIds] = useState([]);
  const [estimate, setEstimate] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const groups = useMemo(() => ids.filter(id => metadata.tagGroups.some(tag => tag.id === id)), [ids, metadata]);
  const catalog = useMemo(() => ({
    ...metadata, tagGroups: metadata.tagGroups.map(tag => ({ ...tag, count: metadata.tagCounts[tag.name] ?? 0 })),
  }), [metadata]);
  useEffect(() => {
    if (segment.id || !groups.length) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchSegmentCounts(organizationId, [{ id: "preview", tagIds: groups }], controller.signal).then(
        ([counts]) => { if (!controller.signal.aborted) setEstimate({ groups, metadata, counts }); },
        () => { if (!controller.signal.aborted) setEstimate({ groups, metadata, error: true }); },
      );
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [groups, metadata, organizationId, segment.id]);
  const current = estimate?.groups === groups && estimate.metadata === metadata ? estimate : null;
  const invalid = !name.trim() || (segment.id ? name.trim() === segment.name : !groups.length || !current?.counts);
  const close = () => { if (!pending.current) onClose(); };

  async function submit(event) {
    event.preventDefault();
    if (invalid || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const id = segment.id ?? "segment:" + crypto.randomUUID();
      const record = { ...segment, id, name: name.trim(), type };
      if (!segment.id && type === "dynamic") record.tagIds = groups;
      if (!segment.id && type === "static") {
        const [captured] = await fetchSegmentCounts(organizationId, [{ id, tagIds: groups, capture: true }]);
        await writeAudienceSnapshot("segments", organizationId, id, captured.contactIds);
        record.snapshot = id;
        record.tagIds = groups;
      }
      saveSegment(organizationId, record, { existing: Boolean(segment.id) });
      onSave(segment.id ? "Segment renamed." : "Segment created.");
    } catch (cause) {
      setError(cause.message || "Unable to save the segment.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Modal title={segment.id ? "Rename segment" : "New Segment"} drawer fillDrawer mobile onClose={close}
    footer={<div className="flex justify-end gap-2">
      <button className={button} type="button" onClick={close} disabled={busy}>Cancel</button>
      <button className={primary} form={form} type="submit" disabled={invalid || busy}>
        {busy ? "Saving…" : segment.id ? "Save" : "Create segment"}
      </button>
    </div>}>
    <form id={form} onSubmit={submit} className="contacts-drawer grid min-w-0 gap-3 text-sm" aria-busy={busy}>
      <label className="grid gap-1">Segment name
        <input className={input} value={name} maxLength={100} required disabled={busy} onChange={e => { setName(e.target.value); setError(""); }} />
      </label>
      {!segment.id && <fieldset disabled={busy} className="grid min-w-0 gap-2">
        <label className="grid gap-1">Segment type
          <select className={input} value={type} onChange={e => setType(e.target.value)}>
            <option value="dynamic">Dynamic</option>
            <option value="static">Static</option>
          </select>
        </label>
        <p className="text-xs text-muted">{type === "dynamic"
          ? "Includes contacts with any selected tag and updates as tag membership changes."
          : "Saves the contacts with any selected tag at the time you create the segment."}</p>
        <CampaignAudienceSelector tagsOnly metadata={catalog} groups={groups} contacts={[]} onOpen={() => {}}
          onGroupToggle={id => setIds(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id])}
          segmentCounts={groups.length ? current?.counts : { count: 0, duplicates: 0 }} />
      </fieldset>}
      {(error || current?.error) && <p role="alert" className="text-red-300">{error || "Unable to count contacts. Change your tag selection to retry."}</p>}
    </form>
  </Modal>;
}

export default function SegmentsPanel({ metadata, organizationId, editor, setEditor, onConsent }) {
  const [segments, setSegments] = useState(() => loadSegments(organizationId));
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState(null);
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState(null);
  const custom = useMemo(() => segments.filter(segment => !segment.consent), [segments]);
  useEffect(() => {
    function refresh(event) {
      if (event.type === "storage" && event.key !== segmentStorageKey(organizationId)) return;
      setSegments(loadSegments(organizationId));
    }
    window.addEventListener(segmentCatalogEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(segmentCatalogEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [organizationId]);
  useEffect(() => {
    if (!custom.length || metadata.total === null) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const definitions = await segmentDefinitions(organizationId, custom.map(({ id }) => id));
        const counts = await fetchSegmentCounts(organizationId, definitions, controller.signal);
        if (!controller.signal.aborted) setResult({ custom, metadata, counts: new Map(counts.map(row => [row.id, row.count])) });
      } catch {
        if (!controller.signal.aborted) setResult({ custom, metadata, error: true });
      }
    }
    void refresh();
    return () => controller.abort();
  }, [custom, metadata, organizationId]);

  const counts = result?.custom === custom && result.metadata === metadata ? result : null;
  const count = segment => segment.consent ? metadata.consentCounts[segment.consent] ?? 0 : counts?.counts?.get(segment.id);
  const tagNames = new Map(metadata.tagGroups.map(({ id, name }) => [id, name]));
  const query = searchText(search);
  const matching = segments.filter(segment => searchText(segment.name).includes(query)).sort((a, b) => {
    const names = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    const difference = (count(b) ?? 0) - (count(a) ?? 0);
    if (sort === "most") return difference || names;
    if (sort === "fewest") return -difference || names;
    return sort === "reverse" ? -names : names;
  });
  const rows = contactPage(matching, page, 15);

  return <>
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <SearchInput className="w-full sm:w-76" label="Search segments" placeholder="Search segments" value={search}
        onChange={value => { setSearch(value); setPage(1); }} />
      <select aria-label="Sort segments" className={input} value={sort} onChange={e => { setSort(e.target.value); setPage(1); }}>
        {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <span className="ml-auto text-xs text-muted">{matching.length.toLocaleString()} {matching.length === 1 ? "segment" : "segments"}</span>
    </div>
    <div className="panel-surface flex min-h-0 flex-1 flex-col overflow-hidden">
      <div role="region" aria-label="Segment results" tabIndex={0} className="audience-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain">
        <table className="data-table min-w-[36rem]">
          <thead className="sticky top-0 z-10 bg-field"><tr>
            {["Segment name", "Type", "Tags", "Contacts", "Actions"].map(label => <th key={label} scope="col">{label}</th>)}
          </tr></thead>
          <tbody>{rows.records.map(segment => {
            const tags = (segment.tagIds ?? []).map(id => tagNames.get(id)).filter(Boolean);
            const contacts = count(segment);
            return <tr key={segment.id}>
              <th scope="row" className="max-w-48 font-medium">
                {segment.consent ? <button className="block max-w-full truncate py-2 text-left text-primary underline"
                  title={segment.name} type="button" onClick={() => onConsent(segment.consent)}>{segment.name}</button>
                  : <span className="block truncate py-2" title={segment.name}>{segment.name}</span>}
              </th>
              <td className="capitalize">{segment.type}</td>
              <td><span className="block max-w-52 truncate text-muted" title={tags.join(", ")}>
                {tags.length ? tags.slice(0, 2).join(", ") + (tags.length > 2 ? " +" + (tags.length - 2) : "") : "—"}
              </span></td>
              <td className="tabular-nums">{contacts?.toLocaleString() ?? "—"}</td>
              <td><div className="flex items-center gap-1 whitespace-nowrap">
                <Link className="rounded px-1.5 py-1 text-xs text-primary hover:underline"
                  aria-label={"New Campaign for " + segment.name} to={"/campaigns/new?" + new URLSearchParams({ segment: segment.id })}>New Campaign</Link>
                <button type="button" className="rounded px-1.5 py-1 text-xs hover:bg-field" aria-label={"Rename " + segment.name}
                  onClick={() => setEditor(segment)}>Rename</button>
                <button type="button" className="rounded px-1.5 py-1 text-xs text-red-300 hover:bg-field" aria-label={"Delete " + segment.name}
                  onClick={() => { setNotice(""); setDeleting(segment); }}>Delete</button>
              </div></td>
            </tr>;
          })}</tbody>
        </table>
        {!rows.records.length && <p role="status" className="empty-message">{query ? "No matching segments." : "No segments yet."}</p>}
      </div>
      {rows.pages > 1 && <div className="flex justify-end border-t border-slate-700 p-2">
        <PageNavigation page={rows.page} pages={rows.pages} onPage={setPage} />
      </div>}
    </div>
    {counts?.error && <p role="alert" className="text-xs text-red-300">Unable to load segment contact counts.</p>}
    {notice && <p role="status" className="text-xs">{notice}</p>}
    {editor && <SegmentEditor organizationId={organizationId} segment={editor} metadata={metadata} onClose={() => setEditor(null)}
      onSave={message => { setEditor(null); setNotice(message); }} />}
    {deleting && <Modal title="Delete segment" onClose={() => setDeleting(null)}
      footer={<div className="flex justify-end gap-2">
        <button type="button" className={button} onClick={() => setDeleting(null)}>Cancel</button>
        <button type="button" className={primary} onClick={() => {
          try {
            saveSegment(organizationId, { id: deleting.id, deleted: true }, { existing: true });
            setDeleting(null);
            setNotice("Segment deleted.");
          } catch { setNotice("Unable to delete the segment."); }
        }}>Delete segment</button>
      </div>}>
      <p className="wrap-anywhere text-sm">Delete {deleting.name}? Contacts and campaign history are kept.</p>
      {notice && <p role="alert" className="mt-2 text-sm">{notice}</p>}
    </Modal>}
  </>;
}
