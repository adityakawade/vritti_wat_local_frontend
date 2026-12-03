import SearchInput from "../../components/ui/SearchInput.jsx";
import { ListingHeading, ListingMeta, ListingPage, ListingToolbar } from "../../components/ui/ListingLayout.jsx";
import FilterSelect from "../../components/ui/FilterSelect.jsx";
import PageNavigation from "../../components/ui/PageNavigation.jsx";
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import DateRangePicker from "../../components/ui/DateRangePicker.jsx";
import { CampaignFilter, CampaignUsage } from "./components/TemplateCampaigns.jsx";
import { Badge } from "./templateUi.jsx";
import ArchiveConfirmation from "../archive/ArchiveConfirmation.jsx";
import { archiveFeedback } from "../../services/archiveModel.js";
import { deleteArchivedRecords } from "../../services/archiveRepository.js";
import { Modal } from "../../components/ui/Modal.jsx";
import { border, button, compactField, compactPrimary, muted, primary, quietButton } from "../../components/ui/controlStyles.js";
import { eligible, languages, statuses } from './explorerFields.js';
import { SavedWhatsAppPreview } from './components/WhatsAppPreview.jsx';
import TemplateBodyEditor from './components/TemplateBodyEditor.jsx';
import { canEdit, createTemplateService, dateRanges, dateTypes } from '../../services/demoTemplates.js';
import { localCalendarDate, timestamp } from '../../services/searchValues.js';

const defaults = { query: '', category: '', language: '', status: '', dateType: 'updatedAt', range: 'any', from: '', to: '', campaignIds: [] };
const categoryFilters = ['Marketing', 'Utility'];
const restoreCategoryFilter = query => categoryFilters.includes(query.category) ? query : { ...query, category: '' };
const extraDatePresets = dateRanges.filter(({ value }) => ["any", "yesterday", "14", "90", "week"].includes(value))
  .map(({ value, label }) => [value, label]);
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
  if (empty) return <FilterSelect label={label} value={value} onChange={onChange}
    options={[{ value: "", label: empty }, ...options.map(option => typeof option === "string" ? { value: option, label: option } : option)]} />;
  return <select aria-label={label} className={field} value={value} onChange={event => onChange(event.target.value)}>
    {options.map(option => typeof option === 'string' ? <option key={option}>{option}</option>
      : <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>;
}

function Filters({ formRef, pending, onChange: change, onSubmit, onClear, onDate }) {
  return <ListingToolbar formRef={formRef} onSubmit={event => { event.preventDefault(); onSubmit(); }}
    search={<SearchInput className="w-full shrink-0 sm:w-76" label="Search templates" placeholder="Name, language or category"
      value={pending.query} onChange={value => change('query', value)} onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onSubmit(); }
      }} />}>
    <CompactSelect label="Category" empty="Category" options={categoryFilters} value={pending.category} onChange={value => change('category', value)} />
    <CompactSelect label="Language" empty="Language" options={languages} value={pending.language} onChange={value => change('language', value)} />
    <CompactSelect label="Status" empty="Status" options={statuses} value={pending.status} onChange={value => change('status', value)} />
    <DateRangePicker label="Template date range"
      triggerLabel={pending.range !== 'any' || pending.dateType !== defaults.dateType ? 'Date (1)' : 'Date'} value={{
      from: pending.range === 'custom' ? pending.from : '', to: pending.range === 'custom' ? pending.to : '', option: pending.dateType,
      preset: ["any", "custom"].includes(pending.range) ? undefined : pending.range,
    }} options={dateTypes} optionLabel="Date type" extraPresets={extraDatePresets}
      resetValue={{ from: "", to: "", option: defaults.dateType }} onChange={onDate} />
    <CampaignFilter ids={pending.campaignIds ?? defaults.campaignIds} onChange={value => change('campaignIds', value)} />
    <button type="button" className={quiet + ' h-8 px-1.5 text-xs whitespace-nowrap ' + teal} onClick={onClear}>Clear filters</button>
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
  const menuId = useId();
  const trigger = useRef(null);
  const popup = useRef(null);
  const [open, setOpen] = useState(false);
  const commands = [
    ['Preview', () => actions.openDetail(item, 'preview')],
    ...(eligible(item) ? [['Use in Campaign', () => actions.use(item)]] : []),
    ...(canEdit(item) ? [['Edit', () => actions.openDetail(item, 'edit')]] : []),
    [eligible(item) ? 'Copy and edit' : 'Duplicate', () => actions.openDetail(item, 'duplicate')],
    ['Archive', () => actions.archive([item.id])],
    ['Delete', () => actions.remove([item.id])],
  ];
  function toggleMenu() {
    if (popup.current.matches(':popover-open')) { popup.current.hidePopover(); return; }
    const bounds = trigger.current.getBoundingClientRect();
    const menuHeight = 8 + commands.length * 28;
    popup.current.style.left = Math.max(4, bounds.right - 144) + 'px';
    popup.current.style.top = (bounds.bottom + menuHeight < window.innerHeight ? bounds.bottom : Math.max(4, bounds.top - menuHeight)) + 'px';
    popup.current.showPopover({ source: trigger.current });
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
    <button ref={trigger} className={quiet} aria-label={'Actions for ' + item.name} aria-expanded={open} aria-controls={menuId} popoverTarget={menuId} onClick={event => { event.preventDefault(); toggleMenu(); }}><Icon name="more" /></button>
    <div id={menuId} ref={popup} popover="auto" onToggle={event => setOpen(event.newState === 'open')}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          popup.current.hidePopover();
          trigger.current.focus({ preventScroll: true });
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          const items = [...popup.current.querySelectorAll('button:not(:disabled)')];
          const index = items.indexOf(document.activeElement);
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
            : (index + items.length + (event.key === 'ArrowDown' ? 1 : -1)) % items.length;
          items[next]?.focus();
        }
      }}
      className="dropdown-surface fixed inset-auto m-0 w-36 overflow-auto p-1 text-left">
      {commands.map(([label, run]) => <button key={label} className="block min-h-7 w-full rounded px-2 text-left hover:bg-field focus-visible:outline-2"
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
  const { settings } = useOutletContext();
  const [archiveRequest, setArchiveRequest] = useState(null);
  const lifecycleFailures = useRef(new Map());
  const [service] = useState(createTemplateService);
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const previewId = params.get('preview');
  const dashboardPending = params.get('status') === 'pending';
  const [toast, setToast] = useState(() => state?.notice ? { message: state.notice, tone: 'info', reasons: [] } : null);
  const [pending, setPending] = useState(() => state?.templateQuery
    ? restoreCategoryFilter(state.templateQuery)
    : dashboardPending ? { ...defaults, status: "Pending" } : defaults);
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
  const notify = (message, tone = 'info', reasons = []) => setToast({ message, tone, reasons });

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

  const restoreResults = useEffectEvent(savedQuery => load(restoreCategoryFilter(savedQuery)));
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
    if (!savedQuery && !dashboardPending) return;
    const request = setTimeout(() => restoreResults(savedQuery ?? { ...defaults, status: "Pending", view: "all", page: 1, limit: 25 }), 0);
    return () => clearTimeout(request);
  }, [savedQuery, dashboardPending]);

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

  function changeDate({ from, to, option, preset }) {
    const range = dateRanges.some(({ value }) => value === preset) ? preset : from && to ? 'custom' : 'any';
    const next = { ...pending, dateType: option, range, from, to };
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
      const record = await service.getTemplateById(item.id, { historical: mode === 'preview' });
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
    archive(ids) { lifecycleFailures.current.clear(); setArchiveRequest({ ids, organizationId: settings.organizationId }); },
    remove(ids) { lifecycleFailures.current.clear(); setActionError(''); setConfirm({ ids, organizationId: settings.organizationId }); },
  };

  const recordLifecycleFailure = (id, reason) => lifecycleFailures.current.set(id, reason);

  async function confirmAction() {
    setBusy(true);
    setActionError('');
    try {
      const result = await deleteArchivedRecords("Templates", confirm.ids.map(id => ({ id, archivedAt: null })), settings, undefined, recordLifecycleFailure);
      finishLifecycle(result, true);
      setConfirm(null);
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
  function finishLifecycle(result, deleting) {
    if (detail && result.successful.includes(detail.item.id)) closeDetail();
    const tone = result.failed.length ? result.successful.length ? 'warning' : 'error' : 'success';
    const reasons = [...new Set(result.failed.map(id => lifecycleFailures.current.get(id) ?? 'The selected template could not be updated.'))];
    notify(archiveFeedback(result, false, deleting), tone, reasons);
    const current = queryRef.current;
    if (current) void load(current, true);
    setSelected(result.failed);
  }
  const count = query?.view === 'recent' ? 'Showing ' + (result?.records.length ?? 0) + ' recent templates' : (result?.total ?? 0) + ' templates';
  const toastStyles = {
    info: "bg-slate-900 text-white dark:bg-teal-200 dark:text-slate-950",
    success: "border border-emerald-700 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
    warning: "border border-amber-700 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    error: "border border-red-700 bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-200",
  };
  const feedback = toast && <div role={toast.tone === 'error' || toast.tone === 'warning' ? 'alert' : 'status'}
    data-notification-tone={toast.tone}
    className={`max-w-[min(28rem,calc(100vw-2rem))] rounded-lg px-3 py-2 text-sm shadow-lg ${toastStyles[toast.tone]}`}>
    <p>{toast.message}</p>
    {toast.reasons.length > 0 && <ul className="mt-1 max-h-32 list-disc overflow-y-auto pl-4 text-xs wrap-anywhere">
      {toast.reasons.map(reason => <li key={reason}>{reason}</li>)}
    </ul>}
  </div>;

  return <ListingPage data-template-workspace>
    <ListingHeading title="Templates"
      action={<Link to="/templates/new" state={{ templateQuery: query }} className={compactPrimary}><Icon name="plus" />New Template</Link>} />
    <Filters formRef={filterForm} pending={pending} onChange={changeFilter} onSubmit={submit} onClear={clear} onDate={changeDate} />
    <ListingMeta count={!request.loading && !request.error && result ? count : null}
      actions={selected.length > 0 && <>
        <button type="button" className={quiet + ' px-2'} onClick={() => actions.archive(selected)}>Archive {selected.length} selected</button>
        <button type="button" className={quiet + ' px-2 text-red-700 dark:text-red-300'} onClick={() => actions.remove(selected)}>Delete {selected.length} selected</button>
      </>}>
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
      footer={detail.record && !detail.record.archivedAt && !detail.record.deletedAt && <div className="grid gap-2">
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
    {archiveRequest?.organizationId === settings.organizationId && <ArchiveConfirmation category="Templates"
      targets={archiveRequest.ids.map(id => ({ id, archivedAt: null }))} settings={settings} onFailure={recordLifecycleFailure} onClose={() => setArchiveRequest(null)}
      onDone={result => { finishLifecycle(result, false); setArchiveRequest(null); }} />}
    {confirm?.organizationId === settings.organizationId && <Modal title="Delete templates?" onClose={() => { if (!busy) setConfirm(null); }}>
      <div className="space-y-3 text-sm">
        <p>{'Delete ' + confirm.ids.length + (confirm.ids.length === 1 ? ' template?' : ' templates?')}</p>
        <p>History and references are retained. Templates required by active campaigns cannot be deleted.</p>
        {actionError && <p role="alert" className="text-red-700 dark:text-red-300">{actionError}</p>}
        <div className="flex justify-end gap-2">
          <button disabled={busy} className={button} onClick={() => setConfirm(null)}>Cancel</button>
          <button disabled={busy} className={'rounded-lg bg-red-700 px-3 py-2 font-semibold text-white focus-visible:outline-2 disabled:opacity-50'}
            onClick={confirmAction}>Delete</button>
        </div>
      </div>
    </Modal>}
    {!detail && !confirm && feedback && <div className="absolute right-3 bottom-13 z-30">{feedback}</div>}
  </ListingPage>;
}
