import { useState } from "react";
import { button, field, panel } from "../settingsStyles.js";
import { changeCannedReply } from "../../../services/cannedReplies.js";

const CannedReplies = ({ replies, onChange, canManage }) => {
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState("");
  const current = replies.find(reply => reply.id === editing);

  function save(event) {
    event.preventDefault();
    if (!canManage) return;
    const form = new FormData(event.currentTarget);
    try {
      onChange(changeCannedReply(replies, { shortcut: form.get("shortcut"), body: form.get("body") }, current?.id));
      setEditing("");
      setNotice("Canned reply saved.");
      event.currentTarget.reset();
    } catch (error) { setNotice(error.message); }
  }

  return <section className={panel}>
    <h2 className="section-heading">Canned replies</h2>
    <p className="text-sm text-muted">Type / in the Inbox composer to find and insert a saved reply.</p>
    {replies.length ? <ul className="divide-y divide-slate-700">
      {replies.map(({ id, shortcut, body }) => <li key={id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
        <div className="min-w-0">
          <p className="font-medium text-primary">/{shortcut}</p>
          <p className="mt-1 whitespace-pre-wrap text-muted wrap-anywhere">{body}</p>
        </div>
        {canManage && <div className="flex gap-2">
          <button type="button" aria-label={"Edit /" + shortcut} className="text-primary hover:underline" onClick={() => setEditing(id)}>Edit</button>
          <button type="button" aria-label={"Remove /" + shortcut} className="text-red-300 hover:underline" onClick={() => {
            if (window.confirm(`Remove /${shortcut}?`)) {
              onChange(replies.filter(reply => reply.id !== id));
              if (editing === id) setEditing("");
              setNotice("Canned reply removed.");
            }
          }}>Remove</button>
        </div>}
      </li>)}
    </ul> : <p className="text-sm text-muted">No canned replies yet.</p>}
    {canManage && <details className="inset-panel" open={current ? true : undefined}>
      <summary className="cursor-pointer text-sm font-medium">{current ? "Edit /" + current.shortcut : "Add a canned reply"}</summary>
      <form key={current?.id ?? "new"} onSubmit={save} className="mt-3 grid max-w-xl gap-3">
        <label className="grid gap-1 text-sm">Shortcut<input name="shortcut" required pattern="[A-Za-z0-9_]+" maxLength={24}
          defaultValue={current?.shortcut} placeholder="welcome" className={field} /></label>
        <label className="grid gap-1 text-sm">Reply<textarea name="body" rows={3} required maxLength={1000}
          defaultValue={current?.body} className={field} /></label>
        <div className="flex gap-2">
          <button type="submit" className={button}>Save reply</button>
          {current && <button type="button" className={button} onClick={() => setEditing("")}>Cancel</button>}
        </div>
      </form>
    </details>}
    {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
  </section>;
};

export default CannedReplies;
