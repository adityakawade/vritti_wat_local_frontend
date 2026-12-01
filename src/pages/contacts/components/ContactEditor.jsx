import { useId, useRef, useState } from "react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { button, input, primary } from "../../../components/ui/controlStyles.js";
import { consentLabels } from "../contactData.js";
import TagSelector from "./TagSelector.jsx";

export default function ContactEditor({ contact, tags, onSave, onCancel, onEdit, onOpenTags }) {
  const formId = useId();
  const [values, setValues] = useState(contact);
  const [error, setError] = useState(null);
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const dirty = JSON.stringify(values) !== JSON.stringify(contact);
  const close = () => { if (!pending.current) dirty ? setDiscard(true) : onCancel(); };
  const change = (key, value) => { setValues(current => ({ ...current, [key]: value })); setError(null); };
  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try { setError(await onSave(values) ?? null); } finally { pending.current = false; setBusy(false); }
  }

  return <>
    <Modal title={contact.id ? "Edit contact" : "Add contact"} drawer mobile onClose={close}
      footer={<div className="flex justify-end gap-2">
        <button type="button" className={button} onClick={close}>Cancel</button>
        <button form={formId} type="submit" className={primary} disabled={busy}>Save contact</button>
      </div>}>
      <form id={formId} onSubmit={submit} noValidate className="contacts-drawer workspace-layout text-sm">
        <label className="grid gap-1">Name
          <input name="name" autoComplete="off" maxLength={100} value={values.name} onChange={event => change("name", event.target.value)} className={input} />
        </label>
        <label className="grid gap-1">Phone number
          <input name="phone" type="tel" placeholder="+1 202-555-0120" required maxLength={32} value={values.phone}
            onChange={event => change("phone", event.target.value)} className={input} aria-invalid={Boolean(error)}
            aria-describedby={error ? formId + "-error" : undefined} />
        </label>
        {error && <div className="grid gap-2">
          <p id={formId + "-error"} role="alert" className="text-red-300">{error.message}</p>
          {error.existing && <button type="button" className="w-fit text-primary underline" onClick={() => setDiscard(error.existing)}>Edit existing contact</button>}
        </div>}
        <label className="grid gap-1">Opt-in status
          <select name="consent" value={values.consent} onChange={event => change("consent", event.target.value)} className={input}>
            {Object.entries(consentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <TagSelector tags={tags} value={values.tags} onChange={value => change("tags", value)} label="Assigned tags" allowCreate onOpen={onOpenTags} />
      </form>
    </Modal>
    {discard && <Modal title="Discard unsaved changes?" onClose={() => setDiscard(false)}>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={button} onClick={() => setDiscard(false)}>Keep editing</button>
        <button type="button" className={primary} onClick={() => discard === true ? onCancel() : onEdit(discard)}>Discard changes</button>
      </div>
    </Modal>}
  </>;
}
