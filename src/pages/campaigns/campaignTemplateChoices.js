import { searchText } from "../../services/searchValues.js";
import { contactPage } from "../contacts/contactQuery.js";

export const templatePageSize = 4;
export const templateStatusLabel = status => status ? status[0].toUpperCase() + status.slice(1) : "Unavailable";

export function campaignTemplateChoices(templates, selectedId, query, page) {
  const term = searchText(query);
  const matches = templates.filter(({ id, name, status }) =>
    (status === "approved" || String(id) === selectedId) && searchText(name).includes(term));
  const selectedIndex = matches.findIndex(({ id }) => String(id) === selectedId);
  return { ...contactPage(matches, page + 1, templatePageSize), total: matches.length,
    selectedPage: selectedIndex < 0 ? 1 : Math.floor(selectedIndex / templatePageSize) + 1 };
}
