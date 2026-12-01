import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { button } from "./controlStyles.js";

export default function Popover({ label, children, className = button + " flex h-8 items-center gap-1.5 px-2 py-1 text-xs", icon = true, title, onOpen, align = "start", maxWidth = 288, disabled = false, panelClassName = "panel-surface p-2", onKeyDown }) {
  const id = useId();
  const trigger = useRef(null);
  const popup = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const panel = popup.current;
    const table = trigger.current.closest("[data-contact-results], [data-explorer-scroll], [data-relationship-scroll]");
    const dismiss = () => { if (panel.matches(":popover-open")) panel.hidePopover(); };
    table?.addEventListener("scroll", dismiss);
    window.addEventListener("resize", dismiss);
    return () => {
      table?.removeEventListener("scroll", dismiss);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);
  function toggle() {
    const panel = popup.current;
    if (panel.matches(":popover-open")) return panel.hidePopover();
    onOpen?.();
    const rect = trigger.current.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom;
    const above = rect.top;
    const width = Math.min(maxWidth, window.innerWidth - 16);
    const left = align === "end" ? rect.right - width : rect.left;
    panel.style.width = width + "px";
    panel.style.left = Math.max(8, Math.min(left, window.innerWidth - width - 8)) + "px";
    const openBelow = below >= Math.min(320, above);
    panel.style.maxHeight = Math.max(0, (openBelow ? below : above) - 12) + "px";
    panel.style.top = openBelow ? rect.bottom + 4 + "px" : "auto";
    panel.style.bottom = openBelow ? "auto" : window.innerHeight - rect.top + 4 + "px";
    panel.showPopover();
    (panel.querySelector("[data-popover-focus], input, button, select") ?? panel).focus({ preventScroll: true });
  }
  function close() {
    document.getElementById(id)?.hidePopover();
    document.getElementById(id + "-trigger")?.focus({ preventScroll: true });
  }
  return <>
    <button id={id + "-trigger"} ref={trigger} type="button" disabled={disabled} aria-expanded={open} aria-controls={id} aria-label={title}
      className={className} onClick={toggle}>{label}{icon && <ChevronDown size={13} aria-hidden="true" />}</button>
    <div id={id} ref={popup} popover="auto" tabIndex={-1} onToggle={event => setOpen(event.newState === "open")}
      onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } else onKeyDown?.(event); }}
      className={`fixed inset-auto m-0 overflow-auto text-xs text-content shadow-lg ${panelClassName}`}>
      {children(close, open)}
    </div>
  </>;
}
