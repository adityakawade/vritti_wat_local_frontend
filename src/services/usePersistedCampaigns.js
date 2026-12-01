import { useEffect, useState } from "react";
import { campaignCatalogEvent, campaignStorageKey, readPersistedCampaigns } from "./demoCampaigns.js";

export default function usePersistedCampaigns(enabled = true) {
  const [campaigns, setCampaigns] = useState(() => enabled ? readPersistedCampaigns() : null);
  useEffect(() => {
    if (!enabled) return;
    const refresh = event => {
      if (event.type !== "storage" || event.key === campaignStorageKey || event.key === null) setCampaigns(readPersistedCampaigns());
    };
    const timer = setTimeout(() => setCampaigns(readPersistedCampaigns()), 0);
    window.addEventListener(campaignCatalogEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(campaignCatalogEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [enabled]);
  return campaigns;
}
