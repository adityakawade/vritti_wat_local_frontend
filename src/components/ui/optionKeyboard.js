export function moveOptionFocus(event, container, selector, { editor, enter = false, wrap = false } = {}) {
  if (event.defaultPrevented || event.nativeEvent?.isComposing || event.isComposing || event.keyCode === 229 ||
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !container) return;
  const options = [...container.querySelectorAll(selector)].filter(option => !option.disabled && option.getClientRects().length);
  if (!options.length) return;
  const index = options.indexOf(document.activeElement);
  if (event.key === "Enter" && enter && index >= 0 && options[index].type === "checkbox") {
    event.preventDefault();
    options[index].click();
    return;
  }
  const editing = document.activeElement === editor || document.activeElement?.matches("input:not([type=checkbox]), textarea, select, [contenteditable=true]");
  let next;
  if (event.key === "ArrowDown") next = index + 1;
  else if (event.key === "ArrowUp") next = index < 0 ? options.length - 1 : index - 1;
  else if (!editing && event.key === "Home") next = 0;
  else if (!editing && event.key === "End") next = options.length - 1;
  else return;
  if (next < 0 && editor) {
    event.preventDefault();
    editor.focus();
    return;
  }
  const target = options[wrap ? (next + options.length) % options.length : next];
  if (!target) return;
  event.preventDefault();
  target.focus();
}

export const moveMenuFocus = event => moveOptionFocus(event, event.currentTarget, "button", { wrap: true });
