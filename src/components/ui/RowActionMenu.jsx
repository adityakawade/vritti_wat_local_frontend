import { Ellipsis } from "lucide-react";
import Popover from "./Popover.jsx";
import { quietButton } from "./controlStyles.js";

export default function RowActionMenu({ name, commands, icon = <Ellipsis size={16} aria-hidden="true" /> }) {
  function focusCommand(event) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const commands = [...event.currentTarget.querySelectorAll("button")];
    const index = commands.indexOf(document.activeElement);
    const move = event.key === "ArrowDown" ? 1 : -1;
    commands[(index + move + commands.length) % commands.length]?.focus();
    event.preventDefault();
  }

  return <Popover label={icon} title={"Actions for " + name} className={quietButton} icon={false} align="end" maxWidth={144}
    panelClassName="rounded-lg border border-slate-700 bg-panel p-1 text-left text-content" onKeyDown={focusCommand}>
    {close => commands.map(([label, run]) => <button key={label} type="button"
      className="block min-h-7 w-full rounded px-2 text-left hover:bg-slate-50 focus-visible:outline-2 dark:hover:bg-slate-800"
      onClick={() => { close(); run(); }}>{label}</button>)}
  </Popover>;
}
