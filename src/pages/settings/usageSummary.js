import { csvCell } from "../contacts/contactCsv.js";
import { localCalendarDate, localDateKey, timestamp } from "../../services/searchValues.js";
import { successful } from "../../services/inboxModel.js";

const dates = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const formatUsageDay = day => {
  const date = localCalendarDate(day);
  return date ? dates.format(date) : "";
};
export const formatUsageCost = paise => paise == null ? "\u2014" : currency.format(paise / 100);

export function validateUsageRange(from, to) {
  if ((from && !localCalendarDate(from)) || (to && !localCalendarDate(to))) return "Enter valid dates.";
  if (from && to && from > to) return "The From date cannot be after the To date.";
  return "";
}

export function filterUsage(rows, from, to) {
  const error = validateUsageRange(from, to);
  if (error) throw Error(error);
  return rows.filter(({ day }) => (!from || day >= from) && (!to || day <= to))
    .sort((a, b) => b.day.localeCompare(a.day) || String(a.category ?? "").localeCompare(String(b.category ?? "")));
}

const usageDay = value => Number.isFinite(timestamp(value)) ? localDateKey(value) : "";

export function collectUsage(campaigns, threads) {
  const records = new Map();
  const campaignIndex = new Map(campaigns.map(campaign => [String(campaign.id), campaign]));
  const countedCampaigns = new Set();
  const messages = [];
  const categoryFor = campaign => campaign?.templateSnapshot?.category || campaign?.category || "Campaign";
  function add(day, category, messages, costPaise) {
    const id = JSON.stringify([day, category]);
    const existing = records.get(id);
    records.set(id, {
      id, day, category, messages: (existing?.messages ?? 0) + messages,
      costPaise: costPaise == null || (existing && existing.costPaise == null)
        ? null : (existing?.costPaise ?? 0) + costPaise,
    });
  }

  for (const campaign of campaigns) {
    if (campaign.status !== "completed") continue;
    const day = [campaign.completedAt, campaign.executedAt, campaign.scheduledAt, campaign.createdAt].map(usageDay).find(Boolean);
    const sent = Number.isSafeInteger(campaign.sent) && campaign.sent > 0 ? campaign.sent : 0;
    const costPaise = Number.isSafeInteger(campaign.costInPaise) && campaign.costInPaise >= 0 ? campaign.costInPaise : null;
    if (!day || (!sent && !costPaise)) continue;
    add(day, categoryFor(campaign), sent, costPaise);
    if (sent) countedCampaigns.add(String(campaign.id));
  }

  for (const thread of threads) {
    const seen = new Set();
    for (const message of thread.messages ?? []) {
      if (message.from !== "agent" || !successful(message.status) || seen.has(message.id)) continue;
      const day = usageDay(message.timestamp);
      if (!day) continue;
      if (message.id != null) seen.add(message.id);
      const campaignId = message.campaignId == null ? "" : String(message.campaignId);
      const category = campaignId ? categoryFor(campaignIndex.get(campaignId))
        : message.type === "template" ? "Template message" : "Inbox message";
      messages.push({
        day, category, messageId: message.id, conversationId: thread.id, campaignId,
        sentAt: new Date(timestamp(message.timestamp)).toISOString(), status: message.status, type: message.type,
      });
      if (!countedCampaigns.has(campaignId)) add(day, category, 1, null);
    }
  }
  return { records: filterUsage([...records.values()], "", ""), messages: filterUsage(messages, "", "") };
}

function csv(headers, rows) {
  return [headers, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
}

export const usageCsv = rows => csv(["Day", "Category", "Messages", "Recorded demo cost (INR)"],
  rows.map(({ day, category, messages, costPaise }) => [day, category, messages, costPaise == null ? "" : (costPaise / 100).toFixed(2)]));

export const usageMessagesCsv = rows => csv(["Day", "Timestamp (UTC)", "Category", "Message ID", "Conversation ID", "Campaign ID", "Status", "Type"],
  rows.map(({ day, sentAt, category, messageId, conversationId, campaignId, status, type }) =>
    [day, sentAt, category, messageId, conversationId, campaignId, status, type]));
