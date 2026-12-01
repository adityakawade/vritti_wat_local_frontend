import { useState } from "react";
import { templateCopyName } from "../../../services/demoTemplates.js";
import { eligible } from "../explorerFields.js";
import { button, input, primary } from "../../../components/ui/controlStyles.js";

export default function TemplateBodyEditor({ template, onSave, onCancel, onBodyChange }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const copy = eligible(template);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const body = fields.get("body").trim();
    if (!body) return setError("Enter a message for your template.");
    setBusy(true);
    setError("");
    try {
      await onSave(body, fields.get("name")?.trim());
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="grid gap-3 text-sm">
    {copy && <label className="grid gap-1">New draft name
      <input name="name" autoFocus required maxLength={80} pattern="[a-z0-9_]+" defaultValue={templateCopyName(template)} className={input} />
    </label>}
    <label className="grid gap-1">Message body
      <textarea name="body" autoFocus={!copy} defaultValue={template.body} onChange={event => onBodyChange?.(event.target.value)} required rows={5} maxLength={1024} className={input} />
    </label>
    {error && <p role="alert" className="text-red-600 dark:text-red-300">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="submit" disabled={busy} className={primary}>{copy ? "Save as draft" : "Save body"}</button>
      <button type="button" disabled={busy} onClick={onCancel} className={button}>Cancel</button>
    </div>
  </form>;
}
