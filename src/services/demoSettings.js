import { sendingNumbers } from "../mocks/dashboard.js";

const key = "campaign-platform-demo-settings";
export const demoOrganizationId = "demo-vritti";
const numbers = sendingNumbers.map((number) => ({ ...number, purpose: "Marketing" }));
const defaults = {
  organizationId: demoOrganizationId,
  organization: "Vritti Solutions Limited",
  accounts: [
    { id: "primary", name: "Primary WhatsApp account", status: "Active", numbers: numbers.filter(({ connection }) => connection === "Connected") },
    { id: "secondary", name: "Secondary WhatsApp account", status: "Token expired", numbers: numbers.filter(({ connection }) => connection !== "Connected") },
  ],
  members: [{ id: "owner", name: "Demo Owner", email: "owner@example.com", role: "Owner", status: "Active" }],
  replies: [],
  assistants: [{ id: "general", name: "General support", model: "Demo model", instructions: "", active: false }],
};

export const loadSettings = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return saved && Array.isArray(saved.accounts) ? { ...defaults, ...saved } : defaults;
  } catch {
    return defaults;
  }
};

export const saveSettings = (settings) => {
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch {
    // Keep demo settings in memory when browser storage is unavailable.
  }
};

export function whatsAppAccountsForOrganization({ accounts, organizationId }) {
  const belongs = item => item.organizationId == null || item.organizationId === organizationId;
  return accounts.filter(belongs).map(account => ({ ...account, numbers: account.numbers.filter(belongs) }));
}

export function whatsAppAccountForTemplate(template, accounts) {
  if (template?.accountId == null || template.accountId === "") return undefined;
  const reference = String(template.accountId);
  // Older templates saved a sending-number ID as the account reference.
  const canonical = accounts.find(account => account.id != null && String(account.id) === reference);
  if (canonical) return canonical;
  const legacy = accounts.filter(({ numbers }) => numbers.some(({ id }) => String(id) === reference));
  return legacy.length === 1 ? legacy[0] : undefined;
}

export const availableSendingNumbers = (settings) =>
  whatsAppAccountsForOrganization(settings).filter(({ status }) => status === "Active").flatMap(({ numbers }) =>
    numbers.filter(({ connection }) => connection === "Connected"));
