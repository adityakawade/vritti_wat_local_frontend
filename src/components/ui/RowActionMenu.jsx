import { moveMenuFocus } from "./optionKeyboard.js";
import { Ellipsis } from "lucide-react";
import Popover from "./Popover.jsx";
import { quietButton } from "./controlStyles.js";

export default function RowActionMenu({ name, commands, inlineCommands, icon = <Ellipsis size={16} aria-hidden="true" /> }) {
  function renderCommand([label, run, destructive], close) {
    return <button key={label} type="button"
      className={"block min-h-7 w-full rounded px-2 text-left hover:bg-field focus-visible:outline-2" + (destructive ? " text-red-700 dark:text-red-300" : "")}
      onClick={() => { close(); run(); }}>{label}</button>;
  }

  return <Popover label={icon} title={"Actions for " + name} className={quietButton} icon={false} align="end" maxWidth={144}
    panelClassName="p-1 text-left" onKeyDown={moveMenuFocus}>
    {close => <>
      {commands.map(command => renderCommand(command, close))}
      {inlineCommands && <div className="flex gap-1">{inlineCommands.map(command => renderCommand(command, close))}</div>}
    </>}
  </Popover>;
}
