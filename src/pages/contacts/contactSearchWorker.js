import { readArchivedContacts, readStoredContactData } from "./contactStore.js";
import { queryContacts, contactPage } from "./contactQuery.js";
import { buildIndexes } from "./contactStats.js";
import { normalizePhone } from "./contactData.js";
import { phoneMatches, phoneQuery, searchText } from "../../services/searchValues.js";
import { countAudienceMemberships, eligibleIndividualSelection, resolveAudiencePlan } from "../campaigns/audiencePlan.js";

import { measureSegments } from "../../services/demoSegments.js";
import { resolveSegmentCampaign } from "../campaigns/segmentAudience.js";

function getEligibleContacts(contacts) {
  const eligible = [];
  for (const { id, name, phone, consent, tags, archivedAt } of contacts) {
    if (archivedAt) continue;
    const number = consent === "opted_in" && normalizePhone(phone);
    if (number) eligible.push({ id, name, number, tags });
  }
  return eligible;
}

self.onmessage = async ({ data: { type, criteria, selection, includeRecipients, organizationId, segments } }) => {
  try {
    if (type === "archive") {
      self.postMessage({ result: await readArchivedContacts(organizationId, criteria) });
      return;
    }
    const data = await readStoredContactData(organizationId);
    if (type === "segmentCounts") {
      const metadata = data.metadata ?? buildIndexes(data).metadata;
      self.postMessage({ result: measureSegments(data.contacts, metadata, segments) });
      return;
    }
    if (type === "audiencePlan") {
      const metadata = data.metadata ?? buildIndexes(data).metadata;
      if (segments) {
        self.postMessage({ result: resolveSegmentCampaign(data.contacts, metadata, selection, segments, includeRecipients) });
        return;
      }
      const index = getEligibleContacts(data.contacts);
      const result = {
        ...resolveAudiencePlan(metadata, eligibleIndividualSelection(selection, index), includeRecipients, index),
        ...countAudienceMemberships(data.contacts, metadata, selection),
      };
      self.postMessage({ result });
      return;
    }
    if (type === "audienceSearch") {
      const digits = phoneQuery(criteria.query);
      const matches = getEligibleContacts(data.contacts).filter(({ name, number }) =>
        searchText(name).includes(criteria.query) || phoneMatches(number, digits));
      const page = contactPage(matches, criteria.page, criteria.size ?? 50);
      self.postMessage({ result: { ...page, total: matches.length, records: page.records.map(({ id, name, number }) => ({ id, name, number })) } });
      return;
    }
    const matches = queryContacts(data.contacts, criteria.query, criteria.filters, criteria.sort);
    self.postMessage({
      result: {
        ...contactPage(matches, criteria.page, criteria.size),
        total: matches.length,
        version: data.version,
        metadata: data.metadata ?? buildIndexes(data).metadata,
      }
    });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
