import Popover from "./Popover.jsx";
import { compactDropdownTrigger, menuCommand } from "./controlStyles.js";
import { moveMenuFocus } from "./optionKeyboard.js";

export default function FilterSelect({ label, options, value, onChange }) {
  const current = options.find(option => option.value === value);
  return <Popover title={label} popupType="listbox" maxWidth={224} onKeyDown={moveMenuFocus}
    className={compactDropdownTrigger + " bg-field"}
    label={<span className="max-w-32 truncate" title={current?.label}>{current?.label ?? label}</span>}>
    {close => <div role="listbox" aria-label={label}>
      {options.map(option => {
        const selected = option.value === value;
        return <button key={option.value} type="button" role="option" aria-selected={selected} tabIndex={-1}
          data-popover-focus={selected ? "" : undefined} className={menuCommand + (selected ? " dropdown-selected" : "")}
          onClick={() => { if (!selected) onChange(option.value); close(); }}>{option.label}</button>;
      })}
    </div>}
  </Popover>;
}
