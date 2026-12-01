import { inboxSeedId } from "../../mocks/inbox.js";

export const outcomes = {
  read: { label: "Read", color: "var(--color-primary)", reason: "The message was read." },
  delivered: { label: "Delivered", color: "#22c55e", reason: "Delivered to the recipient." },
  sent: { label: "Sent", color: "#3b82f6", reason: "Awaiting a delivery receipt." },
  capped: { label: "Capped", color: "#f59e0b", reason: "Simulation of a marketing limit." },
  failed: { label: "Failed", color: "#ef4444", reason: "Sample delivery failure." },
  queued: { label: "Queued", color: "#a78bfa", reason: "Queued for a demo retry." },
};

export const getDemoRecipients = (campaign) => {
  if (campaign.status !== "completed") return [];

  if (campaign.mockSource === inboxSeedId) return campaign.recipients ?? [];

  const read = Math.floor(campaign.sent * 0.65);
  const delivered = Math.floor(campaign.sent * 0.25);
  const capped = Math.ceil(campaign.sent * 0.1);
  const counts = {
    read,
    delivered,
    sent: campaign.sent - read - delivered,
    capped,
    failed: Math.ceil(campaign.sent * 0.04),
  };
  const areaCodes = ["202", "212", "415", "617"];
  const statuses = Object.entries(counts).flatMap(([status, count]) =>
    Array(count).fill(status === "capped" && campaign.retriedAt ? "queued" : status),
  );

  return statuses.map((status, index) => ({
    id: index + 1,
    name: `Sample contact ${String(index + 1).padStart(3, "0")}`,
    number: `+1 ${areaCodes[Math.floor(index / 100) % areaCodes.length]}-555-${String(100 + index % 100).padStart(4, "0")}`,
    status,
    tries: 1,
    updated: status === "queued" ? campaign.retriedAt : "2026-11-23T11:42:00.000Z",
  }));
};

export const formatReportDate = (value) => new Date(value).toLocaleString("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});

const csvCell = (value) => {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

export const downloadCampaignReport = (campaignId, recipients) => {
  const rows = [
    ["Contact", "Number", "Outcome", "Reason", "Tries", "Updated"],
    ...recipients.map(({ name, number, status, tries, updated }) => [
      name, number, outcomes[status].label, outcomes[status].reason, tries, updated,
    ]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `campaign-${campaignId}-report.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};
