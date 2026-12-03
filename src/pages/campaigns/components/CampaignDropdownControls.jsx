import { ChevronLeft, ChevronRight } from "lucide-react";
import DropdownChevron from "../../../components/ui/DropdownChevron.jsx";
import { compactButton, quietButton } from "../../../components/ui/controlStyles.js";

export function CampaignDropdownTrigger({ open, controls, children, ...props }) {
  return <button {...props} type="button" aria-controls={controls} aria-expanded={open}
    data-dropdown-trigger=""
    className={compactButton + " min-w-0 w-full justify-between!"}>
    <span className="min-w-0 truncate">{children}</span>
    <DropdownChevron size={15} />
  </button>;
}

export function CampaignDropdownPagination({ result, onPage, noun = "audience", emptyAction }) {
  if (emptyAction) return <div className="campaign-audience-pagination flex items-center">{emptyAction}</div>;
  if (!result?.total) return <div className="campaign-audience-pagination" />;
  const { from, to, total, page, pages } = result;
  return <div className="campaign-audience-pagination flex min-w-0 items-center justify-between gap-1 text-xs text-muted">
    <span aria-live="polite">{from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()}</span>
    {pages > 1 && <div className="flex shrink-0 items-center gap-0.5">
      <button type="button" aria-label={`Previous ${noun} page`} className={quietButton + " min-h-6! min-w-6!"}
        disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft size={15} aria-hidden="true" /></button>
      <span className="tabular-nums">{page}/{pages}</span>
      <button type="button" aria-label={`Next ${noun} page`} className={quietButton + " min-h-6! min-w-6!"}
        disabled={page === pages} onClick={() => onPage(page + 1)}><ChevronRight size={15} aria-hidden="true" /></button>
    </div>}
  </div>;
}
