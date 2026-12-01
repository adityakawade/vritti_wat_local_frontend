import { useEffect, useState } from "react";
import { Activity, MessageSquare, TriangleAlert } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { campaignsForOrganization, loadCampaigns } from "../../services/demoCampaigns.js";
import { loadTemplates, templateCatalogEvent, templatesForOrganization } from "../../services/demoTemplates.js";
import { whatsAppAccountsForOrganization } from "../../services/demoSettings.js";
import { localDateKey } from "../../services/searchValues.js";
import CampaignActivity from "./components/CampaignActivity.jsx";
import MetricGroup from "./components/MetricGroup.jsx";
import RecentCampaigns from "./components/RecentCampaigns.jsx";

const inboxMetrics = [
  { icon: "messages", label: "Open Conversations", value: 0, to: "/inbox?status=open" },
  { icon: "assigned", label: "Assigned to Me", value: 0 },
  { icon: "inbox", label: "Unassigned", value: 0 },
  { icon: "clock", label: "Windows Closing Soon", value: 0 },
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
  const campaigns = campaignsForOrganization(loadCampaigns(), settings.organizationId);
  const today = localDateKey();
  const month = today.slice(0, 7);
  const activity = campaigns.filter(({ sent, costInPaise }) => sent > 0 || costInPaise > 0);
  const spend = period => currency.format(activity.reduce((total, campaign) =>
    localDateKey(campaign.completedAt ?? campaign.createdAt ?? "").startsWith(period)
      ? total + (campaign.costInPaise ?? 0) : total, 0) / 100);
  const metrics = [
    { icon: "campaign", label: "Queued Campaigns", value: campaigns.filter(({ status }) => status === "queued").length },
    { icon: "calendar", label: "Scheduled", value: campaigns.filter(({ status }) => status === "scheduled").length },
    { icon: "template", label: "Templates in Review", value: templatesForOrganization(templates, settings.organizationId).filter(({ status }) => status === "pending").length },
    { icon: "receipt", label: "Spend Today", value: spend(today) },
    { icon: "wallet", label: "Spend This Month", value: spend(month) },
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

    <MetricGroup title="Inbox Overview" Icon={MessageSquare} metrics={inboxMetrics} />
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
