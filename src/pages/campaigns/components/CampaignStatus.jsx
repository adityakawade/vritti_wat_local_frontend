import { campaignStatuses } from "../campaignDisplay.js";

const colors = {
  completed: "bg-emerald-950 text-emerald-200",
  scheduled: "bg-teal-950 text-teal-200",
  queued: "bg-amber-950 text-amber-200",
  draft: "bg-slate-800 text-content",
};

const CampaignStatus = ({ status }) => (
  <span className={`status-badge whitespace-nowrap ${colors[status] ?? "bg-field text-muted"}`}>
    {campaignStatuses[status] ?? status}
  </span>
);

export default CampaignStatus;
