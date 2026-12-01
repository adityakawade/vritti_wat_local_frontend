import { useMemo, useState } from "react";
import { Download, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { Modal } from "../../../components/ui/Modal.jsx";
import { compactButton } from "../../../components/ui/controlStyles.js";
import { FormattedBody } from "../../templates/components/WhatsAppPreview.jsx";
import { buttonLabel, restoreButtons } from "../../templates/builderModel.js";
import { fileSize, mediaDuration, useMediaUrl } from "../../templates/templateMedia.js";

export function InboxAttachment({ attachment, file, organizationId }) {
  const id = attachment?.id;
  const owner = attachment?.organizationId;
  const media = useMemo(() => file ? { source: "file", file } : id && (!owner || owner === organizationId)
    ? { source: "saved", reference: { id, organizationId: owner } } : null, [file, id, owner, organizationId]);
  const { url, error, mime } = useMediaUrl(media);
  const [expanded, setExpanded] = useState(false);
  const [duration, setDuration] = useState(null);
  const [failed, setFailed] = useState(false);
  const name = file?.name ?? attachment?.name ?? (typeof attachment === "string" ? attachment : attachment && "Attachment");
  const type = attachment?.type ?? (file?.type.startsWith("image/") ? "image" : file?.type.startsWith("video/") ? "video" : "document");
  const size = file?.size ?? attachment?.size;
  if (!name) return null;
  if (!media || error) return <p className="text-xs text-muted wrap-anywhere">Media unavailable · {name}</p>;
  if (!url) return <p role="status" className="text-xs text-muted">Loading attachment...</p>;
  return <div className="my-1 grid max-w-72 min-w-0 gap-1">
    {type === "image" && !failed && <button type="button" onClick={() => setExpanded(true)} aria-label={"Preview " + name} className="w-fit max-w-full rounded">
      <img src={url} alt={name} loading="lazy" onError={() => setFailed(true)} className="max-h-44 max-w-full rounded object-contain" />
    </button>}
    {type === "video" && !failed && <video src={url} controls playsInline preload="metadata" aria-label={name}
      onError={() => setFailed(true)} onLoadedMetadata={event => setDuration(event.currentTarget.duration)} className="max-h-44 w-full rounded bg-black" />}
    {failed && <p className="text-xs text-muted">Preview unavailable. Download the file to open it.</p>}
    <div className="flex min-w-0 items-center gap-1.5 rounded border border-slate-700 bg-panel px-2 py-1 text-xs">
      {type === "document" && <FileText size={15} className="shrink-0 text-primary" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <p className="truncate" title={name}>{name}</p>
        <p className="text-muted">{[type === "document" && (attachment?.mime ?? file?.type), Number.isFinite(size) && fileSize(size),
          Number.isFinite(duration) && mediaDuration(duration)].filter(Boolean).join(" · ")}</p>
      </div>
      {type === "document" && mime === "application/pdf" && <a className="text-primary underline" href={url} target="_blank" rel="noreferrer">Open</a>}
      <a className={compactButton} href={url} download={name} aria-label={"Download " + name}><Download size={14} /></a>
    </div>
    {expanded && <Modal title={name} wide onClose={() => setExpanded(false)}>
      <img src={url} alt={name} className="mx-auto max-h-[75dvh] max-w-full object-contain" />
    </Modal>}
  </div>;
}

function highlight(text, query) {
  if (!query) return text;
  const terms = text.toLowerCase().includes(query) ? [query] : query.split(/\s+/);
  const escaped = terms.filter(Boolean).map(term => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const expression = new RegExp(escaped.join("|"), "giu");
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(expression)) {
    parts.push(text.slice(start, match.index));
    parts.push(<mark key={match.index} className="rounded bg-amber-950 text-amber-200">{match[0]}</mark>);
    start = match.index + match[0].length;
  }
  return [...parts, text.slice(start)];
}

export function InboxMessageContent({ message, organizationId, query }) {
  const { template, attachment, campaignId, campaignName } = message;
  const buttons = restoreButtons(template?.buttons).map(entry => buttonLabel(entry) || entry.text).filter(Boolean);
  const renderText = query ? value => highlight(value, query) : undefined;
  return <>
    {campaignId && <Link className="block truncate text-xs text-primary underline" to={"/campaigns/" + encodeURIComponent(campaignId)}>{campaignName || "Campaign"}</Link>}
    {template?.name && <p className="text-xs font-semibold text-muted">{template.name}</p>}
    {template?.header && <div className="font-semibold"><FormattedBody body={template.header} renderText={renderText} /></div>}
    {(template?.media || attachment) && <InboxAttachment attachment={template?.media ?? attachment} organizationId={organizationId} />}
    {(template?.body || message.text) && <FormattedBody body={template?.body || message.text} renderText={renderText} />}
    {!template?.body && !message.text && !attachment && !template?.media &&
      <p className="text-xs text-muted">{message.type === "template" ? "Historical template content unavailable" : "Unsupported message"}</p>}
    {template?.footer && <p className="text-xs text-muted">{highlight(template.footer, query)}</p>}
    {buttons.length > 0 && <ul aria-label="Sent template buttons" className="mt-1 divide-y divide-slate-700 rounded border border-slate-700">
      {buttons.map((label, index) => <li key={index} className="px-2 py-1 text-center text-xs text-primary">{label}</li>)}
    </ul>}
  </>;
}
