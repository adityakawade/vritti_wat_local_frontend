import { useId, useRef, useState } from "react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { button, input, primary } from "../../../components/ui/controlStyles.js";
import { tagLabel } from "../contactQuery.js";
import { tagNameError } from "../tagModel.js";

export default function TagEditor({ original, tags, onSave, onCancel }) {
  const id = useId();
  const [value, setValue] = useState(original?.name ?? "");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const invalid = tagNameError(value, tags, original?.name);
  const feedback = error || (touched ? invalid : "");
  const close = () => { if (!pending.current) onCancel(); };

  async function submit(event) {
    event.preventDefault();
    if (pending.current || invalid || tagLabel(value) === original?.name) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try { await onSave(tagLabel(value)); }
    catch (cause) { setError(cause.message); }
    finally { pending.current = false; setBusy(false); }
  }

  return <Modal title={original ? "Rename tag" : "Add tag"} drawer mobile onClose={close}
    footer={<div className="flex justify-end gap-2">
      <button type="button" className={button} disabled={busy} onClick={close}>Cancel</button>
      <button form={id} type="submit" className={primary} disabled={busy || Boolean(invalid) || tagLabel(value) === original?.name}>
        {busy ? "Saving…" : original ? "Save" : "Add tag"}
      </button>
    </div>}>
    <form id={id} onSubmit={submit} noValidate aria-busy={busy} className="contacts-drawer workspace-layout text-sm">
      <label className="grid gap-1">Tag name
        <input name="tag" value={value} required maxLength={40} autoComplete="off" disabled={busy}
          aria-invalid={Boolean(feedback)} aria-describedby={feedback ? id + "-error" : undefined}
          onChange={event => { setValue(event.target.value); setTouched(true); setError(""); }} className={input} />
      </label>
      {feedback && <p id={id + "-error"} role="alert" className="text-red-300">{feedback}</p>}
    </form>
  </Modal>;
}

