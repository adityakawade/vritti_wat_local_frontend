import { Search, X } from "lucide-react";
import { useRef } from "react";
import { quietButton } from "./controlStyles.js";

export default function SearchInput({
  label, placeholder, value, onChange, className = "", onFocus, onKeyDown, inputProps,
}) {
  const input = useRef(null);
  return <div className={`panel-surface flex h-8 min-w-0 items-center text-xs focus-within:border-primary focus-within:ring-1 focus-within:ring-primary ${className}`}>
    <Search size={15} className="ml-2 shrink-0 text-muted" aria-hidden="true" />
    <input {...inputProps} ref={input} type="search" aria-label={label} placeholder={placeholder} value={value} onFocus={onFocus}
      onChange={event => onChange(event.target.value)} onKeyDown={onKeyDown}
      className="h-full min-w-0 flex-1 px-2 focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden" />
    {value && <button type="button" aria-label="Clear search"
      className={quietButton + " min-h-7! min-w-7! shrink-0 focus-visible:-outline-offset-2"}
      onClick={() => { input.current.focus({ preventScroll: true }); onChange(""); }}>
      <X size={15} aria-hidden="true" />
    </button>}
  </div>;
}
