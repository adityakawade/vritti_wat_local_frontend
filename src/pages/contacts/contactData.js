import { demoOrganizationId, loadSettings } from "../../services/demoSettings.js";

export const contactStorageKey = "campaign-platform-demo-contacts";
export const contactOrganization = () => loadSettings().organizationId || demoOrganizationId;
export const contactWorkspaceKey = (key, organizationId) =>
  organizationId === demoOrganizationId ? key : key + ":" + encodeURIComponent(organizationId);

export const consentLabels = { unknown: "Unknown", opted_in: "Opted in", opted_out: "Opted out" };
export const resolveTag = (value, tags) => {
  const name = value.trim();
  return tags.find((tag) => tag.toLowerCase() === name.toLowerCase()) ?? name;
};
export const normalizePhone = (value) => {
  const phone = String(value ?? "").trim().replace(/^'(?=\+)/, "").replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : "";
};

export const loadContacts = ({ strict = false, organizationId = contactOrganization() } = {}) => {
  const initial = { contacts: [], tags: [] };
  try {
    const raw = localStorage.getItem(contactWorkspaceKey(contactStorageKey, organizationId));
    if (raw === null) return initial;
    const saved = JSON.parse(raw);
    if (Array.isArray(saved?.contacts) && Array.isArray(saved?.tags)) {
      return {
        ...saved,
        tags: saved.tags.filter(tag => typeof tag === "string"),
        contacts: saved.contacts.filter(Boolean).map(contact => {
          const { name, phone, tags } = contact;
          if (typeof name === "string" && typeof phone === "string" && Array.isArray(tags) && tags.every(tag => typeof tag === "string")) return contact;
          return {
            ...contact,
            name: String(name ?? ""),
            phone: String(phone ?? ""),
            tags: Array.isArray(tags) ? tags.filter(tag => typeof tag === "string") : [],
          };
        }),
      };
    }
    throw Error("The saved contact data could not be read.");
  } catch (error) {
    if (strict) throw error;
    // Use the demo dataset when browser storage is unavailable.
  }
  return initial;
};

export const saveContacts = (data) => {
  try {
    localStorage.setItem(contactWorkspaceKey(contactStorageKey, contactOrganization()), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
};
