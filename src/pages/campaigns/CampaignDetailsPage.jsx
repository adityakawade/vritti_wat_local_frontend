import { compactButton } from "../../components/ui/controlStyles.js";
import PageNavigation from "../../components/ui/PageNavigation.jsx";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Link, useLocation, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { campaignDisplay, formatEstimatedCampaignCost } from "./campaignDisplay.js";
import { downloadCampaignReport, getDemoRecipients } from "./campaignReport.js";
import CampaignStatus from "./components/CampaignStatus.jsx";
import DeliveryChart from "./components/DeliveryChart.jsx";
import DeliveryReport from "./components/DeliveryReport.jsx";
import { loadTemplates } from "../../services/demoTemplates.js";
import { readAudienceSnapshot } from "../../services/audienceSnapshots.js";
import { contactPage } from "../contacts/contactQuery.js";
import { SavedWhatsAppPreview } from "../templates/components/WhatsAppPreview.jsx";

const panelClass = "section-panel";
const actionClass = compactButton;

function RecipientSendPlan({ recipients, rate }) {
  const [page, setPage] = useState(1);
  const size = 50;
  const result = contactPage(recipients, page, size);
  return <section className={panelClass}>
    <h3 className="section-heading">Recipient send plan</h3>
    {rate > 0 && <p className="mt-1 text-sm text-muted">Estimated duration of {Math.ceil(recipients.length / rate)} seconds at the configured rate.</p>}
    <div className="table-scroll mt-2 max-h-80" tabIndex={0} role="region" aria-label="Recipient send plan results">
      <table className="data-table">
        <thead className="sticky top-0"><tr>
          <th scope="col">Contact</th><th scope="col">Destination</th><th scope="col">Send second</th>
        </tr></thead>
        <tbody>{result.records.map(({ id, name, number }, index) => <tr key={id ?? number}>
          <td>{name || "Unnamed contact"}</td><td>{number}</td>
          <td>{rate > 0 ? Math.floor(((result.page - 1) * size + index) / rate) + 1 : "—"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {result.pages > 1 && <div className="pagination-bar justify-end">
      <PageNavigation page={result.page} pages={result.pages} onPage={setPage} />
    </div>}
  </section>;
}

const CampaignDetailsPage = () => {
  const { id } = useParams();
  const { state } = useLocation();
  const { campaigns, duplicateCampaign, queueDemoRetries } = useOutletContext();
  const navigate = useNavigate();
  const campaign = campaigns.find((record) => record.id === id);

  const [snapshotResult, setSnapshotResult] = useState(null);
  const snapshotId = campaign?.recipientSnapshot;
  const organizationId = campaign?.organizationId;
  useEffect(() => {
    if (!snapshotId) return;
    let active = true;
    readAudienceSnapshot("campaigns", organizationId, snapshotId).then(
      recipients => { if (active) setSnapshotResult({ snapshotId, recipients }); },
      () => { if (active) setSnapshotResult({ snapshotId }); },
    );
    return () => { active = false; };
  }, [organizationId, snapshotId]);
  const sendPlan = snapshotId && snapshotResult?.snapshotId === snapshotId ? snapshotResult.recipients : campaign?.recipients;

  if (!campaign) {
    return (
      <div className="grid gap-3">
        <p>Campaign not found.</p>
        <Link to="/campaigns" className="text-primary underline">Back to campaigns</Link>
      </div>
    );
  }

  const template = loadTemplates().find(record => String(record.id) === String(campaign.templateId));
  const display = campaignDisplay(campaign, template);
  const snapshot = campaign.templateSnapshot;
  const messageTemplate = snapshot && snapshot.updatedAt !== template?.updatedAt ? undefined : template;
  const message = {
    ...messageTemplate,
    ...(snapshot?.complete ? snapshot : {}),
    body: snapshot?.body ?? messageTemplate?.body ?? display.preview,
    bodySamples: { ...messageTemplate?.examples, ...messageTemplate?.bodySamples, first_name: campaign.firstName || "" },
  };
  const recipients = campaign.status === "completed" && campaign.templateSnapshot?.complete ? (sendPlan ?? []).filter(item => item.status !== "skipped") : getDemoRecipients(campaign);
  const archivedSkips = sendPlan?.filter(item => item.status === "skipped" && item.skipReason === "Contact archived").length ?? 0;
  const retryCount = recipients.filter(({ status }) => status === "capped").length;
  const queuedCount = recipients.filter(({ status }) => status === "queued").length;
  const details = [
    ["Template", template ? <Link className="text-primary underline" to={`/templates?preview=${encodeURIComponent(template.id)}`} state={state}>{display.templateName}</Link> : display.templateName],
    ["Sending number", display.number],
    ["Audience", display.audience],
    ...(campaign.audienceCount == null ? [] : [[campaign.executedAt ? "Eligible recipients at execution" : "Planned recipients", campaign.audienceCount.toLocaleString()]]),
    ...(campaign.messagesPerSecond ? [["Messages per second", campaign.messagesPerSecond]] : []),
    ...(campaign.retryCappedNextDay == null ? [] : [["Next-day retry", campaign.retryCappedNextDay ? "Requested" : "Off"]]),
    ["Scheduled", display.scheduled],
    ["Messages sent", campaign.sent],
  ];
  const duplicate = () => {
    const copy = duplicateCampaign(campaign);
    navigate(`/campaigns/new?draft=${encodeURIComponent(copy.id)}`);
  };

  return (
    <section className="workspace-layout">
      {state?.templateQuery && <Link to="/templates" state={state} className="w-fit text-sm text-primary underline">Back to templates</Link>}
      <Link to={state?.campaignListQuery ? `/campaigns?${state.campaignListQuery}` : "/campaigns"} state={state}
        className="w-fit text-sm text-primary underline underline-offset-4">Back to campaigns</Link>
      {state?.notice && <p role="status" className="text-sm text-emerald-200">{state.notice}</p>}
      {campaign.status === "draft" && <Link to={`/campaigns/new?draft=${encodeURIComponent(campaign.id)}`} className="w-fit text-sm text-primary underline">Resume draft</Link>}
      <div className="section-toolbar">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="section-heading wrap-anywhere">{campaign.name}</h2>
          <CampaignStatus status={campaign.status} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!recipients.length} onClick={() => downloadCampaignReport(campaign.id, recipients)} className={actionClass}>
            <Download size={16} aria-hidden="true" /> Export report (CSV)
          </button>
          <button type="button" onClick={duplicate} className={actionClass}>Duplicate</button>
        </div>
      </div>
      {archivedSkips > 0 && <p role="status" className="text-sm text-muted">{archivedSkips.toLocaleString()} recipients skipped because their contacts were archived.</p>}
      {campaign.resolveOnSchedule && <p className="text-sm text-muted">The audience will be resolved when this campaign is due.</p>}
      {campaign.executedAt && !campaign.audienceCount && <p role="status" className="text-sm text-muted">No eligible recipients were found at execution.</p>}
      {snapshotId && snapshotResult?.snapshotId === snapshotId && !sendPlan && <p role="alert" className="text-sm">The saved recipient snapshot is unavailable.</p>}
      <p className="text-sm text-muted">Sample delivery data</p>
      {retryCount > 0 && (
        <p className="rounded-lg bg-amber-950 px-4 py-3 text-sm text-amber-200">
          {retryCount} sample recipients were capped and are eligible for a demo retry.
        </p>
      )}
      {queuedCount > 0 && (
        <p role="status" className="rounded-lg bg-teal-950 px-4 py-3 text-sm text-teal-200">
          {queuedCount} sample recipients are queued for a demo retry.
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <DeliveryChart recipients={recipients} />
        <div className="workspace-layout">
          <section className={panelClass}>
            <h3 className="section-heading">Cost</h3>
            <dl className="mt-3 divide-y divide-slate-700 text-sm">
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-muted">Estimated</dt>
                <dd>{recipients.length ? formatEstimatedCampaignCost(recipients.length) : "—"}</dd>
              </div>
              <div className="flex justify-between gap-3 pt-2 font-medium"><dt>Actual</dt><dd>{display.cost}</dd></div>
            </dl>
          </section>
          <section className={panelClass}>
            <h3 className="section-heading">Campaign details</h3>
            <dl className="mt-3 space-y-2 text-sm">
              {details.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-muted">{label}</dt>
                  <dd className="min-w-0 text-right wrap-anywhere">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
      <DeliveryReport key={"delivery:" + campaign.id} recipients={recipients} retryCount={retryCount} onRetry={() => queueDemoRetries(campaign.id)} />
      {sendPlan?.length > 0 && <RecipientSendPlan key={"plan:" + campaign.id} recipients={sendPlan} rate={campaign.messagesPerSecond} />}
      {display.preview && (
        <section className={panelClass}>
          <h3 className="font-medium">Message preview</h3>
          <SavedWhatsAppPreview template={message} accounts={display.number !== "—" ? [{
            id: message.accountId, name: "WhatsApp preview", phone: display.number,
          }] : []} />
        </section>
      )}
    </section>
  );
};

export default CampaignDetailsPage;
