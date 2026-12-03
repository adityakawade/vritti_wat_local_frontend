export function toggleCampaignSelection(selection, rows, checked) {
  const next = new Set(selection);
  for (const { campaign } of rows) {
    if (checked) next.add(campaign.id);
    else next.delete(campaign.id);
  }
  return next;
}

export function campaignSelectionCounts(selection, matching, page) {
  if (!selection.size) return { onPage: 0, outsidePage: 0, filteredOut: 0 };
  const selected = rows => rows.reduce((count, { campaign }) => count + Number(selection.has(campaign.id)), 0);
  const onPage = selected(page);
  const inResults = selected(matching);
  return { onPage, outsidePage: inResults - onPage, filteredOut: selection.size - inResults };
}
