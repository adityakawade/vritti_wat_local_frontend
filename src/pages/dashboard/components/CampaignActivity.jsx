import { compactField } from "../../../components/ui/controlStyles.js";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { localDateKey } from "../../../services/searchValues.js";

const CampaignActivity = ({ campaigns }) => {
  const [days, setDays] = useState(7);
  const totals = new Map();
  for (const campaign of campaigns) {
    const day = localDateKey(campaign.completedAt ?? campaign.createdAt ?? "");
    if (day) totals.set(day, (totals.get(day) ?? 0) + (campaign.sent ?? 0));
  }
  const hasActivity = totals.size > 0;
  const chartData = [...totals.keys()].sort().slice(-days).map(day => ({ day, sent: totals.get(day) }));

  return (
    <section className="section-panel">
      <div className="section-toolbar mb-3">
        <div>
          <h2 className="section-heading">Campaign Activity</h2>
          <p className="text-sm text-muted">Messages sent per day</p>
        </div>
        {hasActivity && <select
          aria-label="Campaign activity date range"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          className={compactField}
        >
          <option value={7}>Last 7 active days</option>
          <option value={14}>Last 14 active days</option>
        </select>}
      </div>
      {hasActivity ? <div className="h-64">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={chartData}>
            <CartesianGrid stroke="var(--color-slate-700)" vertical={false} />
            <XAxis dataKey="day" stroke="var(--color-muted)" tick={{ fontSize: 12 }} minTickGap={16} />
            <YAxis stroke="var(--color-muted)" tick={{ fontSize: 12 }} width={40} />
            <Tooltip
              contentStyle={{ backgroundColor: "var(--color-field)", border: "1px solid var(--color-slate-600)", borderRadius: 8 }}
              itemStyle={{ color: "var(--color-primary)" }}
            />
            <Line dataKey="sent" name="Messages sent" stroke="var(--color-primary)" strokeWidth={3} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div> : <p className="empty-message">No campaign activity yet.</p>}
    </section>
  );
};

export default CampaignActivity;
