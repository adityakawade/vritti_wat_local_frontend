import { audienceSegment, countAudienceMemberships, eligibleIndividualSelection, resolveAudiencePlan } from "./audiencePlan.js";
import { isSegment } from "../../services/demoSegments.js";
import { segmentDefinitions } from "../../services/segmentRepository.js";
import { resolveSegmentCampaign } from "./segmentAudience.js";
import { contactOrganization, loadContacts } from "../contacts/contactData.js";
import { contactSearchIntent, queryContactDatabase, readAudienceIndex } from "../contacts/contactRepository.js";
import { usesContactDatabase } from "../contacts/contactStore.js";
import { contactPage, defaultFilters } from "../contacts/contactQuery.js";
import { phoneMatches, phoneQuery, searchText } from "../../services/searchValues.js";

export { audienceSegment, getCampaignAudiences, optedInSegment, resolveCampaignAudience } from "./audiencePlan.js";

export const audiencePageSize = 4;

export function pageAudienceTags(metadata, query, page, recentTagId, segments = [audienceSegment(metadata)]) {
  const recent = metadata.tagGroups.find(tag => tag.id === recentTagId);
  const results = [...metadata.tagGroups, ...segments]
    .filter(({ id, name }) => id !== recentTagId && searchText(name).includes(query));
  if (recent) results.unshift(recent);
  return { ...contactPage(results, page, audiencePageSize), total: results.length };
}

export async function searchAudienceContacts(text, page, signal, organizationId = contactOrganization()) {
  const intent = contactSearchIntent(text, defaultFilters);
  if (!intent.active) return contactPage([], 1, audiencePageSize);
  if (usesContactDatabase(organizationId)) return queryContactDatabase({ type: "audienceSearch", criteria: { query: intent.query, page, size: audiencePageSize } }, { signal, organizationId });
  const digits = phoneQuery(intent.query);
  const matches = readAudienceIndex(organizationId).filter(({ name, number }) => searchText(name).includes(intent.query) || phoneMatches(number, digits));
  const result = contactPage(matches, page, audiencePageSize);
  return { ...result, total: matches.length, records: result.records.map(({ id, name, number }) => ({ id, name, number })) };
}

function requiresAudienceRows(selection, includeRecipients) {
  const { groups, contacts } = selection;
  return includeRecipients || groups.length > 1 || Boolean(groups.length && contacts.length);
}

export function resolveDemoAudience(metadata, selection, includeRecipients = false) {
  return resolveAudiencePlan(metadata, selection, includeRecipients,
    requiresAudienceRows(selection, includeRecipients) ? readAudienceIndex() : []);
}

export async function planDemoAudience(metadata, selection, includeRecipients = false, signal, organizationId = contactOrganization()) {
  if (selection.groups.some(id => isSegment(id) && id !== audienceSegment(metadata).id)) {
    const segments = await segmentDefinitions(organizationId, selection.groups);
    signal?.throwIfAborted();
    if (usesContactDatabase(organizationId)) {
      return queryContactDatabase({ type: "audiencePlan", selection, includeRecipients, segments }, { signal, organizationId });
    }
    return resolveSegmentCampaign(loadContacts({ strict: true, organizationId }).contacts, metadata, selection, segments, includeRecipients);
  }
  if (!selection.groups.length && !selection.contacts.length && !includeRecipients) return resolveDemoAudience(metadata, selection);
  if (usesContactDatabase(organizationId)) {
    return queryContactDatabase({ type: "audiencePlan", selection, includeRecipients }, { signal, organizationId });
  }
  const index = readAudienceIndex(organizationId);
  const summary = resolveAudiencePlan(metadata, eligibleIndividualSelection(selection, index), includeRecipients, index);
  return { ...summary, ...countAudienceMemberships(loadContacts({ strict: true, organizationId }).contacts, metadata, selection) };
}
