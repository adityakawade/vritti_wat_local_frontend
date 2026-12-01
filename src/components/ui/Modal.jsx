import { useEffect, useId, useRef } from "react";
import { border, iconButton } from "./controlStyles.js";

function keepWorkspaceFocus(event) {
  if (event.key !== "Tab" || event.target.closest("dialog") !== event.currentTarget) return;
  const items = [...event.currentTarget.querySelectorAll("button, input, select, textarea, a[href], summary, [tabindex]")]
    .filter(element => element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length);
  const first = items[0];
  const last = items.at(-1);
  if (!first || (event.shiftKey ? event.target !== first : event.target !== last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}


export function Modal({ title, headerStatus, headerDetails, children, onClose, drawer = false, fillDrawer = false, mobile = false, wide = false, footer, workspace = false }) {
  const ref = useRef(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    if (workspace) root.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      if (workspace) root.style.overflow = overflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [workspace]);
  return <dialog ref={ref} aria-label={workspace ? title : undefined} aria-labelledby={workspace ? undefined : heading}
    onKeyDown={workspace ? keepWorkspaceFocus : undefined} onCancel={event => {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }}
    className={(workspace ? 'fixed h-[96dvh] ' : 'absolute ') + 'm-auto max-h-[100dvh] overflow-hidden border bg-panel text-content shadow-2xl backdrop:bg-slate-950/55 ' + border
      + (drawer ? ' inset-y-0 right-0 left-auto h-dvh w-full max-w-[36rem] ' : wide ? ' inset-0 w-[min(96vw,64rem)] rounded-xl ' : ' inset-0 w-[min(94vw,36rem)] rounded-xl ')
      + (mobile ? ' max-w-none' : '')}>
    {workspace ? children : <div className={'flex flex-col ' + (fillDrawer ? 'h-full' : wide ? 'max-h-[calc(100dvh-1rem-2px)]' : 'max-h-[100dvh]')}>
      <header className={'flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 ' + border}>
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h3 id={heading} className="min-w-0 wrap-anywhere font-semibold">{title}</h3>
            {headerStatus}
          </div>
          {headerDetails}
        </div>
        <button autoFocus className={iconButton + (headerDetails ? " self-start" : "")} aria-label="Close dialog" onClick={onClose}>×</button>
      </header>
      <div className={"min-h-0 overflow-auto p-4" + (fillDrawer ? " flex-1" : "")}>{children}</div>
      {footer && <footer className={'shrink-0 border-t px-4 py-2 ' + border}>{footer}</footer>}
    </div>}
  </dialog>;
}

