import { useState } from "react";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import { quietButton } from "../../../components/ui/controlStyles.js";
import { Badge } from "../../templates/templateUi.jsx";
import { audienceSegment, optedInSegment } from "../campaignAudience.js";
import { formatEstimatedCampaignCost } from "../campaignDisplay.js";
import { templateStatusLabel } from "../campaignTemplateChoices.js";
import "./confirmCampaign.css";

const tagsPerPage = 8;
const count = value => value.toLocaleString();

function ReviewFields({ entries, className }) {
  return <dl className={className}>
    {entries.map(([label, value, emphasis]) => <div key={label} className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={"mt-0.5 wrap-anywhere " + (emphasis ?? "font-medium")}>{value}</dd>
    </div>)}
  </dl>;
}

function ReviewHeading({ title, onEdit, busy }) {
  return <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2">
    <h3 className="section-heading">{title}</h3>
    <button type="button" className={quietButton + " text-sm font-medium text-primary disabled:opacity-50"} aria-label={`Edit ${title}`}
      onClick={onEdit} disabled={busy}>Edit</button>
  </div>;
}

function SelectedGroups({ groups, metadata, segments }) {
  const [currentPage, setPage] = useState(1);
  const selected = new Set(groups);
  const labels = metadata.tagGroups.filter(({ id }) => selected.has(id));
  labels.push(...segments.filter(({ id }) => selected.has(id)));
  if (selected.has(optedInSegment)) labels.push(audienceSegment(metadata));
  const pages = Math.max(1, Math.ceil(labels.length / tagsPerPage));
  const page = Math.min(currentPage, pages);
  const start = (page - 1) * tagsPerPage;
  return <div className="mb-3">
    <p className="text-xs text-muted">Selected tags and groups</p>
    {labels.length ? <>
      <ul aria-label="Selected tags and groups" className="mt-0.5 grid gap-1 text-sm font-medium">
        {labels.slice(start, start + tagsPerPage).map(({ id, name }) => <li key={id} className="wrap-anywhere">{name}</li>)}
      </ul>
      {pages > 1 && <div role="group" aria-label="Selected tag pages" className="mt-1 text-xs">
        <PageNavigation page={page} pages={pages} onPage={setPage} />
      </div>}
    </> : <p className="mt-0.5 text-sm">None selected</p>}
  </div>;
}

export default function ConfirmCampaign({ headingRef, name, audience, groups, contactCount, metadata, segments, template, sender, preview,
  timing, date, rate, retry, busy, onEdit, children }) {
  const status = templateStatusLabel(template?.status);
  return <>
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
      <h2 ref={headingRef} tabIndex={-1} className="section-heading">Confirm campaign</h2>
      <span className="text-xs text-muted">Final review</span>
    </div>
    <div role="region" aria-label="Campaign review" tabIndex={0}
      className="confirm-review-scroll audience-scrollbar grid min-h-0 min-w-0 flex-1 content-start gap-3 overflow-y-auto overscroll-contain pr-1 focus-visible:-outline-offset-2">
      <ReviewFields className="inset-panel grid grid-cols-2 gap-3 text-sm sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]"
        entries={[
          ["Campaign name", name.trim() || "—", "text-base font-semibold"],
          ["Eligible recipients", audience ? count(audience.count) : "—", "text-lg font-semibold tabular-nums text-primary"],
          ["Estimated demo cost", audience ? formatEstimatedCampaignCost(audience.count) : "—", "text-lg font-semibold tabular-nums"],
        ]} />
      <div className={"grid grid-cols-1 items-start gap-4 " + (preview ? "md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "")}>
        <div className="@container grid min-w-0 grid-cols-1 gap-3">
          <section aria-label="Audience summary">
            <ReviewHeading title="Audience" onEdit={() => onEdit(0)} busy={busy} />
            <SelectedGroups groups={groups} metadata={metadata} segments={segments} />
            <ReviewFields className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm tabular-nums"
              entries={[
                ["Selected groups", count(groups.length)],
                ["Individual contacts", count(contactCount)],
                ["Duplicates", audience ? count(audience.totalEntries - audience.count) : "—"],
                ["Ineligible contacts", audience ? count(audience.ineligible ?? 0) : "—"],
              ]} />
          </section>
          <div className="grid min-w-0 grid-cols-1 gap-3 border-t border-slate-700 pt-2 @sm:grid-cols-2">
            <section aria-label="Template summary" className="min-w-0">
              <ReviewHeading title="Template" onEdit={() => onEdit(1)} busy={busy} />
              <ReviewFields className="grid gap-2 text-sm" entries={[
                ["Template name", template?.name ?? "Unavailable"],
                ["Status", template?.status ? <Badge status={status} /> : status],
                ["WhatsApp sender", sender?.number ?? "Unavailable"],
              ]} />
            </section>
            <section aria-label="Schedule summary" className="min-w-0 border-t border-slate-700 pt-2 @sm:border-t-0 @sm:border-l @sm:pt-0 @sm:pl-3">
              <ReviewHeading title="Schedule" onEdit={() => onEdit(2)} busy={busy} />
              <ReviewFields className="grid gap-2 text-sm" entries={[
                ["When", timing === "later" ? "Schedule for later" : "Queue now"],
                ...(timing === "later" ? [["Scheduled date and time", date ? new Date(date).toLocaleString() : "No date selected"]] : []),
                ["Send rate", `${rate} messages/sec`],
                ["Next-day retry", retry ? "Requested" : "Off"],
              ]} />
            </section>
          </div>
        </div>
        {preview && <section aria-label="Campaign WhatsApp preview" className="grid min-w-0 grid-cols-1 gap-2">
          <h3 className="section-heading mx-auto w-full max-w-lg">WhatsApp preview</h3>
          {preview}
        </section>}
      </div>
      <p className="text-sm text-muted">Demo only. Queueing and scheduling save a send plan in this browser.</p>
    </div>
    {children}
  </>;
}
