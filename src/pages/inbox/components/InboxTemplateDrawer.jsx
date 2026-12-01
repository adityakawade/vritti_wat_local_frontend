import { useRef, useState } from "react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { compactPrimary, input } from "../../../components/ui/controlStyles.js";
import CampaignTemplatePicker from "../../campaigns/components/CampaignTemplatePicker.jsx";
import { SavedWhatsAppPreview } from "../../templates/components/WhatsAppPreview.jsx";
import { inboxTemplateOptions, sendInboxTemplate } from "../../../services/inboxActions.js";
import { requiredTemplateValues } from "../../../services/inboxTemplates.js";

export default function InboxTemplateDrawer({ settings, conversation, onClose, onSent }) {
  const [templateId, setTemplateId] = useState("");
  const [values, setValues] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const options = inboxTemplateOptions(settings, conversation);
  const template = options.find(({ id }) => String(id) === templateId);
  const required = template ? requiredTemplateValues(template) : [];
  const missingMedia = template?.headerContent && ["image", "video", "document"].includes(template.headerContent.format) &&
    !template.headerContent.media;
  const optedIn = conversation.contact?.consent === "opted_in";
  async function send() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const sent = await sendInboxTemplate(settings, conversation, templateId, values);
      onSent?.(sent.id);
      onClose();
    }
    catch (cause) { setError(cause.message); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Modal title="Send template" drawer fillDrawer mobile onClose={() => { if (!pending.current) onClose(); }}
    footer={<div className="flex justify-end">
      <button type="button" className={compactPrimary} disabled={busy || !template || missingMedia || !optedIn ||
        required.some(name => !values[name]?.trim())} onClick={() => void send()}>{busy ? "Sending..." : "Send demo template"}</button>
    </div>}>
    <div className="grid gap-3">
      <CampaignTemplatePicker templates={options} selected={template} selectedId={templateId} onSelect={id => {
        setTemplateId(id);
        const source = options.find(item => String(item.id) === id);
        setValues({ ...source?.examples, ...source?.bodySamples, ...source?.headerSamples,
          first_name: conversation.name?.trim().split(/\s+/, 1)[0] });
      }} />
      {!optedIn && <p className="text-xs text-muted">The contact must be opted in to receive this template.</p>}
      {template && <>
        <p className="text-xs text-muted">Approved · {template.languageCode ?? template.language ?? "Language unavailable"}</p>
        {required.map(name => <label key={name} className="grid gap-1 text-xs">
          {name}<input className={input} value={values[name] ?? ""} maxLength={1024} disabled={busy}
            onChange={event => setValues({ ...values, [name]: event.target.value })} />
        </label>)}
        {missingMedia && <p role="alert">The template needs its original header attachment.</p>}
        <SavedWhatsAppPreview template={{ ...template, headerSamples: values, bodySamples: values }} />
      </>}
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </div>
  </Modal>;
}
