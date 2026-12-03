import { contactWorkspaceKey } from "../pages/contacts/contactData.js";

export const webhookStorageKey = organizationId => {
  if (typeof organizationId !== "string" || !organizationId.trim()) throw Error("Choose an organization before configuring webhooks.");
  return contactWorkspaceKey("campaign-platform-demo-outbound-webhooks", organizationId);
};

export function webhookUrl(value) {
  const input = value.trim();
  if (!/^https:\/\//i.test(input) || /[\s\\]/.test(input) || !input.slice(8) || input[8] === "/") return null;
  try {
    const url = new URL(input);
    if (!url.hostname || url.username || url.password) return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

export function readWebhooks(organizationId) {
  const value = JSON.parse(localStorage.getItem(webhookStorageKey(organizationId)) ?? "[]");
  if (!Array.isArray(value) || !value.every(url => typeof url === "string" && webhookUrl(url) === url)) {
    throw Error("Saved webhooks could not be read.");
  }
  return value;
}

export function addWebhook(organizationId, value) {
  const url = webhookUrl(value);
  if (!url) throw Error("Enter a valid HTTPS webhook URL.");
  const current = readWebhooks(organizationId);
  if (current.includes(url)) throw Error("This webhook is already configured.");
  const next = [...current, url];
  localStorage.setItem(webhookStorageKey(organizationId), JSON.stringify(next));
  return next;
}
