import SearchInput from "../../components/ui/SearchInput.jsx";
import { ListingHeading, ListingMeta, ListingPage, ListingToolbar } from "../../components/ui/ListingLayout.jsx";
import PageNavigation from "../../components/ui/PageNavigation.jsx";
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Popover from "../../components/ui/Popover.jsx";
import { CampaignFilter, CampaignUsage } from "./components/TemplateCampaigns.jsx";
import { Badge } from "./templateUi.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { border, button, compactField, compactPrimary, muted, primary, quietButton } from "../../components/ui/controlStyles.js";
import { categories, eligible, languages, statuses } from './explorerFields.js';
import { SavedWhatsAppPreview } from './components/WhatsAppPreview.jsx';
import TemplateBodyEditor from './components/TemplateBodyEditor.jsx';
import { canEdit, createTemplateService, dateRanges, dateTypes } from '../../services/demoTemplates.js';
import { localCalendarDate, timestamp } from '../../services/searchValues.js';

const defaults = { query: '', category: '', language: '', status: '', dateType: 'updatedAt', range: 'any', from: '', to: '', campaignIds: [] };
const searchDelay = 300;
const views = [['recent', 'Recent', 'clock'], ['all', 'All Templates', 'layers'], ['favorites', 'Favorites', 'star']];
const columns = [32, 32, null, 100, 86, 94, 112, 144, 56];
const field = compactField;
const quiet = quietButton;
const teal = 'text-teal-700 dark:text-teal-300';
const formatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const dateLabelFor = value => {
  const date = timestamp(value);
  return Number.isFinite(date) ? formatter.format(date) : '—';
};

const paths = {
  clock: <><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></>,
  layers: <><path d="m12 4 8 4-8 4-8-4 8-4Zm-8 8 8 4 8-4M4 16l8 4 8-4"/></>,
  star: <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>,
  calendar: <><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 10h16"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
};

function Icon({ name, filled = false }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function CompactSelect({ label, value, onChange, options, empty }) {
  return <select aria-label={label} className={field} value={value} onChange={event => onChange(event.target.value)}>
    {empty && <option value="">{empty}</option>}
    {options.map(option => typeof option === 'string' ? <option key={option}>{option}</option>
      : <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>;
}

function Filters({ formRef, pending, onChange: change, onSubmit, onClear, onResetDate }) {
  return <ListingToolbar formRef={formRef} onSubmit={event => { event.preventDefault(); onSubmit(); }}
    search={<SearchInput className="w-full shrink-0 sm:w-76" label="Search templates" placeholder="Name, language or category"
      value={pending.query} onChange={value => change('query', value)} onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onSubmit(); }
      }} />}>
    <CompactSelect label="Category" empty="Category" options={categories} value={pending.category} onChange={value => change('category', value)} />
    <CompactSelect label="Language" empty="Language" options={languages} value={pending.language} onChange={value => change('language', value)} />
    <CompactSelect label="Status" empty="Status" options={statuses} value={pending.status} onChange={value => change('status', value)} />
    <Popover label={<><Icon name="calendar" />{pending.range !== 'any' || pending.dateType !== 'updatedAt' ? 'Date (1)' : 'Date'}</>}>
      {close => <div className="grid gap-2">
      <CompactSelect label="Date type" options={dateTypes} value={pending.dateType} onChange={value => change('dateType', value)} />
      <CompactSelect label="Date range" options={dateRanges} value={pending.range} onChange={value => change('range', value)} />
      {pending.range === 'custom' && <div className="grid gap-2">
      <label className="flex items-center gap-1">From <input required type="date" className={field} max={pending.to || undefined}
        value={pending.from} onChange={event => change('from', event.target.value)} /></label>
      <label className="flex items-center gap-1">To <input required type="date" className={field} min={pending.from || undefined}
        value={pending.to} onChange={event => change('to', event.target.value)} /></label>
      </div>}
      <div className="flex justify-between gap-2">
        <button type="button" className="text-primary underline" onClick={onResetDate}>Reset date</button>
        <button type="button" className={quiet} onClick={() => { if (formRef.current.reportValidity()) { onSubmit(); close(); } }}>Done</button>
      </div>
      </div>}
    </Popover>
    <CampaignFilter ids={pending.campaignIds ?? defaults.campaignIds} onChange={value => change('campaignIds', value)} />
    <button type="button" className={quiet + ' px-1.5 text-xs whitespace-nowrap ' + teal} onClick={onClear}>Clear filters</button>
  </ListingToolbar>;
}

function Checkbox({ label, checked, onChange }) {
  return <input type="checkbox" aria-label={label} checked={checked} onChange={onChange} className="size-3.5 cursor-pointer align-middle accent-teal-700 dark:accent-teal-300" />;
}

function Pagination({ result, query, load }) {
  return <footer aria-label="Templates pagination" className="pagination-bar">
    <span>Showing {result.total ? (result.page - 1) * query.limit + 1 : 0}–{Math.min(result.page * query.limit, result.total)}</span>
    <div className="flex items-center gap-1">
      <CompactSelect label="Templates per page" options={[10, 25, 50].map(value => ({ value, label: value + ' / page' }))}
        value={query.limit} onChange={value => load({ ...query, limit: Number(value), page: 1 })} />
      <PageNavigation page={result.page} pages={result.pages} onPage={page => load({ ...query, page })} />
    </div>
  </footer>;
}

function RowMenu({ item, actions }) {
  const trigger = useRef(null);
  const popup = useRef(null);
  const [open, setOpen] = useState(false);
  const commands = [
    ['Preview', () => actions.openDetail(item, 'preview')],
    ...(eligible(item) ? [['Use in Campaign', () => actions.use(item)]] : []),
    ...(canEdit(item) ? [['Edit', () => actions.openDetail(item, 'edit')]] : []),
    [eligible(item) ? 'Copy and edit' : 'Duplicate', () => actions.openDetail(item, 'duplicate')],
    ['Delete', () => actions.remove([item.id])],
  ];
  function toggleMenu() {
    if (popup.current.matches(':popover-open')) { popup.current.hidePopover(); return; }
    const bounds = trigger.current.getBoundingClientRect();
    const menuHeight = 8 + commands.length * 28;
    popup.current.style.left = Math.max(4, bounds.right - 144) + 'px';
    popup.current.style.top = (bounds.bottom + menuHeight < window.innerHeight ? bounds.bottom : Math.max(4, bounds.top - menuHeight)) + 'px';
    popup.current.showPopover();
    popup.current.querySelector('button').focus();
  }
  useEffect(() => {
    if (!open) return;
    const dismiss = () => { if (popup.current?.matches(':popover-open')) popup.current.hidePopover(); };
    const area = trigger.current.closest('[data-explorer-scroll]');
    area.addEventListener('scroll', dismiss);
    window.addEventListener('resize', dismiss);
    return () => {
      area.removeEventListener('scroll', dismiss);
      window.removeEventListener('resize', dismiss);
    };
  }, [open]);
  return <>
    <button ref={trigger} className={quiet} aria-label={'Actions for ' + item.name} aria-expanded={open} onClick={toggleMenu}><Icon name="more" /></button>
    <div ref={popup} popover="auto" onToggle={event => setOpen(event.newState === 'open')}
      className={'fixed inset-auto m-0 w-36 rounded-lg border bg-panel p-1 text-left text-xs text-content shadow-lg ' + border}>
      {commands.map(([label, run]) => <button key={label} className="block min-h-7 w-full rounded px-2 text-left hover:bg-slate-50 focus-visible:outline-2 dark:hover:bg-slate-800"
        onClick={() => { popup.current.hidePopover(); trigger.current.focus({ preventScroll: true }); run(); }}>{label}</button>)}
    </div>
  </>;
}

function Table({ query, result, loading, selected, setSelected, actions, scroll }) {
  const dateLabel = dateTypes.find(type => type.value === query.dateType).label;
  const cell = 'whitespace-nowrap text-left';
  const empty = query.view === 'recent' ? 'No recently used templates match this view.' :
    query.view === 'favorites' ? 'No favorites match this view. Star a template to save it here.' : 'No matching templates.';
  const items = result?.records ?? [];
  const allSelected = items.length > 0 && items.every(item => selected.includes(item.id));
  return <div className={'flex min-h-0 flex-col rounded-lg border bg-panel ' + border + (query.view === 'recent' ? '' : ' flex-1')}>
    <div ref={scroll} data-explorer-scroll tabIndex={0} role="region" aria-label="Template results" aria-busy={loading}
      className={'min-h-0 overflow-auto overscroll-contain ' + (query.view === 'recent' ? '' : 'flex-1')}>
      <table className="data-table min-w-200 table-fixed">
        <colgroup>{columns.map((width, index) => <col key={index} style={width ? { width } : undefined} />)}</colgroup>
        <thead className="sticky top-0 z-10 bg-field">
          <tr>
            <th scope="col" className={'h-9 border-b text-center ' + border}>
              <Checkbox label="Select all templates on this page" checked={!loading && allSelected} onChange={() => {
                if (!loading) setSelected(allSelected ? [] : items.map(item => item.id));
              }} />
            </th>
            <th scope="col" className={'h-9 border-b ' + border}><span className="sr-only">Favorite</span></th>
            {['Name', 'Category', 'Language', 'Status', dateLabel, 'Used in campaigns', 'Actions'].map(label => <th scope="col" key={label} className={'h-9 border-b px-2 text-left font-semibold ' + border}>{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {loading ? Array.from({ length: 5 }, (_, index) => <tr key={index} aria-hidden="true">{columns.map((_, column) =>
            <td key={column} className={'h-10 border-b px-2 ' + border}><div className="h-2.5 w-2/3 animate-pulse rounded bg-slate-200 motion-reduce:animate-none dark:bg-slate-700" /></td>)}</tr>) :
          items.map(item => <tr key={item.id}>
            <td className="h-10 text-center"><Checkbox label={'Select ' + item.name} checked={selected.includes(item.id)} onChange={() =>
              setSelected(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])} /></td>
            <td className="h-10 text-center">
              <button aria-label={'Favorite ' + item.name} aria-pressed={item.isFavorite} disabled={actions.favoriting.has(item.id)}
                className={quiet + ' ' + (item.isFavorite ? 'text-amber-600 dark:text-amber-300' : muted)}
                onClick={() => actions.favorite(item)}><Icon name="star" filled={item.isFavorite} /></button>
            </td>
            <td className={cell}><button title={item.name} className={'block max-w-full truncate rounded text-left font-semibold hover:underline focus-visible:outline-2 ' + teal}
              onClick={() => actions.openDetail(item, 'preview')}>{item.name}</button></td>
            <td className={cell}>{item.category}</td>
            <td className={cell}>{item.language}</td>
            <td className={cell}><Badge status={item.status} /></td>
            <td className={cell + ' ' + muted}>{dateLabelFor(item[query.dateType])}</td>
            <td className={cell}><CampaignUsage id={item.id} usage={item.campaignUsage} query={query} /></td>
            <td className="h-10 text-center"><RowMenu item={item} actions={actions} /></td>
          </tr>)}
        </tbody>
      </table>
      {loading && <p className="sr-only" role="status">Loading templates…</p>}
      {!loading && items.length === 0 && <p className={'p-5 text-center text-sm ' + muted} role="status">{empty}</p>}
    </div>
    {!loading && result?.total > 0 && <Pagination result={result} query={query} load={actions.load} />}
  </div>;
}

export default function Explorer() {
  const [service] = useState(createTemplateService);
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const previewId = params.get('preview');
  const [toast, setToast] = useState(() => state?.notice ? { message: state.notice } : null);
  const [pending, setPending] = useState(() => state?.templateQuery ?? defaults);
  const [query, setQuery] = useState(null);
  const [request, setRequest] = useState({ loading: false, result: null, error: '' });
  const [selected, setSelected] = useState([]);
  const [optimistic, setOptimistic] = useState(new Map());
  const [detail, setDetail] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const scroll = useRef(null);
  const filterForm = useRef(null);
  const queryRef = useRef(null);
  const searchTimer = useRef(null);
  const listVersion = useRef(0);
  const detailVersion = useRef(0);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => () => clearTimeout(searchTimer.current), []);
  const notify = message => setToast({ message });

  async function load(next, preserveScroll = false) {
    const version = ++listVersion.current;
    const top = preserveScroll ? scroll.current?.scrollTop ?? 0 : 0;
    queryRef.current = next;
    setQuery(next);
    setSelected([]);
    setRequest(current => ({ ...current, loading: true, error: '' }));
    inFlight.current = true;
    if (scroll.current && !preserveScroll) scroll.current.scrollTop = 0;
    try {
      const fetchList = next.view === 'recent' ? service.getRecentTemplates : next.view === 'favorites' ? service.getFavoriteTemplates : service.getTemplates;
      const result = await fetchList(next);
      if (version !== listVersion.current) return;
      setRequest({ result, loading: false, error: '' });
      if (top) requestAnimationFrame(() => { if (version === listVersion.current && scroll.current) scroll.current.scrollTop = top; });
    } catch (error) {
      if (version === listVersion.current) setRequest({ result: null, loading: false, error: error.message });
    } finally {
      if (version === listVersion.current) inFlight.current = false;
    }
  }

  const restoreResults = useEffectEvent((savedQuery) => load(savedQuery));
  const refreshCatalog = useEffectEvent(() => {
    if (queryRef.current) void load(queryRef.current, true);
    if (detail?.record?.status === "Pending") void openDetail(detail.item, detail.mode);
  });
  useEffect(() => {
    const refresh = () => refreshCatalog();
    window.addEventListener("vritti-template-catalog", refresh);
    return () => window.removeEventListener("vritti-template-catalog", refresh);
  }, []);
  const savedQuery = state?.templateQuery;
  useEffect(() => {
    if (!savedQuery) return;
    const request = setTimeout(() => restoreResults(savedQuery), 0);
    return () => clearTimeout(request);
  }, [savedQuery]);

  function cancelSearch() {
    clearTimeout(searchTimer.current);
    searchTimer.current = null;
  }

  function apply(values, requestedView) {
    cancelSearch();
    if (values.range === 'custom') {
      const start = localCalendarDate(values.from);
      const end = localCalendarDate(values.to);
      if (!start || !end || start > end) return;
    }
    const current = queryRef.current;
    const view = requestedView ?? current?.view ?? 'all';
    const limit = view === 'recent' ? 5 : current?.view === 'recent' ? 25 : current?.limit ?? 25;
    const next = { ...values, query: values.query.trim(), view, page: 1, limit };
    if (!request.error && current && Object.keys(next).every(key => next[key] === current[key])) return;
    load(next);
  }

  function changeFilter(key, value) {
    const next = { ...pending, [key]: value };
    setPending(next);
    if (key === 'query') {
      cancelSearch();
      searchTimer.current = setTimeout(() => apply(next, next.query.trim() ? 'all' : undefined), searchDelay);
    } else {
      // An immediate filter change can apply the latest typed text in the same request.
      apply(next, searchTimer.current !== null && next.query.trim() ? 'all' : undefined);
    }
  }

  function submit() {
    apply(pending, pending.query.trim() ? 'all' : undefined);
  }

  function selectView(view) {
    if (query?.view === view || !filterForm.current.checkValidity()) return;
    const dateType = pending.range === 'any' && view === 'recent' && pending.dateType === 'updatedAt' ? 'lastUsedAt' : pending.dateType;
    if (dateType !== pending.dateType) setPending(current => ({ ...current, dateType }));
    apply({ ...pending, dateType }, view);
  }

  function clear() {
    cancelSearch();
    setPending(defaults);
    if (queryRef.current) apply(defaults);
  }

  function resetDate() {
    const next = { ...pending, dateType: defaults.dateType, range: defaults.range, from: '', to: '' };
    setPending(next);
    apply(next);
  }

  function closeDetail() {
    detailVersion.current++;
    setDetail(null);
  }

  async function openDetail(item, mode) {
    const options = { state: { templateQuery: queryRef.current } };
    if (mode === 'edit') return navigate('/templates/' + encodeURIComponent(item.id) + '/edit', options);
    if (mode === 'duplicate') return navigate('/templates/new?copy=' + encodeURIComponent(item.id), options);
    const version = ++detailVersion.current;
    setDetail({ item, mode, loading: true });
    try {
      const record = await service.getTemplateById(item.id);
      if (version === detailVersion.current) setDetail({ item, mode, record });
    } catch (error) {
      if (version === detailVersion.current) setDetail({ item, mode, error: error.message });
    }
  }

  const restorePreview = useEffectEvent(id => openDetail({ id, name: 'Template preview' }, 'preview'));
  useEffect(() => {
    if (!previewId) return;
    const timer = setTimeout(() => restorePreview(previewId), 0);
    return () => clearTimeout(timer);
  }, [previewId]);

  const actions = {
    load,
    openDetail,
    favoriting: optimistic,
    async favorite(item) {
      const next = !item.isFavorite;
      setOptimistic(current => new Map(current).set(item.id, next));
      try {
        await service.toggleFavorite(item.id, next);
        setRequest(current => !current.result ? current : ({
          ...current, result: { ...current.result, records: current.result.records.map(record => record.id === item.id ? { ...record, isFavorite: next } : record) },
        }));
        const current = queryRef.current;
        if (current?.view === 'favorites' || current && inFlight.current) load(current, true);
        notify(next ? 'Added to favorites.' : 'Removed from favorites.');
      } catch (error) {
        notify(error.message + ' Favorite restored.');
      } finally {
        setOptimistic(current => { const remaining = new Map(current); remaining.delete(item.id); return remaining; });
      }
    },
    use(item) {
      navigate('/campaigns/new?template=' + encodeURIComponent(item.id));
    },
    remove(ids) { setActionError(''); setConfirm({ ids }); },
  };

  async function confirmAction() {
    setBusy(true);
    setActionError('');
    try {
      await service.deleteTemplate(confirm.ids);
      if (detail && confirm.ids.includes(detail.item.id)) closeDetail();
      setConfirm(null);
      notify(confirm.ids.length === 1 ? 'Template deleted.' : 'Templates deleted.');
      const current = queryRef.current;
      if (current) load(current, true);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const result = request.result && {
    ...request.result,
    records: request.result.records.map(item => optimistic.has(item.id) ? { ...item, isFavorite: optimistic.get(item.id) } : item),
  };
  const count = query?.view === 'recent' ? 'Showing ' + (result?.records.length ?? 0) + ' recent templates' : (result?.total ?? 0) + ' templates';
  const feedback = toast && <p role="status" className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white shadow-lg dark:bg-teal-200 dark:text-slate-950">{toast.message}</p>;

  return <ListingPage data-template-workspace>
    <ListingHeading title="Templates"
      action={<Link to="/templates/new" state={{ templateQuery: query }} className={compactPrimary}><Icon name="plus" />New Template</Link>} />
    <Filters formRef={filterForm} pending={pending} onChange={changeFilter} onSubmit={submit} onClear={clear} onResetDate={resetDate} />
    <ListingMeta count={!request.loading && !request.error && result ? count : null}
      actions={selected.length > 0 && <button className={quiet + ' px-2 text-red-700 dark:text-red-300'} onClick={() => actions.remove(selected)}>Delete {selected.length} selected</button>}>
      <nav aria-label="Template views" className="flex flex-wrap items-center gap-0.5">
        {views.map(([view, label, icon]) => <button key={view} aria-pressed={query?.view === view}
          className="view-tab whitespace-nowrap"
          onClick={() => selectView(view)}><Icon name={icon} />{label}</button>)}
      </nav>
    </ListingMeta>
    {!query && <div className="grid flex-1 content-center gap-1 px-4 text-center">
      <p className="text-base font-semibold">Find your template</p>
      <p className={'text-sm ' + muted}>Search templates or select a view to get started.</p>
    </div>}
    {request.error && <div role="alert" className="grid content-center justify-items-center gap-2 p-6 text-sm">
      <p>{request.error}</p><button className={button} onClick={() => load(query)}>Retry</button>
    </div>}
    {query && !request.error && <Table query={query} result={result} loading={request.loading} selected={selected} setSelected={setSelected} actions={actions} scroll={scroll} />}
    {detail && <Modal title={detail.record?.name ?? detail.item.name} drawer fillDrawer onClose={closeDetail}
      headerStatus={detail.record && <Badge status={detail.record.status} />}
      headerDetails={detail.record && <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <div><dt className="sr-only">Category</dt><dd>{detail.record.category}</dd></div>
        <div><dt className="sr-only">Language</dt><dd>{detail.record.language}</dd></div>
        <div className="flex gap-1"><dt>Updated</dt><dd>{dateLabelFor(detail.record.updatedAt)}</dd></div>
      </dl>}
      footer={detail.record && <div className="grid gap-2">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Template actions">
          {eligible(detail.record) && <button className={primary + ' col-span-2'} onClick={() => actions.use(detail.record)}>Use in Campaign</button>}
          {canEdit(detail.record) && <button className={button + ' col-span-2'} onClick={() => openDetail(detail.item, 'edit')}>
            {detail.record.status === 'Draft' ? 'Continue Editing' : detail.record.status === 'Rejected' ? 'Revise template' : 'Edit'}
          </button>}
          <button className={button + (eligible(detail.record) || canEdit(detail.record) ? '' : ' col-span-2')}
            onClick={() => openDetail(detail.item, 'duplicate')}>{eligible(detail.record) ? 'Copy & edit full' : 'Duplicate'}</button>
          {(eligible(detail.record) || canEdit(detail.record)) && <button className={button}
            onClick={() => setDetail({ ...detail, editingBody: true, bodyPreview: undefined })}>{eligible(detail.record) ? 'Copy & edit body' : 'Edit body only'}</button>}
        </div>
        <div className="flex justify-end border-t border-slate-700 pt-1">
          <button className={quiet + ' px-2 text-sm text-red-700 dark:text-red-300'}
            onClick={() => actions.remove([detail.item.id])}>Delete</button>
        </div>
      </div>}>
      {detail.loading && <p role="status">Loading template…</p>}
      {detail.error && <div role="alert" className="space-y-2"><p>{detail.error}</p>
        <button className={button} onClick={() => openDetail(detail.item, detail.mode)}>Retry</button></div>}
      {detail.record && <div className="flex min-h-full flex-col gap-3 text-sm">
        {detail.record.rejectionReason && <p role="status" className="text-sm text-muted">{detail.record.rejectionReason}</p>}
        {detail.editingBody && <TemplateBodyEditor template={detail.record} onCancel={() => setDetail({ ...detail, editingBody: false })}
          onBodyChange={bodyPreview => setDetail(current => ({ ...current, bodyPreview }))}
          onSave={async (body, name) => {
            const record = await service.saveBody(detail.record, body, name);
            setDetail(current => current?.record === detail.record ? { item: record, record, mode: 'preview' } : current);
            notify(eligible(detail.record) ? 'Draft copy saved.' : 'Draft body saved.');
            const current = queryRef.current;
            if (current) load(current, true);
          }} />}
        <SavedWhatsAppPreview fill key={detail.record.updatedAt} template={detail.editingBody && detail.bodyPreview != null
          ? { ...detail.record, body: detail.bodyPreview } : detail.record} />
        {feedback}
      </div>}
    </Modal>}
    {confirm && <Modal title="Delete templates?" onClose={() => { if (!busy) setConfirm(null); }}>
      <div className="space-y-3 text-sm">
        <p>{'Permanently delete ' + confirm.ids.length + (confirm.ids.length === 1 ? ' template?' : ' templates?')}</p>
        {actionError && <p role="alert" className="text-red-700 dark:text-red-300">{actionError}</p>}
        <div className="flex justify-end gap-2">
          <button disabled={busy} className={button} onClick={() => setConfirm(null)}>Cancel</button>
          <button disabled={busy} className={'rounded-lg bg-red-700 px-3 py-2 font-semibold text-white focus-visible:outline-2 disabled:opacity-50'}
            onClick={confirmAction}>Delete</button>
        </div>
      </div>
    </Modal>}
    {!detail && !confirm && feedback && <div className="pointer-events-none absolute right-3 bottom-13 z-30">{feedback}</div>}
  </ListingPage>;
}
