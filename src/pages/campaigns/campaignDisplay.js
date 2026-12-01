import { campaignAudiences, campaignNumbers, campaignTemplates } from "../../mocks/campaigns.js";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const formatEstimatedCampaignCost = recipients => currency.format(recipients * 1.02);

export const campaignStatuses = {
  draft: "Draft",
  scheduled: "Scheduled",
  queued: "Queued",
  completed: "Completed",
};

export const campaignDisplay = (campaign, currentTemplate, { includePreview = true } = {}) => {
  const template = currentTemplate ?? campaignTemplates.find(({ id }) => id === campaign.templateId);
  return {
    templateName: template?.name ?? campaign.templateSnapshot?.name ?? "—",
    number: campaign.senderNumber ?? campaignNumbers.find(({ id }) => id === campaign.numberId)?.number ?? "—",
    audience: campaign.audienceName ?? campaignAudiences.find(({ id }) => id === campaign.audienceId)?.name ?? "—",
    preview: includePreview ? (campaign.templateSnapshot?.body ?? template?.body)?.replaceAll("{{first_name}}", () => campaign.firstName || "{{first_name}}") : undefined,
    scheduled: campaign.scheduledAt ? new Date(campaign.scheduledAt).toLocaleString() : "Unscheduled",
    cost: currency.format(campaign.costInPaise / 100),
  };
};
