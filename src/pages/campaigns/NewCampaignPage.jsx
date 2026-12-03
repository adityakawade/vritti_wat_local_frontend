import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { Plus, Upload } from "lucide-react";
import { button, compactButton, formField, primary } from "../../components/ui/controlStyles.js";
import { whatsAppAccountForTemplate, whatsAppAccountsForOrganization } from "../../services/demoSettings.js";
import { withCampaignLifecycleLock } from "../../services/archiveRepository.js";
import { loadTemplates, recordTemplateUsage, templateCatalogEvent, activeTemplatesForOrganization } from "../../services/demoTemplates.js";
import { emptyContactMetadata, fetchContactMetadata, fetchAudienceIndex, readContactMetadata } from "../contacts/contactRepository.js";
import { acknowledgeCampaignImport, getCampaignImportResult, getImportJob, isImportRunning, showImport, subscribeImportJob } from "../contacts/contactImportJob.js";
import ContactImport from "../contacts/components/ContactImport.jsx";
import { CampaignTemplateEditor } from "../templates/TemplateDraftPage.jsx";
import { usesContactDatabase } from "../contacts/contactStore.js";
import { SavedWhatsAppPreview } from "../templates/components/WhatsAppPreview.jsx";
import { buttonTypes, languageOptions, restoreButtons } from "../templates/builderModel.js";
import { headerOptions } from "../templates/headerModel.js";
import { readMedia } from "../templates/headerMediaStore.js";
import { optedInSegment, planDemoAudience, resolveDemoAudience } from "./campaignAudience.js";
import CampaignAudienceSelector from "./components/CampaignAudienceSelector.jsx";
import CampaignTemplatePicker from "./components/CampaignTemplatePicker.jsx";
import ConfirmCampaign from "./components/ConfirmCampaign.jsx";
import { templateStatusLabel } from "./campaignTemplateChoices.js";
import { canPersistCampaignDraft, campaignLaunchBlock, campaignSendingNumbers, campaignStepBlocks, compatibleSender } from "./campaignReadiness.js";
import { campaignAudienceTagIds, snapshotCampaignTags } from "../../services/tagCampaignRelationships.js";
import { isSegment, loadSegments } from "../../services/demoSegments.js";
import { writeAudienceSnapshot } from "../../services/audienceSnapshots.js";
import { messageTemplateSnapshot } from "../../services/inboxTemplates.js";
import "./campaignWizard.css";

const steps = ["Audience", "Template", "Schedule", "Confirm"];
const field = formField + " mt-2 w-full";
const wizardPrimaryAction = primary + " inline-flex items-center gap-1.5 disabled:opacity-50";

const toggle = (values, value) => values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

const NewCampaignPage = () => {
  const { campaigns, saveDraft, submitDraft, settings } = useOutletContext();
  const accounts = whatsAppAccountsForOrganization(settings);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [segments, setSegments] = useState(() => loadSegments(settings.organizationId));
  const requestedSegment = params.get("segment");
  const requestedDraft = params.get("draft");
  const [initial] = useState(() => campaigns.find(record =>
    record.id === requestedDraft && record.status === "draft" &&
    (record.organizationId ?? settings.organizationId) === settings.organizationId));
  const [draftId] = useState(() => initial?.id ?? crypto.randomUUID());
  const [restoring, setRestoring] = useState(Boolean(initial));
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState(null);
  const [importRefreshFailed, setImportRefreshFailed] = useState(false);
  const linkedTagApplied = useRef(Boolean(initial));
  const [editor, setEditor] = useState(null);
  const [metadata, setMetadata] = useState(() => readContactMetadata(settings.organizationId));
  const [review, setReview] = useState(null);
  const [templateCatalog, setTemplates] = useState(loadTemplates);
  const templates = activeTemplatesForOrganization(templateCatalog, settings.organizationId);
  const [savedTemplate, setSavedTemplate] = useState(null);
  const [selection, setSelection] = useState(() => {
    const tag = params.get("tag");
    const segment = segments.find(item => item.id === requestedSegment);
    const linked = metadata?.tagGroups.find(group => group.name === tag && group.count);
    const groups = initial
      ? [...campaignAudienceTagIds(initial), ...(initial.audienceSelection?.segmentIds ?? []), ...(initial.audienceSelection?.includeAllOptedIn ? [optedInSegment] : [])]
      : segment ? [segment.id] : linked ? [linked.id] : [];
    const selection = { groups, contacts: [] };
    return { ...selection, audience: groups.length > 1 || groups.some(id => isSegment(id) && id !== optedInSegment) ? null : resolveDemoAudience(metadata ?? emptyContactMetadata, selection) };
  });
  const [name, setName] = useState(initial?.name ?? "");
  const [templateId, setTemplateId] = useState(() => {
    if (initial?.templateId != null) return String(initial.templateId);
    const requested = params.get("template") ?? params.get("templateId");
    return templates.some(({ id }) => String(id) === requested) ? requested : "";
  });
  const [senderId, setSenderId] = useState(initial?.numberId == null ? "" : String(initial.numberId));
  const [senderNotice, setSenderNotice] = useState("");
  const [timing, setTiming] = useState(initial?.schedulePreference?.timing ?? "now");
  const [date, setDate] = useState(initial?.schedulePreference?.date ?? "");
  const [speed, setSpeed] = useState(initial?.schedulePreference?.speed ?? "");
  const [retry, setRetry] = useState(initial?.retryCappedNextDay ?? true);
  const [step, setStep] = useState(() => steps[initial?.step] ? initial.step : 0);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const selectionVersion = useRef(0);
  const metadataVersion = useRef(0);
  const audienceRequest = useRef(null);
  const confirmationRequest = useRef(null);
  const submitting = useRef(false);
  const importJob = useSyncExternalStore(subscribeImportJob, () => {
    const job = getImportJob();
    return job?.organizationId === settings.organizationId ? job : null;
  }, () => null);
  const campaignContext = `${settings.organizationId}:${draftId}`;
  const pendingImport = useSyncExternalStore(subscribeImportJob, () => getCampaignImportResult(campaignContext), () => null);
  const campaignImport = importJob?.campaignContext === campaignContext && (isImportRunning(importJob) || importJob.status === "Failed") ? importJob : null;
  const awaitingImport = Boolean(campaignImport || pendingImport);
  const heading = useRef(null);
  const focusAudienceOnReturn = useRef(false);
  const template = templates.find(({ id }) => String(id) === templateId);
  const latestSavedStatus = templates.find(({ id }) => String(id) === savedTemplate?.id)?.status ?? savedTemplate?.status;
  const account = whatsAppAccountForTemplate(template, accounts);
  const numbers = campaignSendingNumbers(template, accounts);
  const sender = numbers.find(({ id }) => String(id) === senderId);
  if (senderId && !sender) {
    setSenderId("");
    setSenderNotice(template ? "The previous sender is unavailable for this template. Choose a connected sender."
      : "The previous sender is no longer available.");
  }
  const { groups, contacts, audience } = selection;
  const catalog = metadata ?? emptyContactMetadata;
  const importedCount = catalog.tagGroups.find(({ id }) => id === importFeedback?.id)?.count ?? 0;
  const rate = speed === "" ? 20 : Number(speed);
  const firstName = (review?.recipients[0]?.name ?? contacts[0]?.name)?.trim().split(/\s+/, 1)[0] || "Sample";
  const compatible = Boolean(template && sender);
  const prerequisites = { name, count: audience?.count, template, compatible, timing, date, rate };
  const stepBlocks = campaignStepBlocks(prerequisites);
  const launchBlock = campaignLaunchBlock(prerequisites);

  const persist = useEffectEvent(() => writeDraft());
  function writeDraft() {
    if (restoring || !canPersistCampaignDraft(name, initial)) return false;
    const saved = saveDraft({
      id: draftId, organizationId: settings.organizationId, name, templateId, numberId: senderId, step,
      audienceSelection: { tagIds: groups.filter(id => !isSegment(id)), segmentIds: groups.filter(id => isSegment(id) && id !== optedInSegment), contactIds: contacts.map(contact => contact.id),
        includeAllOptedIn: groups.includes(optedInSegment) },
      schedulePreference: { timing, date, speed }, retryCappedNextDay: retry, updatedAt: new Date().toISOString(),
    });
    if (saved && params.get("draft") !== draftId) setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set("draft", draftId);
      return next;
    }, { replace: true });
    return saved;
  }
  useEffect(() => {
    if (!restoring && canPersistCampaignDraft(name, initial)) persist();
  }, [initial, restoring, name, templateId, senderId, groups, contacts, step, timing, date, speed, retry]);
  useEffect(() => {
    const refresh = () => setTemplates(loadTemplates());
    window.addEventListener(templateCatalogEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(templateCatalogEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    if (step > 0 || focusAudienceOnReturn.current) heading.current?.focus();
    focusAudienceOnReturn.current = false;
  }, [step]);
  useEffect(() => () => {
    audienceRequest.current?.abort();
    confirmationRequest.current?.abort();
  }, []);

  const goTo = (next) => {
    setError("");
    if (step > 0 && next === 0) focusAudienceOnReturn.current = true;
    if (next < 3) setReview(null);
    setStep(next);
  };

  const updateSelection = async (groups, contacts, source = catalog) => {
    audienceRequest.current?.abort();
    const request = new AbortController();
    audienceRequest.current = request;
    const version = ++selectionVersion.current;
    const next = { groups, contacts };
    setSelection({ ...next, audience: null });
    try {
      const audience = await planDemoAudience(source, next, false, request.signal, settings.organizationId);
      if (version === selectionVersion.current) {
        setSelection({ ...next, audience });
        setError("");
        return audience;
      }
    } catch {
      if (!request.signal.aborted && version === selectionVersion.current) setError("Unable to load the selected audience.");
    }
  };

  const openAudience = async () => {
    const version = selectionVersion.current;
    const request = ++metadataVersion.current;
    try {
      const source = await fetchContactMetadata(settings.organizationId);
      if (request !== metadataVersion.current) return;
      setMetadata(source);
      if (requestedSegment && !linkedTagApplied.current && version === selectionVersion.current) {
        linkedTagApplied.current = true;
        if (segments.some(({ id }) => id === requestedSegment)) void updateSelection(groups, contacts, source);
        else setError("This segment is unavailable. Choose another audience.");
      }
      const requested = source.tagGroups.find(group => group.name === params.get("tag") && group.count);
      if (version === selectionVersion.current && !linkedTagApplied.current && !groups.length && requested) {
        linkedTagApplied.current = true;
        updateSelection([requested.id], contacts, source);
      }
    } catch {
      if (request === metadataVersion.current) setError("Unable to load audience filters.");
    }
  };
  const loadLinkedAudience = useEffectEvent(openAudience);
  const restoreAudience = useEffectEvent(async signal => {
    try {
      const source = await fetchContactMetadata(settings.organizationId);
      const ids = new Set(initial?.audienceSelection?.contactIds ?? []);
      const available = new Map(ids.size ? (await fetchAudienceIndex(settings.organizationId)).filter(contact => ids.has(contact.id)).map(contact => [contact.id, contact]) : []);
      const selected = [...ids].map(id => available.get(id) ?? { id, name: "Unavailable contact", number: "" });
      if (signal.aborted) return;
      setMetadata(source);
      const existingGroups = new Set(source.tagGroups.map(group => group.id));
      const requestedGroups = [
        ...campaignAudienceTagIds(initial, existingGroups),
        ...(initial.audienceSelection?.segmentIds ?? []),
        ...((initial.audienceSelection?.includeAllOptedIn ?? (initial.audienceId === optedInSegment)) ? [optedInSegment] : []),
      ];
      const restoredGroups = requestedGroups.filter(id => id === optedInSegment || existingGroups.has(id) || segments.some(segment => segment.id === id));
      const restoredAudience = await updateSelection(restoredGroups, selected, source);
      if (signal.aborted) return;
      const blocked = campaignStepBlocks({ ...prerequisites, count: restoredAudience?.count })
        .findIndex((reason, index) => index < step && Boolean(reason));
      if (!signal.aborted && restoredGroups.length !== requestedGroups.length) {
        setStep(0);
        setError("A selected tag or segment was deleted. Review the remaining audience before continuing.");
      } else if (blocked !== -1) {
        setStep(blocked);
        setError("Review the restored campaign settings before continuing.");
      } else if (!signal.aborted && ids.size !== available.size) {
        setError("Some selected contacts are unavailable and will be excluded from sending.");
      }
      if (!signal.aborted) setRestoring(false);
    } catch {
      if (!signal.aborted) setError("Campaign audience could not be restored. Reload to try again.");
    }
  });
  useEffect(() => {
    if (!initial) return;
    const controller = new AbortController();
    const timer = setTimeout(() => { void restoreAudience(controller.signal); }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [initial]);
  const requestedTag = params.get("tag");
  useEffect(() => {
    if (!requestedSegment && !requestedTag && !usesContactDatabase(settings.organizationId)) return;
    const timer = setTimeout(() => { void loadLinkedAudience(); }, 0);
    return () => clearTimeout(timer);
  }, [requestedTag, requestedSegment, settings.organizationId]);

  const applyImportResult = useEffectEvent((job, source, succeeded) => {
    const group = succeeded ? source?.tagGroups.find(({ name }) => name === job.tag) : undefined;
    if (source) {
      ++metadataVersion.current;
      setMetadata(source);
    }
    setImportFeedback({ id: group?.id, tag: job.tag, status: job.status });
    if (group?.count && !groups.includes(group.id)) {
      void updateSelection([...groups, group.id], contacts, source);
    } else if (source && (groups.length || contacts.length)) {
      void updateSelection(groups, contacts, source);
    }
    acknowledgeCampaignImport(campaignContext, job.id);
  });

  useEffect(() => {
    if (!pendingImport || restoring || importRefreshFailed) return;
    let active = true;
    const timer = setTimeout(async () => {
      const succeeded = pendingImport.status === "Completed" || pendingImport.status === "Completed with issues";
      try {
        const source = pendingImport.linked ? await fetchContactMetadata(pendingImport.organizationId) : null;
        if (active) applyImportResult(pendingImport, source, succeeded);
      } catch {
        if (active) setImportRefreshFailed(true);
      }
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [pendingImport, restoring, importRefreshFailed]);

  async function withVerifiedAudience(onVerified, snapshot) {
    const request = new AbortController();
    confirmationRequest.current = request;
    const selectionAtStart = selectionVersion.current;
    submitting.current = true;
    setChecking(true);
    try {
      const latest = await fetchContactMetadata(settings.organizationId);
      const currentSegments = loadSegments(settings.organizationId);
      const missingSegment = groups.some(id => isSegment(id) && id !== optedInSegment && !currentSegments.some(segment => segment.id === id));
      const plan = await planDemoAudience(latest, selection, true, request.signal, settings.organizationId);
      if (request.signal.aborted || selectionAtStart !== selectionVersion.current) return;
      const changed = missingSegment || (groups.some(id => isSegment(id) && id !== optedInSegment) && plan.name !== audience.name) || plan.count !== audience.count || plan.totalEntries !== audience.totalEntries ||
        (snapshot && JSON.stringify(plan) !== JSON.stringify(snapshot));
      if (changed) {
        setMetadata(latest);
        setSegments(currentSegments);
        const available = new Map(contacts.length ? (await fetchAudienceIndex(settings.organizationId)).map(({ id, name, number }) => [id, { id, name, number }]) : []);
        if (request.signal.aborted || selectionAtStart !== selectionVersion.current) return;
        await updateSelection(groups.filter(id => id === optedInSegment ? latest.optedInUnique > 0 :
          currentSegments.some(segment => segment.id === id) || latest.tagGroups.some(group => group.id === id && group.count > 0)),
        contacts.map(({ id }) => available.get(id)).filter(Boolean), latest);
        if (request.signal.aborted) return;
        goTo(0);
        setError("The recipient list changed. Review your audience again.");
        return;
      }
      await onVerified(plan, request.signal, latest);
    } catch {
      if (!request.signal.aborted) setError("Unable to verify the selected audience.");
    } finally {
      submitting.current = false;
      if (!request.signal.aborted) setChecking(false);
    }
  }

  function requestStep(next) {
    if (submitting.current || restoring || next === step) return;
    if (next < step) { goTo(next); return; }
    if (awaitingImport || !audience) return;
    const blocked = campaignStepBlocks(prerequisites).find((reason, index) => index < next && Boolean(reason));
    if (blocked) { setError(blocked); return; }
    if (next < 3) { goTo(next); return; }
    void withVerifiedAudience(plan => {
      const scheduleError = campaignStepBlocks(prerequisites)[2];
      if (scheduleError) { setError(scheduleError); return; }
      setReview(plan);
      goTo(3);
    });
  }

  async function queueCampaign(plan, signal, latestMetadata) {
    const latestTemplates = loadTemplates();
    const currentTemplate = activeTemplatesForOrganization(latestTemplates, settings.organizationId)
      .find(record => String(record.id) === templateId);
    if (currentTemplate?.status !== "approved" || currentTemplate.updatedAt !== template.updatedAt) {
      setTemplates(latestTemplates);
      setError("The template or schedule changed. Review it before sending.");
      return;
    }
    const media = currentTemplate.headerContent?.media;
    if (media) {
      const file = await Promise.resolve().then(() => readMedia(media.id, media.organizationId)).catch(() => null);
      if (signal.aborted) return;
      if (!file?.size) { setError("The template’s header file is unavailable. Review the template before sending."); return; }
    }
    const blocked = campaignLaunchBlock({ ...prerequisites, count: plan.count, template: currentTemplate,
      compatible: compatibleSender(currentTemplate, sender, accounts) });
    if (blocked) {
      setError(blocked);
      return;
    }
    const status = timing === "later" ? "scheduled" : "queued";
    const tagIds = groups.filter(id => !isSegment(id));
    const segmentIds = groups.filter(id => isSegment(id) && id !== optedInSegment);
    const segmentSnapshot = loadSegments(settings.organizationId).filter(({ id }) => segmentIds.includes(id));
    const effectiveTagIds = [...new Set([...tagIds, ...segmentSnapshot.flatMap(segment => segment.tagIds ?? [])])];
    const resolveOnSchedule = status === "scheduled" && segmentIds.length > 0;
    let recipientSnapshot;
    if (!resolveOnSchedule) {
      recipientSnapshot = crypto.randomUUID();
      await writeAudienceSnapshot("campaigns", settings.organizationId, recipientSnapshot, plan.recipients);
      if (signal.aborted) return;
    }
    const campaign = await withCampaignLifecycleLock(() => {
      if (signal.aborted) return;
      const canStillUseTemplate = activeTemplatesForOrganization(loadTemplates(), settings.organizationId)
        .some(record => String(record.id) === templateId && record.status === "approved" && record.updatedAt === currentTemplate.updatedAt);
      if (!canStillUseTemplate) { setError("The template changed. Choose an available template before sending."); return; }
      return submitDraft(draftId, {
        organizationId: settings.organizationId, name: name.trim(), numberId: sender.id, senderNumber: sender.number, templateId,
        templateSnapshot: messageTemplateSnapshot(currentTemplate),
        audienceId: groups[0] || "individual",
        audienceName: plan.name, audienceCount: plan.count,
        ...(!resolveOnSchedule && (recipientSnapshot ? { recipientSnapshot } : { recipients: plan.recipients })),
        ...(segmentIds.length > 0 && { audienceSegmentSnapshot: segmentSnapshot, resolveOnSchedule }),
        audienceSelection: { tagIds, segmentIds, contactIds: contacts.map(({ id }) => id),
          includeAllOptedIn: groups.includes(optedInSegment) },
        audienceTagSnapshot: snapshotCampaignTags(effectiveTagIds, latestMetadata),
        messagesPerSecond: rate, retryCappedNextDay: retry, firstName, status,
        scheduledAt: status === "scheduled" ? new Date(date).toISOString() : null,
      });
    });
    if (campaign === undefined) return;
    if (campaign === false) {
      setError("Browser storage could not save this send plan. The campaign is still a draft. Try a smaller audience or free up browser storage.");
      return;
    }
    if (!campaign) { setError("This campaign was already submitted."); return; }
    recordTemplateUsage(templateId);
    const notice = { scheduled: "Demo campaign scheduled.", queued: "Demo campaign queued." };
    navigate(`/campaigns/${campaign.id}`, { state: { notice: notice[status] } });
  }

  function submit(event) {
    event.preventDefault();
    if (step < 3) { requestStep(step + 1); return; }
    if (submitting.current || restoring || awaitingImport) return;
    const blocked = campaignLaunchBlock(prerequisites);
    if (blocked) { setError(blocked); return; }
    void withVerifiedAudience(queueCampaign, review);
  }

  const preview = template && <SavedWhatsAppPreview key={`${template.id}:${template.updatedAt ?? ""}`} template={{
    ...template,
    accountId: String(template.accountId ?? ""),
    headerContent: template.headerContent ?? { format: template.headerFormat ?? "none", text: template.headerText },
    bodySamples: { ...template.examples, ...template.bodySamples, first_name: firstName },
  }} accounts={account ? [{
    id: String(template.accountId), name: account.name ?? "WhatsApp account",
    phone: (sender ?? numbers.find(({ id }) => String(id) === String(template.accountId)) ?? numbers[0])?.number,
  }] : []} />;

  if (requestedDraft && requestedDraft !== draftId) return <p role="alert">This draft is unavailable. <Link to="/campaigns" className="text-primary underline">Back to campaigns</Link></p>;

  return (<>
    <form onSubmit={submit} onChange={() => setError("")} aria-busy={checking || restoring}
      className={step === 0 ? "min-w-0 gap-2" : step === 3 ? "min-w-0 gap-3" : "workspace-layout"}
      data-campaign-audience={step === 0 ? "" : undefined} data-campaign-template={step === 1 ? "" : undefined}
      data-campaign-confirm={step === 3 ? "" : undefined} noValidate>
      <ol aria-label="Campaign progress" className="grid shrink-0 grid-cols-2 border-b border-slate-700 sm:grid-cols-4">
        {steps.map((label, index) => {
          const reason = index > step ? stepBlocks.slice(0, index).find(Boolean) : "";
          const disabled = checking || restoring || Boolean(reason) || (index > step && awaitingImport);
          return <li key={label} className="min-w-0">
            <button type="button" aria-current={index === step ? "step" : undefined} title={reason || undefined}
              className={"view-tab h-full w-full enabled:cursor-pointer focus-visible:-outline-offset-2 " +
                (index === step ? "" : "enabled:hover:bg-field")}
              disabled={disabled} onClick={() => requestStep(index)}>{index + 1}. {label}</button>
          </li>;
        })}
      </ol>
      <section inert={checking && step < 3}
        className={step === 0 ? "section-panel campaign-audience-card campaign-audience-scroll grid min-h-0 flex-1 content-start gap-1.5 overflow-y-auto overscroll-contain"
          : step === 3 ? "section-panel flex min-h-0 flex-1 flex-col gap-3"
            : "workspace-layout section-panel" + (step === 1 ? " min-h-0 content-start overflow-auto overscroll-contain" : "")}>
        {step === 2 && <h2 ref={heading} tabIndex={-1} className="section-heading">{steps[step]}</h2>}
        {step === 0 && <>
          <label className="section-heading w-full max-w-[400px]">Campaign name<input className={field + " font-normal tracking-normal"} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <h2 ref={heading} tabIndex={-1} className="section-heading">Campaign Audience</h2>
            <button type="button" className={wizardPrimaryAction} disabled={restoring || Boolean(pendingImport)} onClick={() => {
              if (getImportJob()) showImport(true);
              else { void openAudience(); setImporting(true); }
            }}><Upload size={16} aria-hidden="true" />Import new contacts</button>
            {campaignImport && <p role="status" className="col-span-2 text-sm text-muted">Finish or dismiss the import result to continue.</p>}
            {pendingImport && (importRefreshFailed
              ? <div className="col-span-2 flex flex-wrap items-center gap-2 text-sm">
                <p role="alert">Unable to refresh the imported audience.</p>
                <button type="button" className={compactButton} onClick={() => setImportRefreshFailed(false)}>Retry audience refresh</button>
              </div>
              : <p role="status" className="col-span-2 text-sm text-muted">Checking imported contacts for eligibility…</p>)}
            {!awaitingImport && importFeedback && <p role="status" className="col-span-2 wrap-anywhere text-sm text-muted">
              {importFeedback.status === "Failed" || importFeedback.status === "Cancelled"
                ? `Import ${importFeedback.status.toLowerCase()}. No audience was selected automatically.`
                : importedCount
                  ? `${importFeedback.tag} · ${importedCount.toLocaleString()} eligible · ${groups.includes(importFeedback.id) ? "Selected" : "Available"}`
                  : `${importFeedback.tag} · No eligible contacts were added.`}
            </p>}
          </div>
          {restoring ? <p role="status">Restoring selected contacts…</p> : <CampaignAudienceSelector organizationId={settings.organizationId} segments={segments} metadata={catalog} groups={groups} contacts={contacts} audience={audience} onOpen={openAudience}
            recentTagId={importFeedback?.id}
            onGroupToggle={id => updateSelection(toggle(groups, id), contacts)}
            onContactToggle={item => updateSelection(groups, contacts.some(({ id }) => id === item.id)
              ? contacts.filter(({ id }) => id !== item.id) : [...contacts, item])} />}
          {importJob && importJob.processed < importJob.total && catalog.tagGroups.some(tag => tag.name === importJob.tag && groups.includes(tag.id)) &&
            <p role="status" className="text-sm text-muted">Import {importJob.status.toLowerCase()} · {importJob.linked.toLocaleString()} linked · {(importJob.total - importJob.processed).toLocaleString()} pending. The eligible audience can change before confirmation.</p>}
        </>}
        {step === 1 && <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={heading} tabIndex={-1} className="section-heading">Template</h2>
            <div className="ml-auto flex flex-wrap gap-2">
              {template && <button type="button" className={compactButton} onClick={() => setEditor({ copyId: templateId })}>Duplicate and edit</button>}
              {template && ["draft", "rejected", "disabled"].includes(template.status) &&
                <button type="button" className={compactButton} onClick={() => setEditor({ id: templateId })}>Edit template</button>}
              <button type="button" className={wizardPrimaryAction} onClick={() => setEditor({})}>
                <Plus size={16} aria-hidden="true" />Create new template
              </button>
            </div>
          </div>
          {savedTemplate && <p role="status" className="text-sm text-muted wrap-anywhere">
            {savedTemplate.name} · {templateStatusLabel(latestSavedStatus)}
            {latestSavedStatus === "pending"
              ? ". Submitted for demo approval. Sending requires approval." : ". Saved to Templates."}
            {" "}<Link to={`/templates?preview=${encodeURIComponent(savedTemplate.id)}`} className="text-primary underline">View template</Link>
          </p>}
          <div className={template ? "grid items-start gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}>
            <div className="grid min-w-0 grid-cols-1 gap-3">
              <div className={"grid min-w-0 items-start gap-3 " + (template ? "max-w-md" : "max-w-3xl sm:grid-cols-2")}>
                <CampaignTemplatePicker templates={templates} selected={template} selectedId={templateId}
                  onSelect={id => { setSenderNotice(""); setTemplateId(id); }} />
                <label className="min-w-0 text-sm font-semibold">WhatsApp sender <span aria-hidden="true">*</span>
                  <select className={field + " h-9 py-1 font-normal disabled:opacity-50"} value={senderId}
                    onChange={event => { setSenderId(event.target.value); setSenderNotice(""); }} disabled={!numbers.length} required>
                    <option value="">{numbers.length ? "Choose a sending number" : "No connected sending numbers"}</option>
                    {numbers.map(({ id, number }) => <option key={id} value={id}>{number}</option>)}
                  </select>
                </label>
              </div>
              {!templates.length && <Link to="/templates" className="text-sm text-primary underline">View templates</Link>}
              {senderNotice && numbers.length > 0 && <p role="status" className="text-sm text-muted">{senderNotice}</p>}
              {!numbers.length && <>
                <p role="status" className="text-sm text-muted">
                  {template ? account ? "This template’s WhatsApp account has no available connected senders."
                    : "This template’s WhatsApp account is unavailable in this organization."
                    : "This organization has no available connected senders."}
                </p>
                <Link to="/settings" className="text-sm text-primary underline">Manage sending numbers</Link>
              </>}
              {template && <TemplateDetails template={template} />}
              {template && template.status !== "approved" && <p role="status" className="text-sm text-muted">
                {template.status === "pending" ? "You can prepare the schedule while approval is pending. " : ""}Sending requires approval.
                {template.rejectionReason && ` ${template.rejectionReason}`}
              </p>}
            </div>
            {template && <div className="grid min-w-0 grid-cols-1 gap-2">
              <h3 className="mx-auto w-full max-w-lg text-sm font-semibold">WhatsApp preview</h3>
              {preview}
            </div>}
          </div>
        </>}
        {step === 2 && <>
          {template?.status !== "approved" && <p className="text-sm text-muted">This schedule is a draft preference until the template is approved and you confirm sending.</p>}
          <fieldset className="inset-panel grid gap-2">
            <legend className="mb-2 text-sm font-medium">When to send</legend>
            {[["now", "Queue now"], ["later", "Schedule for later"]].map(([value, label]) => (
              <label key={value} className="flex items-center gap-2 text-sm"><input type="radio" name="timing" checked={timing === value} onChange={() => setTiming(value)} className="accent-teal-500" />{label}</label>
            ))}
          </fieldset>
          {timing === "later" && <label className="text-sm">Local date and time ({Intl.DateTimeFormat().resolvedOptions().timeZone})<input type="datetime-local" className={field + " block max-w-[250px]"} value={date} onChange={(event) => setDate(event.target.value)} required /></label>}
          <label className="text-sm">Messages per second
            <input type="number" min={1} step={1} className={field + " block max-w-[180px]"} value={speed} onChange={(event) => setSpeed(event.target.value)} placeholder="20 (default)" />
            <span className="mt-1 block text-xs text-muted">Enter 5 to plan up to five different recipients per second.</span>
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={retry} onChange={(event) => setRetry(event.target.checked)} className="accent-teal-500" />Plan a next-day retry for capped recipients</label>
        </>}
        {step === 3 ? <ConfirmCampaign segments={segments} headingRef={heading} name={name} audience={audience} groups={groups}
          contactCount={contacts.length} metadata={catalog} template={template} sender={sender} preview={preview}
          timing={timing} date={date} rate={rate} retry={retry} busy={checking || restoring} onEdit={requestStep}>
          {error && <p role="alert" className="shrink-0 text-sm text-red-300">{error}</p>}
          {(checking || launchBlock) && <p role="status" className="shrink-0 text-sm text-muted">{checking ? "Checking recipients…" : launchBlock}</p>}
        </ConfirmCampaign> : error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      </section>
      <div className={"section-toolbar shrink-0 border-t border-slate-700 pt-2 " + (step === 1 ? "sticky bottom-0 z-10 bg-page pb-2" : "")}>
        {step ? <button type="button" className={button} disabled={checking || restoring} onClick={() => requestStep(step - 1)}>Back</button> : <Link to="/campaigns" className={button}>Cancel</Link>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={checking || restoring} onClick={() => {
            if (!canPersistCampaignDraft(name, initial)) { setError("Enter a campaign name before saving a draft."); return; }
            if (writeDraft()) navigate("/campaigns", { state: { savedDraft: name.trim() || "Untitled campaign" } });
          }}>Save draft</button>
          <button type="submit" value="next" className={primary + (step === 1 || step === 3 ? " disabled:opacity-50" : "")} disabled={checking || restoring || awaitingImport || !audience || (step === 1 && !compatible) || (step === 3 && Boolean(launchBlock))}>{step < 3 ? "Next" : timing === "later" ? "Schedule demo" : "Queue demo"}</button>
        </div>
      </div>
    </form>
    {importing && <ContactImport tags={catalog.tags} initialTags={[]} onCancel={() => setImporting(false)}
      onOpenTags={openAudience} campaignContext={campaignContext} onStarted={writeDraft} />}
    {editor && <CampaignTemplateEditor editor={editor} settings={settings} senderId={senderId} onExit={() => setEditor(null)}
      onSaved={record => {
        const latest = loadTemplates();
        const saved = latest.find(({ id }) => String(id) === String(record.id));
        setTemplates(latest);
        if (saved) {
          setSavedTemplate({ id: String(saved.id), name: saved.name, status: saved.status });
          if (saved.status === "approved" && compatibleSender(saved, sender, accounts)) setTemplateId(String(saved.id));
        }
        setEditor(null);
      }} />}
    </>
  );
};

function TemplateDetails({ template }) {
  const buttons = restoreButtons(template.buttons);
  const types = [...new Set(buttons.map(button => buttonTypes.find(({ value }) => value === button.type)?.label ?? button.type))];
  const metadata = [
    ["Approval status", templateStatusLabel(template.status)],
    ["Category", template.category],
    ["Language", languageOptions.find(({ value }) => value === template.language)?.label ?? template.language],
    ["Header", headerOptions.find(({ value }) => value === (template.headerContent?.format ?? template.headerFormat ?? "none"))?.label],
    ["Buttons", buttons.length ? `${buttons.length} · ${types.join(", ")}` : "None"],
  ];
  return <div className="grid gap-1">
    <h3 className="text-sm font-semibold">Selected template details</h3>
    <dl className="divide-y divide-slate-700/60 text-sm">
      {metadata.map(([label, value]) => <div key={label} className="grid grid-cols-2 gap-2 py-1">
        <dt className="text-muted">{label}</dt><dd className="wrap-anywhere">{value || "—"}</dd>
      </div>)}
    </dl>
  </div>;
}

export default function NewCampaignRoute() {
  const { settings } = useOutletContext();
  const [params] = useSearchParams();
  return <NewCampaignPage key={`${settings.organizationId}:${params.get("new") ?? ""}:${params.get("segment") ?? ""}`} />;
}

