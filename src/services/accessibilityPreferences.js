export const defaults = Object.freeze({
  shortcuts: true, focus: false, highContrast: false, reducedMotion: false, textSize: "default",
});

function normalize(value) {
  return {
    shortcuts: typeof value?.shortcuts === "boolean" ? value.shortcuts : defaults.shortcuts,
    focus: value?.focus === true,
    highContrast: value?.highContrast === true,
    reducedMotion: value?.reducedMotion === true,
    textSize: ["large", "extra-large"].includes(value?.textSize) ? value.textSize : defaults.textSize,
  };
}

const key = id => "vritti-accessibility:" + encodeURIComponent(id);

export function readAccessibility(storage, id) {
  try {
    return id && storage ? normalize(JSON.parse(storage.getItem(key(id)) ?? "null")) : defaults;
  } catch {
    return defaults;
  }
}

export function writeAccessibility(storage, id, value) {
  const preferences = normalize(value);
  try {
    if (id) storage?.setItem(key(id), JSON.stringify(preferences));
  } catch {
    // Preferences remain active in the current session.
  }
  return preferences;
}
