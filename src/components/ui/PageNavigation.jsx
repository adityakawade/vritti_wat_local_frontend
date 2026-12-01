import { ChevronLeft, ChevronRight } from "lucide-react";
import { quietButton } from "./controlStyles.js";

export default function PageNavigation({ page, pages, onPage }) {
  return <div className="inline-flex items-center gap-1">
    <button type="button" className={quietButton} aria-label="Previous page"
      disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft size={16} aria-hidden="true" /></button>
    <span className="whitespace-nowrap tabular-nums">Page {page.toLocaleString()} of {pages.toLocaleString()}</span>
    <button type="button" className={quietButton} aria-label="Next page"
      disabled={page === pages} onClick={() => onPage(page + 1)}><ChevronRight size={16} aria-hidden="true" /></button>
  </div>;
}
