import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2 } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { buttonLabel, buttonTypes, interpolate, restoreButtons, sampleValue } from '../builderModel.js';
import { fileSize, mediaDuration, useMediaUrl } from '../templateMedia.js';
import { restoreHeader } from '../headerModel.js';
import { parseWhatsApp } from '../whatsappFormatting.js';

function Inline({ nodes, samples, renderText }) {
  return nodes.map((node, index) => {
    if (node.kind === 'text') return renderText ? <span key={index}>{renderText(node.text)}</span> : node.text;
    if (node.kind === 'variable') {
      const value = sampleValue(samples, node.name).trim() || node.text;
      return renderText ? <span key={index}>{renderText(value)}</span> : value;
    }
    if (node.kind === 'code' || node.kind === 'monospace') return <code key={index}
      className={'font-mono text-[0.93em] ' + (node.kind === 'code' ? 'rounded bg-gray-100 px-0.5' : '')}>{renderText ? renderText(interpolate(node.text, samples)) : interpolate(node.text, samples)}</code>;
    const Tag = node.kind === 'strong' ? 'strong' : node.kind === 'italic' ? 'em' : 's';
    return <Tag key={index}><Inline nodes={node.children} samples={samples} renderText={renderText} /></Tag>;
  });
}

export function FormattedBody({ body, samples = {}, renderText }) {
  const lines = useMemo(() => parseWhatsApp(body), [body]);
  const blocks = [];
  for (const line of lines) {
    const previous = blocks.at(-1);
    if (line.kind !== 'paragraph' && previous?.kind === line.kind) previous.lines.push(line);
    else blocks.push({ kind: line.kind, lines: [line] });
  }

  return <div dir="auto" className="whitespace-pre-wrap wrap-anywhere">
    {blocks.map(({ kind, lines }, index) => {
      if (kind === 'paragraph') return <div key={index} className="min-h-[1lh]"><Inline nodes={lines[0].content} samples={samples} renderText={renderText} /></div>;
      if (kind === 'quote') return <blockquote key={index} className="border-s-2 border-emerald-600/60 ps-2 text-slate-700">
        {lines.map((line, i) => <div key={i}><Inline nodes={line.content} samples={samples} renderText={renderText} /></div>)}
      </blockquote>;
      const List = kind === 'numbered' ? 'ol' : 'ul';
      return <List key={index} className="space-y-0.5" role="list">
        {lines.map((line, i) => <li key={i} className="flex gap-1.5">
          <span className="shrink-0 text-slate-700">{kind === 'numbered' ? line.number + '.' : '•'}</span>
          <span className="min-w-0"><Inline nodes={line.content} samples={samples} renderText={renderText} /></span>
        </li>)}
      </List>;
    })}
  </div>;
}

function MediaPlayer({ kind, name, url }) {
  const [seconds, setSeconds] = useState(null);
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="text-xs text-gray-600">This browser could not preview the selected {kind}.</p>;
  const onError = () => setFailed(true);
  const recordDuration = ({ currentTarget }) => {
    if (Number.isFinite(currentTarget.duration)) setSeconds(currentTarget.duration);
  };
  const duration = seconds != null && <span className="text-[11px] text-gray-600 tabular-nums">{mediaDuration(seconds)}</span>;
  const visual = "block h-auto max-w-full rounded-md object-contain";

  if (kind === 'image') return <img src={url} alt={name} onError={onError} className={visual} />;

  if (kind === 'audio') return <div className="min-w-0 rounded-md bg-gray-100 p-1.5">
    <audio controls preload="metadata" src={url} aria-label={name} onLoadedMetadata={recordDuration} onError={onError} className="h-8 w-full" />
    {duration}
  </div>;

  return <div className="space-y-0.5">
    <video src={url} controls playsInline preload="auto" aria-label={name} onLoadedMetadata={recordDuration} onError={onError}
      className={visual + " bg-slate-950"} />
    {duration}
  </div>;
}

// Audio is available to message previews that support it. Template headers only pass their existing formats.
function MobileMessageMedia({ kind, media, preview }) {
  if (!media) return null;
  const file = media.source === 'file'
    ? { name: media.file.name, mime: media.file.type, size: media.file.size }
    : media.reference;
  if (preview.error) return <p className="text-xs text-gray-600">{preview.error}</p>;
  if (kind === 'document') {
    const type = file.mime === 'application/pdf' ? 'PDF' : file.name.split('.').at(-1)?.toUpperCase() || file.mime;
    return <div className="flex min-w-0 items-center gap-2 rounded-md bg-gray-100 p-2">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0 text-teal-800" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6"/>
      </svg>
      <div className="min-w-0">
        <p className="text-xs font-semibold wrap-anywhere">{file.name}</p>
        <p className="text-[11px] text-gray-600 wrap-anywhere">{type} · {fileSize(file.size)}</p>
      </div>
    </div>;
  }
  return preview.url ? <MediaPlayer key={preview.url} kind={kind} name={file.name} url={preview.url} /> : null;
}

function MessageFrame({ template, header, preview, accounts, fill, frameRef, onExpand }) {
  const account = accounts.find(item => item.id === template.accountId);
  return <section ref={frameRef} aria-label="WhatsApp message" className={
    "mx-auto flex w-full min-w-0 max-w-lg shrink-0 flex-col overflow-clip rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950" +
    (fill ? " grow" : "")
  }>
    <header className="flex shrink-0 items-center gap-2 bg-emerald-800 px-3 py-2 text-white">
      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-700 text-xs font-bold">{account?.name.charAt(0) || 'W'}</span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{account?.name ?? 'WhatsApp preview'}</p>
        {account && <p className="text-xs text-emerald-100">{account.phone}</p>}
      </div>
      {onExpand && <button type="button" aria-haspopup="dialog" title="Expand preview" onClick={onExpand}
        className="ml-auto grid size-8 shrink-0 place-items-center rounded-md hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-white">
        <Maximize2 size={15} aria-hidden="true" /><span className="sr-only">Expand preview</span>
      </button>}
    </header>
    <div aria-label="Mobile conversation" className="grow p-2.5">
      <div className="w-fit max-w-[88%] min-w-0 space-y-1.5 rounded-lg rounded-tl-none bg-white px-2.5 py-2 text-sm leading-[1.35] text-slate-900 shadow-sm">
        {header.format === 'text' && header.text && <p dir="auto" className="font-semibold wrap-anywhere">{interpolate(header.text, template.headerSamples)}</p>}
        {header.format !== 'text' && header.format !== 'none' && <MobileMessageMedia kind={header.format} media={header.media} preview={preview} />}
        {!header.media && ['image', 'video', 'document'].includes(header.format) && template.headerFileName && <p className="rounded bg-gray-100 p-2 text-xs wrap-anywhere">{template.headerFileName}</p>}
        <FormattedBody body={template.body || 'Your message appears here.'} samples={template.bodySamples} />
        {template.footer && <p dir="auto" className="text-xs wrap-anywhere text-gray-600">{template.footer}</p>}
        <p className="text-right text-[10px] text-gray-600"><time dateTime="10:30">10:30</time></p>
        {restoreButtons(template.buttons).map((item, index) => {
          const option = buttonTypes.find(type => type.value === item.type);
          return <p className="border-t border-emerald-100 pt-1.5 text-center text-xs font-semibold text-teal-800 wrap-anywhere" key={item.id ?? index}>
            <span aria-hidden="true" className="mr-1">{option?.icon}</span>{buttonLabel(item) || option?.label}
          </p>;
        })}
      </div>
    </div>
  </section>;
}

export function WhatsAppPreview({ template, header, preview, accounts = [], fill = false }) {
  const [expanded, setExpanded] = useState(false);
  const inline = useRef(null);
  const message = { template, header, preview, accounts };

  return <>
    <MessageFrame {...message} fill={fill} frameRef={inline} onExpand={event => {
      event.currentTarget.focus({ preventScroll: true });
      inline.current?.querySelectorAll("video, audio").forEach(media => media.pause());
      setExpanded(true);
    }} />
    {expanded && createPortal(<div onKeyDown={event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setExpanded(false);
    }}>
      <Modal title="WhatsApp preview" wide onClose={() => setExpanded(false)}>
        <MessageFrame {...message} />
      </Modal>
    </div>, document.body)}
  </>;
}

export function SavedWhatsAppPreview({ template, accounts, fill }) {
  const { headerContent, headerFormat, headerText, header: legacyHeader } = template;
  const header = useMemo(() => restoreHeader({
    header: legacyHeader,
    headerContent: headerContent ?? (headerFormat ? { format: headerFormat, text: headerText ?? legacyHeader } : undefined),
  }), [headerContent, headerFormat, headerText, legacyHeader]);
  const preview = useMediaUrl(header.media);
  return <WhatsAppPreview template={template} header={header} preview={preview} accounts={accounts} fill={fill} />;
}

