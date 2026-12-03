import { CalendarDays, Clock3, FileText, Inbox, Megaphone, MessageSquare, Receipt, UserCheck, Wallet } from "lucide-react";
import { Link } from "react-router-dom";

const metricIcons = {
  messages: MessageSquare,
  assigned: UserCheck,
  inbox: Inbox,
  clock: Clock3,
  campaign: Megaphone,
  calendar: CalendarDays,
  template: FileText,
  receipt: Receipt,
  wallet: Wallet,
};

const MetricGroup = ({ title, Icon, metrics }) => (
  <section >
    <h2 className="mb-3 section-heading flex items-center gap-2">
      <Icon size={19} className="text-primary" aria-hidden="true" />
      {title}
    </h2>
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
      {metrics.map(({ icon, label, value, detail, to }) => {
        const MetricIcon = metricIcons[icon];
        return (
          <div key={label} className={"section-panel" + (to ? " relative hover:border-primary" : "")}>
            <dt className="flex items-start justify-between gap-2 text-sm text-muted">
              {to ? (
                <Link to={to} className="text-primary underline underline-offset-4 after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-primary">
                  {label}
                </Link>
              ) : label}
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-teal-950 text-teal-200">
                <MetricIcon size={17} aria-hidden="true" />
              </span>
            </dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
            {detail && <dd className="mt-1 text-sm text-muted">{detail}</dd>}
          </div>
        );
      })}
    </dl>
  </section>
);

export default MetricGroup;
