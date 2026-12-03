import { Contact, LayoutTemplate, Megaphone, Upload } from "lucide-react";

export const workspaceActions = [
  { label: "New campaign", key: "C", to: "/campaigns/new", icon: Megaphone },
  { label: "New template", key: "T", to: "/templates/new", icon: LayoutTemplate },
  { label: "Import contacts", key: "I", to: "/contacts?action=import", icon: Upload },
  { label: "Add contact", key: "A", to: "/contacts?action=add", icon: Contact },
];

export function actionForShortcut(event) {
  if (event.defaultPrevented || !event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
      event.repeat || event.isComposing || event.keyCode === 229 || document.querySelector("dialog[open], :popover-open")) return;
  const target = event.target;
  if (target instanceof Element && (target.isContentEditable ||
      target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], [role="listbox"]'))) return;
  return workspaceActions.find(action => action.key === event.key.toUpperCase());
}
