import { searchText, timestamp } from "./searchValues.js";
import { demoOrganizationId, loadSettings } from "./demoSettings.js";

export const campaignStorageKey = "campaign-platform-demo-campaigns";
export const campaignCatalogEvent = "vritti-campaign-catalog";
const relationshipStorageKey = campaignStorageKey + "-relationships-v2";
const usageStorageKey = campaignStorageKey + "-template-usage";
let unsavedCampaigns;

export function campaignsForOrganization(campaigns, organizationId) {
  return campaigns.filter(record => (record.organizationId ?? demoOrganizationId) === organizationId);
}

const projectCampaigns = campaigns => campaigns.map(({ id, templateId, name, status, createdAt, scheduledAt, organizationId }) =>
  ({ id, templateId, name, status, createdAt, scheduledAt, organizationId }));

export function readPersistedCampaigns() {
  try {
    const raw = localStorage.getItem(campaignStorageKey);
    if (raw === null) return [];
    const saved = JSON.parse(raw);
    return Array.isArray(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function loadCampaigns() {
  return unsavedCampaigns ?? readPersistedCampaigns() ?? [];
}

export function saveCampaigns(campaigns, { allowInMemoryFallback = true } = {}) {
  try {
    localStorage.setItem(campaignStorageKey, JSON.stringify(campaigns));
  } catch {
    if (allowInMemoryFallback) unsavedCampaigns = campaigns;
    return false;
  }
  unsavedCampaigns = undefined;
  try {
    const records = projectCampaigns(campaigns);
    localStorage.setItem(relationshipStorageKey, JSON.stringify(records));
    const { organizationId } = loadSettings();
    localStorage.setItem(usageStorageKey, JSON.stringify({ organizationId, ...buildTemplateUsage(campaignsForOrganization(records, organizationId)) }));
  } catch {
    try {
      localStorage.removeItem(relationshipStorageKey);
      localStorage.removeItem(usageStorageKey);
    } catch { /* Storage is unavailable. */ }
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(campaignCatalogEvent));
  return true;
}

function loadCampaignRelationships() {
  if (unsavedCampaigns) return projectCampaigns(unsavedCampaigns);
  try {
    const saved = JSON.parse(localStorage.getItem(relationshipStorageKey));
    if (Array.isArray(saved)) return saved;
  } catch {
    // Build the compact relationship projection from the available campaign records.
  }
  return projectCampaigns(loadCampaigns());
}

function orderedRelationships(campaigns) {
  return campaigns.filter(item => item.templateId != null).sort((a, b) =>
    (timestamp(b.createdAt ?? b.scheduledAt) || 0) - (timestamp(a.createdAt ?? a.scheduledAt) || 0)
    || String(a.id).localeCompare(String(b.id)));
}

function buildTemplateUsage(campaigns) {
  const summaries = new Map();
  const associations = new Map();
  for (const campaign of orderedRelationships(campaigns)) {
    const templateId = String(campaign.templateId);
    const usage = summaries.get(templateId) ?? { count: 0, campaign: campaign.name };
    usage.count++;
    summaries.set(templateId, usage);
    associations.set(String(campaign.id), templateId);
  }
  return { summaries: Object.fromEntries(summaries), associations: Object.fromEntries(associations) };
}

export function campaignTemplateUsage() {
  const { organizationId } = loadSettings();
  let index;
  if (!unsavedCampaigns) {
    try { index = JSON.parse(localStorage.getItem(usageStorageKey)); } catch { /* Rebuild from the demo catalog. */ }
  }
  if (index?.organizationId !== organizationId || !index?.summaries || !index?.associations) {
    index = { organizationId, ...buildTemplateUsage(campaignsForOrganization(loadCampaignRelationships(), organizationId)) };
    if (!unsavedCampaigns) {
      try { localStorage.setItem(usageStorageKey, JSON.stringify(index)); } catch { /* The current request can still use the index. */ }
    }
  }
  return {
    templateIds(ids) {
      return new Set(ids.map(String).filter(id => Object.hasOwn(index.associations, id)).map(id => index.associations[id]));
    },
    summary(id) {
      return Object.hasOwn(index.summaries, id) ? index.summaries[id] : { count: 0 };
    },
  };
}

export function campaignRelationships(campaigns = campaignsForOrganization(loadCampaignRelationships(), loadSettings().organizationId)) {
  const ordered = orderedRelationships(campaigns);
  const byTemplate = new Map();
  const byId = new Map();
  for (const campaign of ordered) {
    const key = String(campaign.templateId);
    const group = byTemplate.get(key) ?? [];
    group.push(campaign);
    byTemplate.set(key, group);
    byId.set(String(campaign.id), campaign);
  }
  return {
    templateIds(ids) {
      return new Set(ids.flatMap(id => byId.has(String(id)) ? [String(byId.get(String(id)).templateId)] : []));
    },
    summary(templateId) {
      const group = byTemplate.get(String(templateId)) ?? [];
      return { count: group.length, campaign: group[0]?.name };
    },
    page({ templateId, query = "", page = 1, limit = 12, ids } = {}) {
      const source = ids ? ids.map(id => byId.get(String(id))).filter(Boolean)
        : templateId == null ? ordered : byTemplate.get(String(templateId)) ?? [];
      const term = searchText(query);
      const matches = term ? source.filter(({ name }) => searchText(name).includes(term)) : source;
      const pages = Math.max(1, Math.ceil(matches.length / limit));
      const current = Math.min(page, pages);
      return { records: matches.slice((current - 1) * limit, current * limit), page: current, pages };
    },
  };
}
