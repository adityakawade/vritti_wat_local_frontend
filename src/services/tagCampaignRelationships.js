import { campaignsForOrganization } from "./demoCampaigns.js";
import { optedInSegment } from "../pages/campaigns/audiencePlan.js";
import { loadSegments } from "./demoSegments.js";
import { campaignAudiences } from "../mocks/campaigns.js";

const byName = (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
const idPresent = id => typeof id === "string" && id.length > 0;
const legacyAudienceIds = new Set(["individual", optedInSegment, ...campaignAudiences.map(({ id }) => id)]);

export function campaignAudienceLabel(campaign) {
  const selection = campaign.audienceSelection;
  if (selection?.segmentIds?.length) return campaign.audienceName || "Selected segments";
  if (selection?.includeAllOptedIn || (!selection && campaign.audienceId === optedInSegment)) return "All opted-in contacts";
  if (selection?.contactIds?.length || (!selection && campaign.audienceId === "individual")) return "Individual contacts";
  if (campaign.status === "draft" && (Array.isArray(selection?.tagIds) || (!selection && campaign.audienceId == null))) return "No audience selected";
  if (Array.isArray(selection?.tagIds) || Array.isArray(campaign.audienceTagSnapshot)) return "No audience tags";
  return "Audience tags unavailable";
}

export function campaignAudienceTagIds(campaign, tags = new Set()) {
  const persisted = campaign.audienceSelection?.tagIds;
  if (Array.isArray(persisted)) return [...new Set(persisted.filter(idPresent))];
  if (Array.isArray(campaign.audienceTagSnapshot)) return [...new Set(campaign.audienceTagSnapshot.map(tag => tag.id).filter(idPresent))];
  const { audienceId } = campaign;
  // Legacy audience IDs also identify segments and named demo audiences.
  return idPresent(audienceId) && !legacyAudienceIds.has(audienceId) && tags.has(audienceId) ? [audienceId] : [];
}

export function snapshotCampaignTags(tagIds, metadata) {
  const selected = new Set(tagIds);
  return metadata.tagGroups.filter(({ id }) => selected.has(id)).map(({ id, name }) => ({ id, name }));
}

function historicalTagNames(campaign) {
  if (campaign.status === "draft") return [];
  if (Array.isArray(campaign.audienceTagSnapshot)) return campaign.audienceTagSnapshot.map(({ id, name }) => [id, name]);
  const { audienceSelection: selection, audienceName } = campaign;
  // Older launch records saved a combined label. It is an exact tag name only for a single tag source.
  if (selection?.tagIds?.length === 1 && Array.isArray(selection.tagIds) &&
    Array.isArray(selection.contactIds) && selection.contactIds.length === 0 && selection.includeAllOptedIn === false &&
    typeof audienceName === "string" && audienceName.trim()) {
    return [[selection.tagIds[0], audienceName]];
  }
  return [];
}

export function buildTagCampaignRelationships(campaigns, metadata, organizationId) {
  const campaignOptions = new Map();
  const tagOptions = new Map();
  const byTag = new Map();
  const byCampaign = new Map();

  for (const tag of metadata?.tagGroups ?? []) {
    tagOptions.set(tag.id, {
      id: tag.id, name: tag.name, count: metadata.tagCounts?.[tag.name],
      href: "/contacts?tagId=" + encodeURIComponent(tag.id),
    });
  }
  const scoped = campaignsForOrganization(campaigns ?? [], organizationId);
  for (const campaign of scoped) {
    if (campaign.id == null || campaign.id === "") continue;
    const id = String(campaign.id);
    if (campaignOptions.has(id)) continue;
    const option = {
      id, name: campaign.name || "Untitled campaign", status: campaign.status,
      href: campaign.status === "draft" ? "/campaigns/new?draft=" + encodeURIComponent(id) : "/campaigns/" + encodeURIComponent(id),
      audienceLabel: campaignAudienceLabel(campaign),
    };
    campaignOptions.set(id, option);
    const segmentIds = campaign.audienceSelection?.segmentIds;
    const segmentTags = segmentIds?.length ? (campaign.status === "draft"
      ? loadSegments(organizationId).filter(segment => segmentIds.includes(segment.id)).flatMap(segment => segment.tagIds ?? [])
      : campaign.audienceTagSnapshot?.map(({ id }) => id) ?? []) : [];
    const tags = [...new Set([...campaignAudienceTagIds(campaign, tagOptions), ...segmentTags])];
    const snapshot = new Map(historicalTagNames(campaign));
    for (const tagId of tags) {
      if (!byTag.has(tagId)) byTag.set(tagId, []);
      byTag.get(tagId).push(option);
    }
    byCampaign.set(id, tags.map(tagId => {
      const current = tagOptions.get(tagId);
      const name = snapshot.get(tagId);
      return name ? { ...current, id: tagId, name } : current ?? {
        id: tagId, name: metadata === undefined ? "Loading tag…" : "Unavailable tag",
      };
    }).sort((a, b) => Number(!a.href) - Number(!b.href) || byName(a, b)));
  }
  for (const links of byTag.values()) links.sort(byName);
  return {
    campaignsAvailable: campaigns !== null, campaignOptions, tagOptions, byTag, byCampaign,
    campaigns: [...campaignOptions.values()].sort(byName), tags: [...tagOptions.values()].sort(byName),
  };
}
