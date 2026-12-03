import { useEffect, useId, useRef, useState } from "react";
import DropdownChevron from "./DropdownChevron.jsx";
import { compactDropdownTrigger } from "./controlStyles.js";
import { moveMenuFocus } from "./optionKeyboard.js";

export default function Popover({ label, children, className = compactDropdownTrigger, icon = true, title, onOpen, align = "start", maxWidth = 288, disabled = false, panelClassName, onKeyDown, popupType }) {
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
    panel.showPopover({ source: trigger.current });
    const initialFocus = panel.querySelector("[data-popover-focus]:not(:disabled)")
      ?? panel.querySelector("input:not(:disabled):not([type=hidden]), button:not(:disabled), select:not(:disabled)") ?? panel;
    initialFocus.focus({ preventScroll: true });
  }
  function close() {
    const panel = document.getElementById(id);
    if (panel?.matches(":popover-open")) panel.hidePopover();
    document.getElementById(id + "-trigger")?.focus({ preventScroll: true });
  }
  return <>
    <button id={id + "-trigger"} ref={trigger} type="button" disabled={disabled} aria-expanded={open} aria-controls={id} popoverTarget={id} aria-label={title} aria-haspopup={popupType}
      data-dropdown-trigger={icon ? "" : undefined}
      className={className} onClick={event => { event.preventDefault(); toggle(); }}>{label}{icon && <DropdownChevron />}</button>
    <div id={id} ref={popup} popover="auto" tabIndex={-1} onToggle={event => setOpen(event.newState === "open")}
      onKeyDown={event => {
        if (event.target.closest("[popover]") !== event.currentTarget || event.target.closest("select")) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        } else if (onKeyDown) {
          onKeyDown(event);
        } else if (event.target.matches("button.dropdown-option")) {
          moveMenuFocus(event);
        }
      }}
      className={panelClassName
        ? `dropdown-surface fixed inset-auto m-0 overflow-auto ${panelClassName}`
        : "dropdown-surface fixed inset-auto m-0 overflow-auto p-2"}>
      {children(close, open)}
    </div>
  </>;
}
