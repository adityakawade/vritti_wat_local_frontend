import { useEffect, useState } from "react";
import { fetchContactMetadata } from "./contactRepository.js";
import { getImportJob, isImportRunning, subscribeImportJob } from "./contactImportJob.js";

export default function useRelationshipTagMetadata(organizationId) {
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    let active = true;
    let request = 0;
    let seenImport;
    const refresh = () => {
      const version = ++request;
      const publish = metadata => {
        if (active && version === request) setSnapshot({ organizationId, metadata });
      };
      void fetchContactMetadata(organizationId).then(publish, () => publish(null));
    };
    const unsubscribe = subscribeImportJob(() => {
      const job = getImportJob();
      if (job?.organizationId === organizationId && !isImportRunning(job) && job.id !== seenImport) {
        seenImport = job.id;
        refresh();
      }
    });
    const onStorage = event => {
      if (event.key === null || event.key.startsWith("campaign-platform-demo-contact")) refresh();
    };
    refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, [organizationId]);
  return snapshot?.organizationId === organizationId ? snapshot.metadata : undefined;
}
