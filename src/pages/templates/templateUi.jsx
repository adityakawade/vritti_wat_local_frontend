const statusColors = {
  Approved: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300',
  Draft: 'bg-gray-100 text-gray-700 dark:bg-slate-700 dark:text-slate-200',
  Pending: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  Rejected: 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300',
  Disabled: 'bg-gray-200 text-gray-800 dark:bg-slate-700 dark:text-slate-200',
};

export function Badge({ status }) {
  return <span className={'inline-flex rounded-md px-2 py-0.5 text-xs font-medium ' + statusColors[status]}>{status}</span>;
}
