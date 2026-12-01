import { useEffect, useRef, useState } from "react";
import { Link, useBlocker, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import { availableSendingNumbers, whatsAppAccountForTemplate, whatsAppAccountsForOrganization } from "../../services/demoSettings.js";
import { canEdit, createTemplateService, templateCopyName } from "../../services/demoTemplates.js";
import TemplateEditor from "./components/TemplateEditor.jsx";
import { restoreButtons } from "./builderModel.js";
import { emptyHeader, prepareHeader, restoreHeader } from "./headerModel.js";
import { Modal } from "../../components/ui/Modal.jsx";
import { button } from "../../components/ui/controlStyles.js";

const emptyDraft = {
  name: "", body: "", footer: "", category: "Utility", languageCode: "en",
  accountId: "", headerContent: emptyHeader("none"), buttons: [], headerSamples: {}, bodySamples: {},
};

function DraftEditor({ initial, original, service, accounts, title, onSaved, onExit }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const templateQuery = state?.templateQuery;
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [discard, setDiscard] = useState(false);
  const saving = useRef(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const leaving = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (dirty || saving.current) && !leaving.current &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  const exit = () => {
    if (blocker.state === "blocked") { blocker.proceed(); return; }
    leaving.current = true;
    if (onExit) onExit();
    else navigate("/templates", { state: { templateQuery } });
  };
  const keepEditing = () => {
    setDiscard(false);
    if (blocker.state === "blocked") blocker.reset();
  };

  useEffect(() => {
    if (!dirty && !busy) return;
    function warn(event) {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  async function save(data, intent) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const headerContent = await prepareHeader(data.headerContent,
        (_format, file, onProgress) => service.uploadHeader(file, onProgress), setProgress, intent === "draft");
      const record = await service.saveTemplate({ ...data, headerContent }, intent, original);
      if (onSaved) { onSaved(record); return; }
      const notice = intent === "approval"
        ? `${record.name} submitted for demo approval · Pending`
        : `Draft saved · ${record.name}`;
      leaving.current = true;
      navigate("/templates", { replace: true, state: { notice, templateQuery } });
    } catch (cause) {
      setError(cause.message);
    } finally {
      saving.current = false;
      setBusy(false);
      setProgress(null);
    }
  }

  const close = () => { if (!saving.current) dirty ? setDiscard(true) : exit(); };
  const content = <TemplateEditor title={title} draft={draft} setDraft={setDraft} accounts={accounts} campaign={Boolean(onExit)}
        busy={busy} dirty={dirty} legacyName={original?.name} progress={progress} error={error}
        onSave={save} onClose={close} />;
  return <>
    {onExit ? <Modal title={title} wide workspace onClose={close}>{content}</Modal> : <div className="template-workspace">{content}</div>}
    {(discard || blocker.state === "blocked") && <Modal title="Discard unsaved changes?" onClose={keepEditing}>
      <p className="text-sm">Changes to this draft will be lost.</p>
      <div className="mt-4 flex justify-end gap-2">
        <button className={button} onClick={keepEditing}>Keep editing</button>
        <button className={button + " text-red-600 dark:text-red-300"} disabled={busy} onClick={exit}>Discard changes</button>
      </div>
    </Modal>}
  </>;
}

function TemplateDraftRoute({ id, copyId, accounts, settings, onSaved, onExit, senderId, organizationId }) {
  const [service] = useState(createTemplateService);
  const [result, setResult] = useState(null);
  const sourceId = id ?? copyId;
  useEffect(() => {
    if (!sourceId) return;
    let active = true;
    service.getTemplateById(sourceId).then(record => {
      if (active) setResult({ record });
    }, () => {
      if (active) setResult({ error: "This template is no longer available." });
    });
    return () => { active = false; };
  }, [sourceId, service]);

  const title = id ? "Edit template" : copyId ? "Copy template" : "New template";
  if (sourceId && !result) return onExit
    ? <Modal title={title} wide onClose={onExit}><p role="status">Loading template…</p></Modal>
    : <p role="status">Loading template…</p>;
  const source = result?.record;
  if (result?.error || (id && !canEdit(source)) || (onExit && source?.organizationId != null && source.organizationId !== organizationId)) {
    if (onExit) return <Modal title={title} onClose={onExit}>
      <p role="alert">{result?.error ?? "This template cannot be edited."}</p>
    </Modal>;
    return <div className="grid gap-3">
      <p role="alert">{result?.error ?? "This template cannot be edited or copied."}</p>
      {onExit ? <button type="button" className={button} onClick={onExit}>Close editor</button>
        : <Link to="/templates" className="w-fit text-primary underline">Back to templates</Link>}
    </div>;
  }
  const initial = source ? {
    ...source,
    headerContent: restoreHeader(source),
    buttons: restoreButtons(source.buttons),
    ...(copyId && { id: undefined, name: templateCopyName(source), status: "Draft" }),
  } : onExit ? { ...emptyDraft, accountId: accounts.some(account => account.id === senderId) ? senderId : "", organizationId } : emptyDraft;
  if (onExit && copyId) initial.organizationId = organizationId;
  const sourceAccount = source && whatsAppAccountForTemplate(source, whatsAppAccountsForOrganization(settings));
  const sourceNumber = sourceAccount?.status === "Active" && sourceAccount.numbers.find(({ connection }) => connection === "Connected");
  const editorAccounts = sourceNumber && !accounts.some(({ id }) => id === source.accountId)
    ? [...accounts, { id: source.accountId, name: sourceAccount.name, phone: sourceNumber.number }] : accounts;
  return <DraftEditor initial={initial} original={id ? source : undefined} service={service} accounts={editorAccounts} onSaved={onSaved} onExit={onExit}
    title={title} />;
}

export function CampaignTemplateEditor({ editor, settings, senderId, onExit, onSaved }) {
  const accounts = availableSendingNumbers(settings).map(({ id, number, label }) => ({
    id: String(id), name: label ?? settings.accounts.find(account => account.numbers.some(item => item.id === id))?.name ?? `WhatsApp account ${id}`, phone: number,
  }));
  return <TemplateDraftRoute {...editor} accounts={accounts} settings={settings} senderId={senderId} organizationId={settings.organizationId} onExit={onExit} onSaved={onSaved} />;
}

export default function TemplateDraftPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { settings } = useOutletContext();
  const copyId = id ? null : params.get("copy");
  const accounts = availableSendingNumbers(settings).map(({ id, number, label }) => ({
    id: String(id), name: label ?? `WhatsApp account ${id}`, phone: number,
  }));
  return <TemplateDraftRoute key={id ? `edit:${id}` : `new:${params.get("new") ?? ""}:copy:${copyId ?? ""}`} id={id} copyId={copyId} accounts={accounts} settings={settings} />;
}
