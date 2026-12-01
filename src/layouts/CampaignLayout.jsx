import { useEffect, useRef, useState } from "react";
import { Outlet, useOutletContext } from "react-router-dom";
import { campaignCatalogEvent, campaignStorageKey, campaignsForOrganization, loadCampaigns, saveCampaigns } from "../services/demoCampaigns.js";

const CampaignLayout = () => {
  const { settings } = useOutletContext();
  const [campaigns, setCampaigns] = useState(loadCampaigns);
  const [storageError, setStorageError] = useState(false);
  const latest = useRef(campaigns);

  useEffect(() => {
    function refresh(event) {
      if (event.type === "storage" && event.key !== campaignStorageKey) return;
      const records = loadCampaigns();
      latest.current = records;
      setCampaigns(records);
    }
    window.addEventListener(campaignCatalogEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(campaignCatalogEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const commit = (next) => {
    latest.current = next;
    setCampaigns(next);
    const saved = saveCampaigns(next);
    setStorageError(!saved);
    return saved;
  };

  const addCampaign = (campaign) => {
    const record = { ...campaign, id: crypto.randomUUID(), createdAt: new Date().toISOString(), sent: 0, costInPaise: 0 };
    commit([record, ...latest.current]);
    return record;
  };

  const saveDraft = (draft) => {
    const existing = latest.current.find(record => record.id === draft.id);
    if (existing && existing.status !== "draft") return false;
    const record = { createdAt: new Date().toISOString(), sent: 0, costInPaise: 0, ...existing, ...draft, status: "draft" };
    return commit([record, ...latest.current.filter(item => item.id !== draft.id)]);
  };

  const submitDraft = (id, campaign) => {
    const existing = latest.current.find(record => record.id === id);
    if (existing && existing.status !== "draft") return null;
    const record = { ...campaign, id, createdAt: existing?.createdAt ?? new Date().toISOString(), sent: 0, costInPaise: 0 };
    const next = [record, ...latest.current.filter(item => item.id !== id)];
    if (!saveCampaigns(next, { allowInMemoryFallback: false })) return false;
    latest.current = next;
    setCampaigns(next);
    setStorageError(false);
    return record;
  };

  const deleteDraft = id => commit(latest.current.filter(record => record.id !== id || record.status !== "draft"));

  const duplicateCampaign = (campaign) => addCampaign({
    organizationId: campaign.organizationId ?? settings.organizationId,
    name: `${campaign.name} (copy)`,
    templateId: campaign.templateId,
    numberId: campaign.numberId,
    audienceSelection: campaign.audienceSelection,
    ...(campaign.audienceSelection ? {} : {
      audienceId: campaign.audienceId,
      ...(campaign.audienceTagSnapshot && { audienceSelection: { tagIds: campaign.audienceTagSnapshot.map(({ id }) => id), contactIds: [] } }),
    }),
    schedulePreference: campaign.schedulePreference,
    retryCappedNextDay: campaign.retryCappedNextDay,
    status: "draft",
    scheduledAt: null,
    retriedAt: null,
  });

  const queueDemoRetries = (id) => {
    const retriedAt = new Date().toISOString();
    commit(latest.current.map((campaign) =>
      campaign.id === id && campaign.status === "completed" && !campaign.retriedAt
        ? { ...campaign, retriedAt }
        : campaign,
    ));
  };

  return <>
    {storageError && <p role="alert" className="mb-3 text-sm text-red-300">Browser storage could not save the campaign list. Your changes are available in this tab until you reload.</p>}
    <Outlet context={{ campaigns: campaignsForOrganization(campaigns, settings.organizationId),
      saveDraft, submitDraft, deleteDraft, duplicateCampaign, queueDemoRetries, settings }} />
  </>;
};

export default CampaignLayout;
