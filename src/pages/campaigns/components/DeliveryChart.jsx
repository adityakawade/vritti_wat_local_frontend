import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { outcomes } from "../campaignReport.js";

const DeliveryChart = ({ recipients }) => {
  const total = recipients.length;
  const counts = recipients.reduce((result, { status }) => {
    result[status] = (result[status] ?? 0) + 1;
    return result;
  }, {});
  const chartData = Object.entries(outcomes).map(([status, { label, color }]) => ({
    name: label,
    value: counts[status] ?? 0,
    fill: color,
  }));

  return (
    <section className="section-panel">
      <h3 className="section-heading">Delivery breakdown</h3>
      {total === 0 ? (
        <p className="mt-4 text-sm text-muted">Delivery data will appear here when available.</p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="relative mx-auto h-52 w-52 max-w-full shrink-0 sm:mx-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={chartData.filter(({ value }) => value > 0)}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="57%"
                  outerRadius="87%"
                  paddingAngle={3}
                  stroke="none"
                />
                <Tooltip
                  contentStyle={{ backgroundColor: "var(--color-field)", borderColor: "var(--color-slate-600)", borderRadius: 8 }}
                  itemStyle={{ color: "var(--color-content)" }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <p className="text-2xl font-semibold tabular-nums">{total}</p>
              <p className="text-xs text-muted">Recipients</p>
            </div>
          </div>
          <dl className="grid min-w-36 flex-1 gap-3">
            {chartData.map(({ name, value, fill }) => (
              <div key={name} className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-sm text-muted">
                  <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: fill }} />
                  {name}
                </dt>
                <dd className="text-sm font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
};

export default DeliveryChart;
