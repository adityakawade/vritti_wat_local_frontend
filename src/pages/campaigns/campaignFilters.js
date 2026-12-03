import { campaignTemplates } from "../../mocks/campaigns.js";
import { phoneMatches, phoneQuery, searchText, timestamp } from "../../services/searchValues.js";
import { filterDateKey } from "../../components/ui/dateRange.js";
import { campaignDisplay } from "./campaignDisplay.js";
import { whatsAppAccountsForOrganization } from "../../services/demoSettings.js";

const legacyTemplates = new Map(campaignTemplates.map(template => [String(template.id), template]));

export function templateFilterCatalog(templates, campaigns, settings) {
  const accounts = whatsAppAccountsForOrganization(settings);
  const numbers = new Map(accounts.flatMap(account => account.numbers.map(number =>
    [String(number.id), number.number || account.name])));
  for (const account of accounts) if (account.id != null) numbers.set(String(account.id), account.name);
  const catalog = new Map(templates.filter(template =>
    template.id != null && template.id !== "" &&
    (template.organizationId == null || template.organizationId === settings.organizationId) &&
    (template.accountId == null || template.accountId === "" || numbers.has(String(template.accountId))))
    .map(template => [String(template.id), template]));
  const options = [...catalog].map(([id, template]) => ({
    id, name: String(template.name || "Unnamed template"),
    detail: [template.language, numbers.get(String(template.accountId))].filter(Boolean).join(" · "),
  }));
  const missing = new Map();
  for (const campaign of campaigns) {
    if (campaign.templateId == null || campaign.templateId === "") continue;
    const id = String(campaign.templateId);
    if (!catalog.has(id) && !missing.has(id)) missing.set(id, {
      id, name: campaign.templateSnapshot?.name || legacyTemplates.get(id)?.name || "Unavailable template",
      detail: "Historical reference",
    });
  }
  const labels = [...options, ...missing.values()];
  const duplicates = new Map();
  for (const option of labels) {
    const name = searchText(option.name);
    duplicates.set(name, (duplicates.get(name) ?? 0) + 1);
  }
  return {
    catalog,
    options: labels.map(option => ({
      ...option,
      detail: duplicates.get(searchText(option.name)) > 1 ? [option.detail, option.id].filter(Boolean).join(" · ") : option.detail,
      term: searchText(option.name),
    })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
  };
}

export function campaignListingRows(campaigns, catalog) {
  return campaigns.map(campaign => {
    const display = campaignDisplay(campaign, catalog.get(String(campaign.templateId)), { includePreview: false });
    return {
      campaign, display,
      terms: [campaign.name, display.templateName, display.number].map(searchText),
    };
  });
}

export function filterCampaignRows(rows, { query, status, templateIds, dateRange }) {
  const digits = phoneQuery(query);
  return rows.filter(({ campaign, display, terms }) => {
    if (dateRange?.from || dateRange?.to) {
      const day = filterDateKey(campaign.createdAt);
      if (!day || (dateRange.from && day < dateRange.from) || (dateRange.to && day > dateRange.to)) return false;
    }
    return (!templateIds.size || (campaign.templateId != null && templateIds.has(String(campaign.templateId)))) &&
      (!status || campaign.status === status) &&
      (!query || terms.some(term => term.includes(query)) || phoneMatches(display.number, digits));
  });
}


export function orderCampaignRows(rows) {
  const dated = rows.map(row => {
    const latest = timestamp(row.campaign.updatedAt);
    const created = timestamp(row.campaign.createdAt);
    return { row, date: Number.isFinite(latest) ? latest : Number.isFinite(created) ? created : -Infinity };
  });
  dated.sort((a, b) => a.date === b.date
    ? Number.isFinite(a.date) ? String(a.row.campaign.id).localeCompare(String(b.row.campaign.id)) : 0
    : b.date - a.date);
  return dated.map(({ row }) => row);
}
