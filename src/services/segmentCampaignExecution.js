import { campaignStorageKey, loadCampaigns, saveCampaigns } from "./demoCampaigns.js";
import { writeAudienceSnapshot } from "./audienceSnapshots.js";
import { fetchContactMetadata } from "../pages/contacts/contactRepository.js";
import { optedInSegment, planDemoAudience } from "../pages/campaigns/campaignAudience.js";
import { demoOrganizationId } from "./demoSettings.js";

const pending = new Set();

export function isDueSegmentCampaign(campaign, now) {
  return !campaign.archivedAt && !campaign.deletedAt && campaign.status === "scheduled" && campaign.resolveOnSchedule && Date.parse(campaign.scheduledAt) <= now;
}

export function executeDueSegmentCampaigns(now = Date.now()) {
  const due = loadCampaigns().filter(campaign => isDueSegmentCampaign(campaign, now));
  return Promise.allSettled(due.map(async ({ id }) => {
    async function execute() {
      const campaign = loadCampaigns().find(item => item.id === id);
      if (!campaign || !isDueSegmentCampaign(campaign, now)) return;
      const organizationId = campaign.organizationId ?? demoOrganizationId;
      const { tagIds, segmentIds, contactIds, includeAllOptedIn } = campaign.audienceSelection;
      const groups = [...tagIds, ...segmentIds, ...(includeAllOptedIn ? [optedInSegment] : [])];
      const metadata = await fetchContactMetadata(organizationId);
      const plan = await planDemoAudience(metadata, { groups, contacts: contactIds.map(id => ({ id })) }, true, undefined, organizationId);
      const recipientSnapshot = "execution:" + id;
      await writeAudienceSnapshot("campaigns", organizationId, recipientSnapshot, plan.recipients);
      const latest = loadCampaigns();
      if (!latest.some(item => item.id === id && isDueSegmentCampaign(item, now))) return;
      const next = latest.map(item => item.id === id ? {
        ...item, status: "queued", resolveOnSchedule: false, recipientSnapshot,
        audienceCount: plan.count, scheduledAudienceCount: item.audienceCount, executedAt: new Date(now).toISOString(),
      } : item);
      if (!saveCampaigns(next, { allowInMemoryFallback: false })) throw Error("Unable to save the campaign execution.");
    }
    if (pending.has(id)) return;
    pending.add(id);
    try {
      if (globalThis.navigator?.locks) await navigator.locks.request(campaignStorageKey + ":" + id, execute);
      else await execute();
    } finally {
      pending.delete(id);
    }
  }));
}
