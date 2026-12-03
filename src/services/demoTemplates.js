import { activeRecord, archiveRecord, updateLifecycleBatch } from "./archiveModel.js";
import { campaignTemplateUsage, readPersistedCampaigns } from "./demoCampaigns.js";
import { demoOrganizationId, loadSettings } from "./demoSettings.js";
import { campaignTemplates } from "../mocks/campaigns.js";
import { storeMedia } from "../pages/templates/headerMediaStore.js";
import { languageOptions } from "../pages/templates/builderModel.js";
import { draftCopyName } from "../pages/templates/templateFields.js";
import { localCalendarDate, searchText, timestamp } from "./searchValues.js";

const storageKey = "campaign-platform-demo-templates";
const legacyDemoAccounts = new Map(campaignTemplates.map(({ id, accountId }) => [id, accountId]));

const templateNameKey = ({ name, language }) => String(name ?? "").toLowerCase() + ":" + language;

function readSavedTemplates(strict = false) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved === null) return { records: [] };
    if (Array.isArray(saved)) return { records: saved };
    if (Array.isArray(saved?.records)) return saved;
    if (strict) throw Error("Invalid saved template catalog.");
  } catch {
    if (strict) throw Error("Saved templates could not be read.");
    // Start with an empty catalog when browser storage is unavailable.
  }
  return { records: [] };
}

export function loadTemplates({ strict = false } = {}) {
  return readSavedTemplates(strict).records.map(record => {
    const accountId = legacyDemoAccounts.get(record.id);
    return accountId != null && (record.accountId == null || record.accountId === "") &&
      (record.organizationId ?? demoOrganizationId) === demoOrganizationId ? { ...record, accountId } : record;
  });
}

export function templatesForOrganization(templates, organizationId) {
  return templates.filter(template => template.organizationId == null || template.organizationId === organizationId);
}

export const activeTemplatesForOrganization = (templates, organizationId) =>
  templatesForOrganization(templates, organizationId).filter(activeRecord);

export function archivedTemplatesForOrganization(templates, organizationId) {
  return templates.filter(template => (template.organizationId ?? demoOrganizationId) === organizationId &&
    template.archivedAt && !template.deletedAt);
}

const historicalCampaignStates = new Set(["draft", "completed", "failed", "cancelled", "canceled"]);

function templateDependencies(campaigns, organizationId) {
  const scoped = new Map();
  const shared = new Map();
  for (const campaign of campaigns) {
    const status = searchText(campaign.status);
    if (!activeRecord(campaign) || historicalCampaignStates.has(status)) continue;
    const local = (campaign.organizationId ?? demoOrganizationId) === organizationId;
    for (const reference of [campaign.templateId, campaign.templateSnapshot?.id]) {
      if (reference == null || reference === "") continue;
      const id = String(reference);
      if (local && !scoped.has(id)) scoped.set(id, { campaign, status });
      if (!local && !shared.has(id)) shared.set(id, true);
    }
  }
  return { scoped, shared };
}

export function changeTemplateLifecycle(targets, organizationId, mode, at = Date.now(), actor, onFailure) {
  if (!organizationId) throw Error("Choose an organization before changing templates.");
  const current = loadTemplates({ strict: true });
  const candidates = mode === "restore" ? [] : readPersistedCampaigns();
  if (!candidates) throw Error("Campaign dependencies could not be verified.");
  const { scoped, shared } = templateDependencies(candidates, organizationId);
  const reasons = new Map();
  function canChange(record, target) {
    let reason;
    const id = String(record.id);
    if ((record.organizationId ?? demoOrganizationId) !== organizationId) {
      reason = record.organizationId == null ? "This legacy template belongs to the demo organization."
        : "This template belongs to another organization.";
    } else if (record.deletedAt) {
      if (mode === "delete") return true;
      reason = "This template has already been deleted.";
    } else if (target.archivedAt !== undefined && (record.archivedAt ?? null) !== target.archivedAt) {
      if (mode === "restore" && !record.archivedAt) return true;
      reason = "This template changed after selection. Refresh and select it again.";
    } else if (mode !== "restore") {
      const blocker = scoped.get(id);
      if (blocker) {
        const name = blocker.campaign.name || "Untitled campaign";
        reason = `Campaign "${name}" still references this template (status: ${blocker.status || "unknown"}).`;
      } else if (record.organizationId == null && shared.has(id)) {
        reason = "An active campaign in another organization references this legacy template.";
      }
    }
    if (reason) reasons.set(id, `Template "${record.name || "Untitled template"}": ${reason}`);
    return !reason;
  }

  const { next, successful, failed } = updateLifecycleBatch(current, targets, canChange,
    record => mode === "delete" ? (record.deletedAt ? record : { ...record, deletedAt: at })
      : archiveRecord(record, mode === "restore" ? null : at, actor));
  if (next.some((record, index) => record !== current[index])) persist(next);
  if (onFailure) for (const id of failed) {
    onFailure(id, reasons.get(String(id)) ?? "The selected template no longer exists.");
  }
  return { successful, failed };
}

export const templateCatalogEvent = "vritti-template-catalog";

export function refreshDemoApprovals(now = Date.now()) {
  const { records } = readSavedTemplates();
  if (!records.some(item => activeRecord(item) && item.status === "pending" && item.demoApprovalAt && item.demoApprovalAt <= now)) return false;
  return saveTemplates(loadTemplates().map(item =>
    activeRecord(item) && item.status === "pending" && item.demoApprovalAt && item.demoApprovalAt <= now
      ? { ...item, status: item.demoApprovalOutcome ?? "approved", updatedAt: new Date(now).toISOString(),
        rejectionReason: item.demoApprovalOutcome === "rejected" ? "The demo reviewer requested clearer message content." : undefined,
        demoApprovalAt: undefined, demoApprovalOutcome: undefined }
      : item));
}

export function saveTemplates(templates) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ records: templates }));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(templateCatalogEvent));
    return true;
  } catch {
    return false;
  }
}

export const dateTypes = [
  { value: 'createdAt', label: 'Created date' },
  { value: 'updatedAt', label: 'Last updated date' },
  { value: 'lastUsedAt', label: 'Last used date' },
];
export const dateRanges = [
  { value: 'any', label: 'Any time' }, { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  ...[7, 14, 30, 90].map(days => ({ value: String(days), label: 'Last ' + days + ' days' })),
  { value: 'week', label: 'Previous calendar week' }, { value: 'month', label: 'Previous calendar month' },
  { value: 'custom', label: 'Custom date range' },
];

function dateBounds({ range, from, to }, now) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const shift = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  if (range === 'today') return [+today, +shift(today, 1)];
  if (range === 'yesterday') return [+shift(today, -1), +today];
  if (range === 'week') {
    const monday = shift(today, -((today.getDay() + 6) % 7));
    return [+shift(monday, -7), +monday];
  }
  if (range === 'month') return [
    +new Date(today.getFullYear(), today.getMonth() - 1, 1),
    +new Date(today.getFullYear(), today.getMonth(), 1),
  ];
  if (range === 'custom') {
    const start = localCalendarDate(from);
    const end = localCalendarDate(to);
    if (!start || !end || start > end) throw new RangeError("Choose a valid start and end date.");
    return [+start, +shift(end, 1)];
  }
  if (Number(range)) return [+shift(today, 1 - Number(range)), +shift(today, 1)];
  return null;
}

function queryTemplates(templates, params, favorites, usage, now = Date.now()) {
  const { view, query, category, language, status, dateType, page, limit } = params;
  const term = searchText(query);
  const bounds = dateBounds(params, now);
  const recent = view === 'recent';
  const { relationships, campaignIds = [] } = params;
  const selectedTemplates = relationships?.templateIds(campaignIds);
  const matches = templates.map(item => ({
    id: item.id, name: item.name, category: item.category, language: item.language, status: item.status,
    createdAt: item.createdAt, updatedAt: item.updatedAt, lastUsedAt: Object.hasOwn(usage, item.id) ? usage[item.id] : '',
    isFavorite: favorites.has(String(item.id)),
  })).filter(item => {
    if (campaignIds.length && !selectedTemplates?.has(String(item.id))) return false;
    if (recent && !Number.isFinite(timestamp(item.lastUsedAt)) || view === 'favorites' && !item.isFavorite) return false;
    if (term && ![item.name, item.language, item.category].some(value => searchText(value).includes(term)) || category && item.category !== category
      || language && item.language !== language || status && item.status !== status) return false;
    if (!bounds) return true;
    const stamp = timestamp(item[dateType]);
    return stamp >= bounds[0] && stamp < bounds[1];
  });
  const sort = recent ? 'lastUsedAt' : 'updatedAt';
  const timestamps = new Map(matches.map(item => [item.id, timestamp(item[sort])]));
  const sortTime = id => {
    const value = timestamps.get(id);
    return Number.isFinite(value) ? value : -Infinity;
  };
  matches.sort((a, b) => sortTime(b.id) - sortTime(a.id) || String(a.id).localeCompare(String(b.id)));
  if (recent) return { records: matches.slice(0, 5) };
  const pages = Math.max(1, Math.ceil(matches.length / limit));
  const current = Math.min(page, pages);
  return { records: matches.slice((current - 1) * limit, current * limit), total: matches.length, page: current, pages };
}

const activityKey = "campaign-platform-demo-template-activity";
const uploaded = new WeakMap();
const displayStatus = { approved: "Approved", draft: "Draft", pending: "Pending", rejected: "Rejected", disabled: "Disabled" };

export function toDetail(record) {
  const format = record.headerFormat ?? "none";
  return {
    ...record,
    accountId: String(record.accountId ?? ""),
    languageCode: record.language,
    language: languageOptions.find(({ value }) => value === record.language)?.label ?? record.language,
    status: displayStatus[record.status] ?? record.status,
    headerContent: record.headerContent ?? (format === "text"
      ? { format, text: record.headerText ?? "" }
      : { format, ...(format !== "none" && { media: null }) }),
    headerSamples: record.headerSamples ?? {},
    bodySamples: record.bodySamples ?? record.examples ?? {},
    footer: record.footer ?? "",
    buttons: record.buttons ?? [],
    createdAt: record.createdAt ?? "",
    updatedAt: record.updatedAt ?? "",
  };
}

function readActivity() {
  try {
    return JSON.parse(localStorage.getItem(activityKey)) ?? {};
  } catch {
    return {};
  }
}

function saveActivity(activity) {
  localStorage.setItem(activityKey, JSON.stringify(activity));
}

export function recordTemplateUsage(id) {
  try {
    const activity = readActivity();
    saveActivity({ ...activity, usage: { ...activity.usage, [id]: new Date().toISOString() } });
  } catch {
    // Usage history is optional. Campaign creation still succeeds.
  }
}

export const canEdit = ({ status }) => ["Draft", "Rejected", "Disabled"].includes(status);
export const templateCopyName = ({ name, status }) =>
  status === "Approved" ? draftCopyName(name) : draftCopyName(name).replace(/_draft$/, "_copy");

function persist(records) {
  if (!saveTemplates(records)) throw Error("Browser storage is unavailable. Changes could not be saved.");
}

function latestRecord(records, original) {
  const current = records.find(({ id }) => id === original.id);
  if (!current || JSON.stringify(toDetail(current)) !== JSON.stringify(original)) {
    throw Error("This template changed. Reopen it before saving.");
  }
  return current;
}

function checkName(records, name, language, excludeId) {
  if (records.some((item) => item.id !== excludeId && templateNameKey(item) === templateNameKey({ name, language }))) {
    throw Error("A template with this name and language already exists.");
  }
}

export function createTemplateService() {
  const visible = records => activeTemplatesForOrganization(records, loadSettings().organizationId);
  const named = records => templatesForOrganization(records, loadSettings().organizationId).filter(record => !record.deletedAt);
  const list = async (params) => {
    const activity = readActivity();
    const favoriteIds = new Set((activity.favorites ?? []).map(String));
    const relationships = campaignTemplateUsage();
    const result = queryTemplates(visible(loadTemplates()).map(toDetail), { ...params, relationships }, favoriteIds, activity.usage ?? {});
    return { ...result, records: result.records.map(item => ({ ...item, campaignUsage: relationships.summary(item.id) })) };
  };

  return {
    getTemplates: list,
    getRecentTemplates: (params) => list({ ...params, view: "recent", limit: 5 }),
    getFavoriteTemplates: (params) => list({ ...params, view: "favorites" }),
    async getTemplateById(id, { historical = false } = {}) {
      const records = loadTemplates();
      const template = (historical ? templatesForOrganization(records, loadSettings().organizationId) : visible(records)).find(item => String(item.id) === String(id));
      if (!template) throw Error("This template is no longer available.");
      return toDetail(template);
    },
    async toggleFavorite(id, favorite) {
      const key = String(id);
      if (!visible(loadTemplates()).some(item => String(item.id) === key)) throw Error("This template is no longer available.");
      const activity = readActivity();
      const favorites = new Set((activity.favorites ?? []).map(String));
      if (favorite) {
        favorites.add(key);
      } else {
        favorites.delete(key);
      }
      saveActivity({ ...activity, favorites: [...favorites] });
    },
    async deleteTemplate(ids) {
      return changeTemplateLifecycle(ids.map(id => ({ id })), loadSettings().organizationId, "delete");
    },
    async uploadHeader(file, onProgress) {
      const { organizationId } = loadSettings();
      if (uploaded.get(file)?.organizationId === organizationId) return uploaded.get(file);
      onProgress(0);
      const reference = await storeMedia(file, organizationId);
      uploaded.set(file, reference);
      onProgress(100);
      return reference;
    },
    async saveTemplate(draft, intent, original) {
      const records = loadTemplates();
      const current = original && latestRecord(visible(records), original);
      if (original && !canEdit(original)) throw Error("This template cannot be edited.");
      const { headerContent, bodySamples, languageCode, accountId } = draft;
      const numericAccountId = Number(accountId);
      checkName(named(records), draft.name, languageCode, current?.id);
      const now = new Date().toISOString();
      const record = {
        ...draft,
        id: current?.id ?? crypto.randomUUID(),
        status: intent === "approval" ? "pending" : "draft",
        demoApprovalAt: intent === "approval" ? Date.now() + 60_000 : undefined,
        demoApprovalOutcome: intent === "approval" && import.meta.env?.DEV && import.meta.env?.VITE_DEMO_REJECT_TEMPLATES === "true"
          ? "rejected" : undefined,
        rejectionReason: undefined,
        language: languageCode,
        accountId: Number.isSafeInteger(numericAccountId) && String(numericAccountId) === String(accountId) ? numericAccountId : accountId,
        examples: bodySamples,
        headerFormat: headerContent.format,
        headerText: headerContent.text ?? "",
        headerFileName: headerContent.media?.name ?? (headerContent.format === draft.headerFormat ? draft.headerFileName ?? "" : ""),
        createdAt: current?.createdAt || now,
        updatedAt: now,
      };
      persist(current ? records.map((item) => item.id === record.id ? record : item) : [record, ...records]);
      return toDetail(record);
    },
    async saveBody(original, body, name) {
      const records = loadTemplates();
      const current = latestRecord(visible(records), original);
      const copy = current.status === "approved";
      if (!copy && !canEdit(original)) throw Error("This template cannot be edited.");
      if (copy) checkName(named(records), name, current.language);
      const now = new Date().toISOString();
      const record = copy
        ? { ...current, id: crypto.randomUUID(), name, body, status: "draft", createdAt: now, updatedAt: now }
        : { ...current, body, updatedAt: now };
      persist(copy ? [record, ...records] : records.map((item) => item.id === record.id ? record : item));
      return toDetail(record);
    },
  };
}


