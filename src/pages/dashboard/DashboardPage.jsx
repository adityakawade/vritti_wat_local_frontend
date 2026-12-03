import { useEffect, useState } from "react";
import { Activity, MessageSquare, TriangleAlert } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { campaignsForOrganization, loadCampaigns } from "../../services/demoCampaigns.js";
import { loadTemplates, templateCatalogEvent, activeTemplatesForOrganization } from "../../services/demoTemplates.js";
import { loadSettings, whatsAppAccountsForOrganization } from "../../services/demoSettings.js";
import { listInboxThreads } from "../../services/inboxStore.js";
import { loadInbox } from "../../services/demoInbox.js";
import { inboxActor, inboxEvent, summarizeThread, threadIdentity } from "../../services/inboxModel.js";
import { normalizePhone } from "../contacts/contactData.js";
import { dashboardInboxCounts } from "./dashboardInbox.js";
import { localDateKey } from "../../services/searchValues.js";
import CampaignActivity from "./components/CampaignActivity.jsx";
import MetricGroup from "./components/MetricGroup.jsx";
import RecentCampaigns from "./components/RecentCampaigns.jsx";

const inboxMetrics = [
  { icon: "messages", label: "Open Conversations", to: "/inbox?status=open" },
  { icon: "assigned", label: "Assigned to Me", to: "/inbox?assignment=me&activity=active" },
  { icon: "inbox", label: "Unassigned", to: "/inbox?assignment=unassigned&activity=active" },
  { icon: "clock", label: "Windows Closing Soon", to: "/inbox?status=closing-soon" },
];
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const DashboardPage = () => {
  const { settings } = useOutletContext();
  const [templates, setTemplates] = useState(loadTemplates);
  useEffect(() => {
    const refresh = () => setTemplates(loadTemplates());
    window.addEventListener(templateCatalogEvent, refresh);
    return () => window.removeEventListener(templateCatalogEvent, refresh);
  }, []);
  const { organizationId } = settings;
  const [inbox, setInbox] = useState(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let active = true;
    let revision = 0;
    async function refresh(event) {
      if (event?.detail?.organizationId && event.detail.organizationId !== organizationId) return;
      const current = ++revision;
      try {
        const stored = await listInboxThreads(organizationId);
        const ids = new Set(stored.map(({ id }) => id));
        const legacyMemberId = loadSettings().members?.find(member => member.status === "Active")?.id;
        const legacy = loadInbox(organizationId).flatMap(thread => {
          const phone = normalizePhone(thread.phone);
          const id = phone && thread.senderId != null ? threadIdentity(phone, thread.senderId) : thread.id;
          const assignedTo = thread.assignedTo === "me" ? legacyMemberId : thread.assignedTo;
          return ids.has(id) ? [] : [summarizeThread({ ...thread, id, organizationId, assignedTo }, thread.messages ?? [])];
        });
        if (active && current === revision) setInbox({ organizationId, threads: [...stored, ...legacy] });
      } catch {
        if (active && current === revision) setInbox({ organizationId, error: true });
      }
    }
    void refresh();
    const timer = setInterval(() => setNow(Date.now()), 15000);
    window.addEventListener(inboxEvent, refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener(inboxEvent, refresh);
    };
  }, [organizationId]);
  const currentInbox = inbox?.organizationId === organizationId ? inbox : null;
  const inboxTotals = currentInbox?.threads && dashboardInboxCounts(currentInbox.threads, organizationId, inboxActor(settings), now);
  const campaigns = campaignsForOrganization(loadCampaigns(), settings.organizationId);
  const today = localDateKey();
  const month = today.slice(0, 7);
  const activity = campaigns.filter(({ sent, costInPaise }) => sent > 0 || costInPaise > 0);
  const spend = period => currency.format(activity.reduce((total, campaign) =>
    localDateKey(campaign.completedAt ?? campaign.createdAt ?? "").startsWith(period)
      ? total + (campaign.costInPaise ?? 0) : total, 0) / 100);
  const metrics = [
    { icon: "campaign", label: "Queued Campaigns", to: "/campaigns?status=queued", value: campaigns.filter(({ status }) => status === "queued").length },
    { icon: "calendar", label: "Scheduled", to: "/campaigns?status=scheduled", value: campaigns.filter(({ status }) => status === "scheduled").length },
    { icon: "template", label: "Templates in Review", to: "/templates?status=pending", value: activeTemplatesForOrganization(templates, settings.organizationId).filter(({ status }) => status === "pending").length },
    { icon: "receipt", label: "Spend Today", value: spend(today), detail: "Demo campaign data" },
    { icon: "wallet", label: "Spend This Month", value: spend(month), detail: "Demo campaign data" },
  ];
  const sendingNumbers = whatsAppAccountsForOrganization(settings).flatMap(({ numbers }) => numbers);
  const needsAttention = sendingNumbers.some(({ connection }) => connection !== "Connected");
  return (
  <div className="workspace-layout">
    {needsAttention && <section aria-label="Sender alerts" className="grid gap-3 sm:grid-cols-2">
      <div className="flex gap-2 rounded-lg border border-red-900 bg-red-950/40 p-3">
        <TriangleAlert size={20} className="shrink-0 text-red-300" aria-hidden="true" />
        <div>
          <h2 className="font-semibold text-red-200">Sending number needs attention</h2>
          <p className="mt-1 text-sm text-muted">Check the configured sending numbers.</p>
          <a href="#number-health" className="mt-2 inline-block text-sm text-primary underline underline-offset-4">
            View number health
          </a>
        </div>
      </div>
    </section>}

    <MetricGroup title="Inbox Overview" Icon={MessageSquare} metrics={inboxMetrics.map((metric, index) => ({ ...metric, value: inboxTotals?.[index] ?? "—" }))} />
    {currentInbox?.error && <p role="alert" className="text-sm text-muted">Inbox totals could not be loaded.</p>}
    <MetricGroup title="Activity & Spend" Icon={Activity} metrics={metrics} />

    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <CampaignActivity campaigns={activity} />
      <section id="number-health" className="section-panel">
        <h2 className="section-heading">Number Health</h2>
        <ul className="mt-2 divide-y divide-slate-700">
          {sendingNumbers.map(({ id, number, quality, connection }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div>
                <p className="font-medium">{number}</p>
                <p className="mt-1 text-muted">{connection}</p>
              </div>
              <span className="status-badge bg-emerald-950 text-emerald-200">Quality: {quality}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
    <RecentCampaigns />
  </div>
  );
};

export default DashboardPage;
