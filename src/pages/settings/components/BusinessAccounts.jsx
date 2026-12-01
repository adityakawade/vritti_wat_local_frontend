import { Check, Circle } from "lucide-react";
import { button, field, panel } from "../settingsStyles.js";

const BusinessAccounts = ({ accounts, approvedCount, onChange }) => {
  const numbers = accounts.flatMap((account) => account.numbers);
  const steps = [
    ["WhatsApp account connected", accounts.length > 0],
    ["Connections healthy", accounts.length > 0 && accounts.every(({ status }) => status === "Active")],
    ["Phone number available", numbers.length > 0],
    ["Number registered for sending", accounts.some(({ status, numbers: items }) => status === "Active" && items.length > 0)],
    ["Replies and delivery receipts enabled", false],
    ["At least one approved template", approvedCount > 0],
  ];
  const updateNumber = (accountId, numberId, update) => {
    onChange(accounts.map((account) => account.id === accountId
      ? { ...account, numbers: account.numbers.flatMap((number) => number.id === numberId ? update(number) : [number]) }
      : account));
  };

  return (
    <section className={panel}>
      <h2 className="section-heading">WhatsApp Business accounts</h2>
      {accounts.map((account) => (
        <section key={account.id} className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium">{account.name}</h3>
            <span className={`status-badge ${account.status === "Active" ? "bg-emerald-950 text-emerald-200" : "bg-amber-950 text-amber-200"}`}>{account.status}</span>
            <button type="button" disabled aria-describedby="provider-status" className={`ml-auto ${button}`}>Sync numbers</button>
          </div>
          <div className="table-scroll" tabIndex={0} role="region" aria-label={`Numbers for ${account.name}`}>
            <table className="data-table min-w-136">
              <caption className="sr-only">Numbers for {account.name}</caption>
              <thead><tr>{["Number", "Purpose", "Quality", "Tier", "Actions"].map((label) => <th key={label} scope="col" className="font-semibold">{label}</th>)}</tr></thead>
              <tbody>
                {account.numbers.map((number) => (
                  <tr key={number.id}>
                    <th scope="row" className="font-medium whitespace-nowrap">{number.number}</th>
                    <td >
                      <select aria-label={`Purpose for ${number.number}`} value={number.purpose} onChange={(event) => updateNumber(account.id, number.id, (item) => [{ ...item, purpose: event.target.value }])} className={field}>
                        <option>Marketing</option><option>Utility</option><option>Support</option>
                      </select>
                    </td>
                    <td ><span className="status-badge bg-emerald-950 text-emerald-200">{number.quality}</span></td>
                    <td className="text-muted">—</td>
                    <td ><button type="button" className="text-red-300 hover:underline" aria-label={`Remove ${number.number}`} onClick={() => {
                      if (window.confirm(`Remove ${number.number} from the demo account?`)) updateNumber(account.id, number.id, () => []);
                    }}>Remove</button></td>
                  </tr>
                ))}
                {!account.numbers.length && <tr><td colSpan={5} className="empty-message">No sending numbers.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <section className="inset-panel">
        <h3 className="font-semibold">Setup progress <span className="ml-2 text-sm font-normal text-muted">{steps.filter(([, done]) => done).length}/{steps.length}</span></h3>
        <ul className="mt-3 grid gap-2">
          {steps.map(([label, done]) => {
            const Icon = done ? Check : Circle;
            return <li key={label} className="flex items-center gap-2 text-sm"><Icon size={15} aria-hidden="true" className={done ? "text-primary" : "text-muted"} /><span className="sr-only">{done ? "Complete: " : "Pending: "}</span>{label}</li>;
          })}
        </ul>
      </section>
      <details className="inset-panel">
        <summary className="cursor-pointer text-sm font-medium">Connect a WhatsApp account</summary>
        <p className="mt-2 text-sm text-muted">Account connection and number sync require the Meta integration.</p>
      </details>
      <p id="provider-status" className="text-xs text-muted">Sample account statuses · Live sync is unavailable.</p>
    </section>
  );
};

export default BusinessAccounts;
