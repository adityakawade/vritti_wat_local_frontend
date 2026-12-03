import DateRangePicker from "../../../components/ui/DateRangePicker.jsx";
import { dateRangeForPreset } from "../../../components/ui/dateRange.js";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { localDateKey } from "../../../services/searchValues.js";

const CampaignActivity = ({ campaigns }) => {
  const [range, setRange] = useState({ preset: "active-7" });
  const totals = new Map();
  for (const campaign of campaigns) {
    const day = localDateKey(campaign.completedAt ?? campaign.createdAt ?? "");
    if (day) totals.set(day, (totals.get(day) ?? 0) + (campaign.sent ?? 0));
  }
  const hasActivity = totals.size > 0;
  const dates = [...totals.keys()].sort();
  function resolvePreset(preset, now) {
    if (!preset.startsWith("active-")) return dateRangeForPreset(preset, now);
    return { from: dates.at(-Math.min(Number(preset.slice(7)), dates.length)), to: dates.at(-1) };
  }
  const activeDays = range.preset?.startsWith("active-") ? Number(range.preset.slice(7)) : 0;
  const chartDates = activeDays ? dates.slice(-activeDays)
    : dates.filter(day => (!range.from || day >= range.from) && (!range.to || day <= range.to));
  const chartData = chartDates.map(day => ({ day, sent: totals.get(day) }));

  return (
    <section className="section-panel">
      <div className="section-toolbar mb-3">
        <div>
          <h2 className="section-heading">Campaign Activity</h2>
          <p className="text-sm text-muted">Messages sent per day</p>
        </div>
        {hasActivity && <DateRangePicker label="Campaign activity date range"
          triggerLabel={activeDays ? "Last " + activeDays + " active days" : "Date range"}
          value={activeDays ? { preset: range.preset } : range}
          maxYear={Math.max(new Date().getFullYear(), Number(dates.at(-1)?.slice(0, 4)))}
          extraPresets={[["active-7", "Last 7 active days"], ["active-14", "Last 14 active days"]]}
          resolvePreset={resolvePreset} resetValue={{ preset: "active-7" }} onChange={setRange} />}
      </div>
      {chartData.length ? <div className="h-64">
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
      </div> : <p className="empty-message">{hasActivity ? "No campaign activity in this date range." : "No campaign activity yet."}</p>}
    </section>
  );
};

export default CampaignActivity;
