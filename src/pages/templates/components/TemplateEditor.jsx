import { useEffect, useId, useRef, useState } from 'react';
import { border, formField, button, input, muted, primary } from "../../../components/ui/controlStyles.js";
import { categories } from '../explorerFields.js';
import { characterCount, emptyHeader, headerLimits, headerOptions, validateHeader, validateMedia } from '../headerModel.js';
import { WhatsAppPreview } from './WhatsAppPreview.jsx';
import { fileSize, mediaDuration, useMediaUrl } from '../templateMedia.js';
import { activeSamples, builderLimits, buttonError, buttonGroupError, buttonTypes, categoryDescriptions, cleanButtons, languageOptions, newButton, sampleValue, variableError, variablesIn } from '../builderModel.js';

const icons = { none: '−', text: 'T', image: '▧', video: '▶', document: '▤' };
function HeaderFields({ header, body, change, preview, fileError, setFileError, busy, campaign }) {
  const fileInput = useRef(null);
  const [duration, setDuration] = useState(null);
  const [dragging, setDragging] = useState(false);
  const errorId = useId();
  const isMedia = header.format !== 'none' && header.format !== 'text';
  const limits = isMedia ? headerLimits.media[header.format] : null;
  const file = header.media?.source === 'file' ? {
    name: header.media.file.name, mime: header.media.file.type, size: header.media.file.size,
  } : header.media?.reference;

  function choose(files) {
    if (busy || !files.length) return;
    if (files.length !== 1) { setFileError('Select one file for the header.'); return; }
    const selected = files[0];
    const error = validateMedia(header.format, { mime: selected.type, size: selected.size });
    setFileError(error);
    if (!error) change({ format: header.format, media: { source: 'file', file: selected } });
  }

  return <section aria-label="Template header" className="grid gap-2">
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">Header</span>
      <div className="relative">
        <span aria-hidden="true" className={'pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-semibold ' + muted}>{icons[header.format]}</span>
        <select data-field="header" aria-label="Header format" className={input + ' py-1 pl-6'} value={header.format} onChange={event => {
          setFileError('');
          setDragging(false);
          change(emptyHeader(event.target.value));
        }}>
          {headerOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
    </div>
    {header.format === 'text' && <label className="grid gap-1">
      <span className="flex items-center justify-between gap-2"><span>Header text</span>
        <span className={'text-xs tabular-nums ' + muted}>{characterCount(header.text)} / {headerLimits.textCharacters}</span>
      </span>
      <input data-field="header-text" aria-label="Header text" className={field} value={header.text} onChange={event => change({ format: 'text', text: event.target.value })} />
      <span className="flex items-center justify-between gap-2">
        <span className={'text-xs ' + muted}>One variable supported.</span>
        {!variablesIn(header.text).length && <button type="button" className={inline} onClick={event => {
          const field = event.currentTarget.closest('label').querySelector('input');
          const start = field.selectionStart ?? header.text.length;
          const end = field.selectionEnd ?? start;
          const token = variablesIn(body).some(id => !/^\d+$/.test(id)) ? '{{header_value}}' : '{{1}}';
          change({ format: 'text', text: header.text.slice(0, start) + token + header.text.slice(end) });
          requestAnimationFrame(() => { field.focus(); field.setSelectionRange(start + token.length, start + token.length); });
        }}>Add Variable</button>}
      </span>
    </label>}
    {isMedia && <>
      <input key={header.format} ref={fileInput} type="file" hidden aria-label={header.format + ' header file'} accept={limits.types.join(',')}
        onChange={event => { choose(event.currentTarget.files); event.currentTarget.value = ''; }} />
      <div className={'rounded-lg border p-2 ' + (file ? border : 'border-dashed ' + border) + (dragging ? ' bg-teal-50 dark:bg-teal-950' : '')}
        onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setDragging(true); }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={event => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files); }}>
        {file ? <div className="flex flex-wrap items-center gap-2">
          {header.format === 'image' && preview.url && <img src={preview.url} alt="" className={"size-10 rounded " + (campaign ? "object-contain" : "object-cover")} />}
          {header.format === 'video' && preview.url && <video key={preview.url} src={preview.url + '#t=0.1'} muted playsInline preload="auto" aria-hidden="true"
            className={"size-10 rounded bg-slate-950 " + (campaign ? "object-contain" : "object-cover")} onLoadedMetadata={event => {
              const seconds = event.currentTarget.duration;
              if (Number.isFinite(seconds)) setDuration({ url: preview.url, seconds: Math.floor(seconds) });
            }} />}
          {header.format === 'document' && <span aria-hidden="true" className={'text-lg ' + muted}>▤</span>}
          <div className="min-w-24 flex-1">
            <p className="wrap-anywhere font-medium">{file.name}</p>
            <p className={'text-xs ' + muted}>{header.format === 'document' ? 'PDF · ' : ''}{fileSize(file.size)}
              {header.format === 'video' && duration?.url === preview.url && duration ? ' · ' + mediaDuration(duration.seconds) : ''}
            </p>
          </div>
          <button type="button" className={button + ' py-1'} onClick={() => fileInput.current.click()}>Replace</button>
          <button type="button" className={button + ' py-1'} onClick={() => { change(emptyHeader(header.format)); setFileError(''); }}>Remove</button>
        </div> : <div className="flex flex-wrap items-center gap-2">
          <button data-field="header-file" type="button" className={button + ' py-1'} aria-describedby={errorId} onClick={() => fileInput.current.click()}>Browse files</button>
          <span className={'text-xs ' + muted} id={errorId}>or drop {limits.fileTypes} here · up to {limits.maxMB} MB</span>
        </div>}
      </div>
      {fileError && <p className="text-xs text-red-700 dark:text-red-300" role="alert">{fileError}{file ? ' The previous file was kept.' : ''}</p>}
      {preview.error && <p className="text-xs text-red-700 dark:text-red-300">{preview.error}</p>}
    </>}
  </section>;
}


const field = formField + " h-9";
const inline = 'rounded text-xs font-semibold text-teal-700 hover:underline focus-visible:outline-2 dark:text-teal-300';
const alertColor = 'text-xs text-red-700 dark:text-red-300';
const sections = 'rounded-lg border px-3 py-2 ' + border;

function Options({ label, value, options, onChange, name, empty }) {
  return <select className={field + ' w-full'} aria-label={label} data-field={name} value={value} onChange={event => onChange(event.target.value)}>
    {empty && <option value="">{empty}</option>}
    {options.map(option => typeof option === 'string' ? <option key={option}>{option}</option> : <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>;
}

function Examples({ ids, values, change, kind }) {
  if (!ids.length) return null;
  return <div className="grid gap-1.5">
    <p className="text-xs font-medium">{kind === 'header' ? 'Header example' : 'Body examples'}</p>
    <div className="grid gap-2 sm:grid-cols-2">
      {ids.map(id => <label key={id} className="flex min-w-0 items-center gap-2 text-xs">
        <code className="shrink-0">{'{{' + id + '}}'}</code>
        <input data-field={kind + '-example-' + id} aria-label={kind + ' example for {{' + id + '}}'} className={field + ' w-full'}
          value={sampleValue(values, id)} aria-invalid={!sampleValue(values, id).trim()} placeholder="Required sample" onChange={event => change({ ...values, [id]: event.target.value })} />
      </label>)}
    </div>
    <p className={'text-xs ' + muted}>Examples are used for preview and approval.</p>
  </div>;
}

function ButtonEditor({ items, category, change, error, onAdd }) {
  const changeOne = (id, next) => change(items.map(item => item.id === id ? next : item));
  return <details className={sections} data-section="buttons">
    <summary className="cursor-pointer text-sm font-semibold">Buttons <span className={'font-normal ' + muted}>(optional) · {items.length} {items.length === 1 ? 'button' : 'buttons'}</span>
      {error && <span className={'block ' + alertColor}>{error}</span>}
    </summary>
    <div className="mt-2 grid gap-2">
      {items.map((item, index) => {
        const prefix = 'button-' + item.id + '-';
        const error = buttonError(item, category);
        const extra = item.type === 'URL' ? [['url', 'Website URL'], ...(item.url.trim().endsWith('{{1}}') ? [['sample', 'URL sample suffix']] : [])]
          : item.type === 'PHONE_NUMBER' ? [['phone', 'Phone number']] : item.type === 'COPY_CODE' ? [['code', 'Sample code']] : [];
        return <div key={item.id} className={'grid gap-1.5 border-b pb-2 ' + border}>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <Options label={'Button ' + (index + 1) + ' type'} name={prefix + 'type'} value={item.type} options={buttonTypes}
              onChange={type => changeOne(item.id, newButton(type, item.id, item.label))} />
            {item.type !== 'COPY_CODE' ? <input data-field={prefix + 'label'} aria-label={'Button ' + (index + 1) + ' label'} placeholder="Button label"
              className={field + ' order-last w-full col-span-2 sm:order-none sm:col-span-1'} value={item.label}
              onChange={event => changeOne(item.id, { ...item, label: event.target.value })} /> : <span className={'hidden self-center text-xs sm:block ' + muted}>Fixed label</span>}
            <button type="button" className={inline + ' px-1'} aria-label={'Remove button ' + (index + 1)} onClick={() => change(items.filter(value => value.id !== item.id))}>Remove</button>
          </div>
          {extra.map(([key, label]) => <label key={key} className="grid gap-1 text-xs">{label}
            <input data-field={prefix + key} className={field + ' w-full'} value={item[key]} placeholder={key === 'url' ? 'https://example.com/{{1}}' : undefined}
              onChange={event => changeOne(item.id, { ...item, [key]: event.target.value })} />
          </label>)}
          {error && <p className={alertColor}>{error.message}</p>}
        </div>;
      })}
      <button type="button" data-field="add-button" className={inline + ' justify-self-start py-1'} disabled={items.length >= builderLimits.buttons}
        onClick={() => { change([...items, newButton('QUICK_REPLY', crypto.randomUUID())]); onAdd?.(); }}>+ Add Button</button>
    </div>
  </details>;
}

export default function TemplateBuilder({ title, draft, setDraft, busy, dirty, legacyName, progress, error, onSave, onClose, accounts, campaign }) {
  const formId = useId();
  const form = useRef(null);
  const bodyInput = useRef(null);
  const previewPane = useRef(null);
  const [fileError, setFileError] = useState('');
  const header = draft.headerContent;
  const preview = useMediaUrl(header.media);
  const change = (key, value) => setDraft(current => ({ ...current, [key]: value }));
  const headerIds = header.format === 'text' ? variablesIn(header.text) : [];
  const bodyIds = variablesIn(draft.body);
  const missingHeader = headerIds.find(id => !sampleValue(draft.headerSamples, id).trim());
  const missingBody = bodyIds.find(id => !sampleValue(draft.bodySamples, id).trim());
  const invalidName = draft.name.trim().length > 80 || !/^[a-z0-9_]+$/.test(draft.name.trim()) ? 'Use lowercase letters, numbers and underscores.' : '';
  const invalidBody = !draft.body.trim() ? 'Enter a message body.' : characterCount(draft.body) > builderLimits.body ? 'Keep the body to 1,024 characters.' : variableError(draft.body);
  const mismatchedVariables = headerIds.length && bodyIds.length && /^\d+$/.test(headerIds[0]) !== /^\d+$/.test(bodyIds[0]);
  const invalidHeader = validateHeader(header) || preview.error || (mismatchedVariables ? 'Use the same variable format in the header and body.' : '');
  const invalidFooter = characterCount(draft.footer) > builderLimits.footer ? 'Keep the footer to 60 characters.'
    : /[{}]/.test(draft.footer) ? 'Footer text cannot contain variables.' : '';
  const invalidButton = draft.buttons.map(item => ({ item, error: buttonError(item, draft.category) })).find(result => result.error);
  const invalidGroup = buttonGroupError(draft.buttons);
  const authentication = draft.category === 'Authentication';
  const invalidCategory = !draft.category || !draft.languageCode ? 'Choose a category and language.'
    : authentication && (header.format !== 'none' || draft.footer.trim() || draft.buttons.length !== 1 || draft.buttons[0].type !== 'COPY_CODE' || bodyIds.length !== 1)
      ? 'For mock authentication, use one body variable and one Copy Code button, with no header or custom footer.' : '';
  const accountValid = accounts.some(account => account.id === draft.accountId);
  const checks = [
    { label: 'WhatsApp account', error: !accountValid && 'Choose a WhatsApp account.', field: 'account' },
    { label: 'Template name', error: invalidName, field: 'name' },
    { label: 'Message body', error: invalidBody, field: 'body' },
    { label: 'Variable examples', error: (missingHeader || missingBody) && 'Fill in required examples.',
      field: missingHeader ? 'header-example-' + missingHeader : 'body-example-' + missingBody },
    ...(header.format !== 'none' ? [{ label: 'Header', error: invalidHeader,
      field: header.format === 'text' ? 'header-text' : header.media ? 'header' : 'header-file' }] : []),
    ...(draft.footer || invalidFooter ? [{ label: 'Footer', error: invalidFooter, field: 'footer' }] : []),
    ...(draft.buttons.length ? [{ label: 'Buttons', error: invalidButton?.error.message || invalidGroup,
      field: invalidButton ? 'button-' + invalidButton.item.id + '-' + invalidButton.error.field : 'add-button' }] : []),
    { label: 'Category and language requirements', error: invalidCategory, field: 'category' },
  ];
  const issues = checks.filter(check => check.error);
  const incomplete = issues.length;
  const canSave = accountValid && (!invalidName || draft.name === legacyName) && !preview.error;
  const selectedAccount = accounts.find(account => account.id === draft.accountId);

  function revealPreviewEnd() {
    requestAnimationFrame(() => {
      const pane = previewPane.current;
      const message = pane?.querySelector('[aria-label="WhatsApp message"]');
      if (message && pane.scrollHeight > pane.clientHeight) {
        pane.scrollTop += Math.max(0, message.getBoundingClientRect().bottom - pane.getBoundingClientRect().bottom);
      }
    });
  }

  useEffect(() => { form.current?.querySelector('[data-field=name]')?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!dirty) return;
    const guard = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);

  function focusField(fieldName) {
    const field = form.current.querySelector('[data-field="' + fieldName + '"]');
    if (!field) return;
    const collapsed = field.closest('details');
    if (collapsed) collapsed.open = true;
    field.focus();
  }

  function addVariable() {
    const editor = bodyInput.current;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const existing = new Set(variablesIn(draft.body.slice(0, start) + draft.body.slice(end)));
    const prefix = [...existing, ...headerIds].some(id => !/^\d+$/.test(id)) ? 'variable_' : '';
    let number = 1;
    while (existing.has(prefix + number)) number++;
    const token = '{{' + prefix + number + '}}';
    change('body', draft.body.slice(0, start) + token + draft.body.slice(end));
    requestAnimationFrame(() => { editor.focus(); editor.setSelectionRange(start + token.length, start + token.length); });
  }

  function submit(event) {
    event.preventDefault();
    const action = event.nativeEvent.submitter?.value === 'approval' ? 'approval' : 'draft';
    if (busy || !canSave || action === 'approval' && incomplete) return;
    onSave({
      ...draft, name: draft.name.trim(), language: languageOptions.find(item => item.value === draft.languageCode)?.label ?? draft.language,
      buttons: cleanButtons(draft.buttons), variables: [...new Set([...headerIds, ...bodyIds])],
      headerSamples: activeSamples(headerIds, draft.headerSamples), bodySamples: activeSamples(bodyIds, draft.bodySamples),
    }, action);
  }

  return <section aria-label={title} className="@container h-full flex min-h-0 min-w-0 flex-col bg-panel"
    onKeyDown={event => { if (!campaign && event.key === 'Escape' && !busy && !event.defaultPrevented) onClose(); }}>
    <header className={'flex shrink-0 items-center gap-2 border-b px-3 py-2 @lg:px-4 ' + border}>
      {!campaign && <button type="button" aria-label="Back to templates" className={button + ' px-2 py-1 text-base'} disabled={busy} onClick={onClose}>←</button>}
      <h3 className="text-base font-semibold @lg:text-lg">{title}</h3>
      <span className={'ml-auto text-xs ' + muted}>{dirty ? 'Unsaved changes' : 'Draft'}</span>
      {campaign && <button type="button" aria-label="Close dialog" className={button + ' px-2 py-1 text-base'} disabled={busy} onClick={onClose}>×</button>}
    </header>
    <div className={campaign
      ? "min-h-0 flex-1 overflow-y-auto overscroll-contain @3xl:grid @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @3xl:grid-rows-[minmax(0,1fr)] @3xl:overflow-hidden"
      : "min-h-0 flex-1 overflow-y-auto overscroll-contain @2xl:grid @2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @2xl:grid-rows-[minmax(0,1fr)] @2xl:overflow-hidden"}>
      <form ref={form} id={formId} noValidate onSubmit={submit} aria-label="Template editor" className={'min-h-0 min-w-0 px-3 py-2 ' +
        (campaign ? '@3xl:overflow-y-auto @3xl:overscroll-contain @3xl:border-r @3xl:px-4 ' : '@2xl:overflow-y-auto @2xl:overscroll-contain @2xl:border-r @2xl:px-4 ') + border}>
        <fieldset disabled={busy} className="grid min-w-0 gap-2 text-sm">
          <div className="grid min-w-0 grid-cols-2 gap-x-2.5 gap-y-1.5">
            <label className="grid min-w-0 content-start gap-1 text-xs font-medium">WhatsApp account
              <Options label="WhatsApp account" name="account" empty="Select account" options={accounts.map(account => ({ value: account.id, label: account.name + ' · ' + account.phone }))}
                value={draft.accountId} onChange={value => change('accountId', value)} />
              {campaign && selectedAccount && <span className={'wrap-anywhere font-normal ' + muted}>{selectedAccount.name}<br />{selectedAccount.phone}</span>}
            </label>
            <label className="grid min-w-0 content-start gap-1 text-xs font-medium">Template name
              <input data-field="name" autoFocus={campaign} aria-invalid={Boolean(draft.name && invalidName)} className={field + ' w-full'} placeholder="order_update" value={draft.name} onChange={event => change('name', event.target.value)} />
              {draft.name && invalidName && <span className={alertColor}>{invalidName}</span>}
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-medium">Category
              <Options label="Template category" name="category" options={categories} value={draft.category} onChange={value => change('category', value)} />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-medium">Language
              <Options label="Template language" name="language" options={languageOptions} value={draft.languageCode} onChange={value => change('languageCode', value)} />
            </label>
            <p className={'col-span-2 text-xs ' + muted}>{categoryDescriptions[draft.category]}</p>
          </div>
          <HeaderFields header={header} body={draft.body} change={value => change('headerContent', value)} preview={preview} fileError={fileError} setFileError={setFileError} busy={busy} campaign={campaign} />
          {invalidHeader && header.format === 'text' && header.text && <p className={alertColor}>{invalidHeader}</p>}
          <Examples ids={headerIds} values={draft.headerSamples} change={value => change('headerSamples', value)} kind="header" />
          <div className="grid gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={formId + '-body'} className="text-sm font-semibold">Message body</label>
              <button type="button" className={inline} onClick={addVariable}>+ Add Variable</button>
            </div>
            <textarea id={formId + '-body'} ref={bodyInput} data-field="body" rows={campaign ? 6 : 3} aria-invalid={Boolean(draft.body && invalidBody)}
              className={field + ' h-auto min-h-16 w-full resize-y py-1.5'} value={draft.body} placeholder="Write your message…" onChange={event => change('body', event.target.value)} />
            <div className="flex justify-between gap-2">
              <span className={alertColor}>{draft.body && invalidBody}</span>
              <span className={'ml-auto text-xs tabular-nums ' + muted}>{characterCount(draft.body)} / {builderLimits.body}</span>
            </div>
          </div>
          <Examples ids={bodyIds} values={draft.bodySamples} change={value => change('bodySamples', value)} kind="body" />
          <details className={sections}>
            <summary className="cursor-pointer text-sm font-semibold">Footer <span className={'font-normal ' + muted}>(optional)</span>
              {draft.footer && <span className={'ml-2 inline-block max-w-36 truncate align-bottom text-xs font-normal ' + muted}>{draft.footer}</span>}
              {campaign && invalidFooter && <span className={'block ' + alertColor}>{invalidFooter}</span>}
            </summary>
            <label className="mt-2 grid gap-1 text-xs">Footer text<input data-field="footer" className={field} value={draft.footer}
              onFocus={event => { event.currentTarget.dataset.previousFooter = draft.footer; }}
              onBlur={event => { if (campaign && event.currentTarget.dataset.previousFooter !== draft.footer) revealPreviewEnd(); }}
              onChange={event => change('footer', event.target.value)} /></label>
            <div className="flex justify-between gap-2"><span className={alertColor}>{invalidFooter}</span><span className={'text-xs ' + muted}>{characterCount(draft.footer)} / {builderLimits.footer}</span></div>
          </details>
          <ButtonEditor items={draft.buttons} category={draft.category} change={value => change('buttons', value)}
            error={campaign && (invalidButton?.error.message || invalidGroup)} onAdd={campaign ? revealPreviewEnd : undefined} />
        </fieldset>
      </form>
      <aside ref={previewPane} aria-label="Preview and validation" className={"min-h-0 min-w-0 space-y-2.5 border-t border-slate-700 px-3 py-2 " +
        (campaign ? "@3xl:overflow-y-auto @3xl:border-t-0 @3xl:px-4" : "@2xl:overflow-y-auto @2xl:border-t-0 @2xl:px-4")}>
        {campaign && <h4 className="mx-auto w-full max-w-lg text-sm font-semibold">WhatsApp preview</h4>}
        <WhatsAppPreview template={draft} header={header} preview={preview} accounts={accounts} />
        <section aria-label="Before You Submit" className={sections + ' mx-auto w-full max-w-lg'}>
          <h4 className="text-sm font-semibold">{campaign ? (incomplete ? incomplete + (incomplete === 1 ? ' check remaining' : ' checks remaining') : checks.length + ' of ' + checks.length + ' checks passed') : 'Before You Submit'}</h4>
          {campaign && incomplete > 0 && <p className={'mt-1 text-xs wrap-anywhere ' + muted}>{issues.map(check => check.label).join(' · ')}</p>}
          {campaign ? <details className="mt-1">
            <summary className={inline + ' cursor-pointer'}>View validation checklist</summary>
            <ValidationChecks checks={checks} onFocus={focusField} />
          </details> : <ValidationChecks checks={checks} onFocus={focusField} />}
          <p className={'mt-2 text-xs ' + muted}>These checks cover form requirements. Meta approval is separate.</p>
        </section>
      </aside>
    </div>
    <footer className={'shrink-0 border-t px-3 py-2 @lg:px-4 ' + border}>
      {error && <p role="alert" className="mb-1 text-xs text-red-700 dark:text-red-300">{error} Retry using the same action.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button + ' py-1.5'} onClick={onClose} disabled={busy}>Cancel</button>
        <span className={'mr-auto text-xs ' + muted} aria-live="polite">{progress !== null ? 'Mock upload ' + progress + '%' : busy ? 'Saving…' : incomplete ? incomplete + ' checks remaining' : 'Ready for mock submission'}</span>
        {progress !== null && <progress aria-label="Mock upload progress" className="w-14 accent-teal-700 dark:accent-teal-300" value={progress} max="100" />}
        <button form={formId} type="submit" value="draft" className={button + ' py-1.5 disabled:opacity-50'} disabled={busy || !canSave}>Save Draft</button>
        <button form={formId} type="submit" value="approval" className={primary + ' py-1.5 disabled:opacity-50'} disabled={busy || Boolean(incomplete)}>Submit for Approval</button>
      </div>
    </footer>
  </section>;
}

function ValidationChecks({ checks, onFocus }) {
  return <ul className="mt-1 grid gap-1 text-xs">
            {checks.map(check => <li key={check.label}>{check.error
              ? <button type="button" title={check.error} className="text-left text-amber-800 hover:underline dark:text-amber-200" onClick={() => onFocus(check.field)}>○ {check.label} <span className={muted}>· {check.error}</span></button>
              : <span className="text-emerald-700 dark:text-emerald-300">✓ {check.label}</span>}</li>)}
  </ul>;
}
