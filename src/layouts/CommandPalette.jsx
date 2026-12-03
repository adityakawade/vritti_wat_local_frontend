import { useId, useState } from "react";
import { workspaceActions } from "./workspaceActions.js";

export default function CommandPalette({ id, dialog, onAction, shortcuts }) {
  const title = useId();
  const list = useId();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const matches = workspaceActions.filter(({ label }) =>
    query.trim().toLowerCase().split(/\s+/).every(term => label.toLowerCase().includes(term)));
  const active = matches[selected];

  function choose(action) {
    if (!action) return;
    dialog.current.close();
    onAction(action);
  }

  function handleKey(event) {
    if (event.isComposing || event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.current.close();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      choose(active);
    }
    if (matches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const next = (selected + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
      setSelected(next);
      document.getElementById(`${list}-${matches[next].key}`)?.scrollIntoView({ block: "nearest" });
    }
  }

  return <dialog id={id} ref={dialog} aria-labelledby={title}
    onClick={event => { if (event.target === event.currentTarget) dialog.current.close(); }}
    onClose={() => { setQuery(""); setSelected(0); }}
    className="command-palette fixed inset-0 m-auto w-[min(94vw,28rem)] max-h-[calc(100dvh-1rem)] rounded-xl border border-slate-600 bg-panel text-content shadow-2xl backdrop:bg-black/55">
    <div className="p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id={title} className="font-semibold">Command palette</h2>
        <button type="button" className="shell-control inline-flex text-muted" onClick={() => dialog.current.close()}>Close</button>
      </div>
      <input type="search" role="combobox" aria-label="Search commands"
        aria-expanded="true" aria-controls={list} aria-autocomplete="list"
        aria-activedescendant={active ? `${list}-${active.key}` : undefined}
        placeholder="Find a command" value={query} onKeyDown={handleKey}
        onChange={event => { setQuery(event.target.value); setSelected(0); }}
        className="mb-2 h-10 w-full rounded-md border border-slate-600 bg-field px-3 text-sm" />
      {!matches.length && <p role="status" className="px-2 py-3 text-sm text-muted">No matching commands.</p>}
      <div id={list} role="listbox" aria-label="Actions" className="dropdown-scroll max-h-[50dvh]">
        {matches.map((action, index) => <div key={action.key} id={`${list}-${action.key}`} role="option"
          aria-selected={index === selected} aria-keyshortcuts={shortcuts ? `Shift+${action.key}` : undefined}
          onMouseMove={() => setSelected(index)} onClick={() => choose(action)}
          className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm aria-selected:bg-teal-500/15 aria-selected:text-teal-200">
          <action.icon size={17} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 grow">{action.label}</span>
          <span aria-hidden="true" title={shortcuts ? undefined : "Keyboard shortcuts are off in Accessibility settings"}
            className={"ml-auto inline-flex shrink-0 items-center gap-1 text-xs text-muted" + (shortcuts ? "" : " opacity-60")}>
            <kbd className="shell-keycap">Shift</kbd><span>+</span><kbd className="shell-keycap min-w-6 text-center">{action.key}</kbd>
          </span>
        </div>)}
      </div>
    </div>
  </dialog>;
}
