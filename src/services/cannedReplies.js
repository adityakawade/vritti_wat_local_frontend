import { demoOrganizationId } from "./demoSettings.js";

export function cannedRepliesFor(settings, org = settings.organizationId) {
  const legacy = (settings.repliesOrganizationId ?? demoOrganizationId) === org ? settings.replies : [];
  return (settings.repliesByOrganization?.[org] ?? legacy ?? []).map(reply => ({
    ...reply, id: reply.id ?? "legacy:" + reply.shortcut,
  }));
}

export function changeCannedReply(records, draft, id, createId = () => crypto.randomUUID()) {
  const shortcut = String(draft.shortcut ?? "").trim().toLowerCase();
  const body = String(draft.body ?? "").trim();
  if (!/^[a-z0-9_]{1,24}$/.test(shortcut)) throw Error("Use 1–24 letters, numbers, or underscores for the shortcut.");
  if (!body || body.length > 1000) throw Error("Enter a reply of up to 1,000 characters.");
  if (records.some(item => item.shortcut.toLowerCase() === shortcut && item.id !== id)) throw Error("This shortcut already exists.");
  if (id && !records.some(item => item.id === id)) throw Error("This reply was removed.");
  const item = { id: id ?? createId(), shortcut, body };
  return id ? records.map(record => record.id === id ? item : record) : [...records, item];
}
