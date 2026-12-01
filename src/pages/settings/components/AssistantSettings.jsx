import { useState } from "react";
import { button, field, panel, primary } from "../settingsStyles.js";

const blank = { name: "", model: "", instructions: "", active: false };

const AssistantSettings = ({ assistants, onChange }) => {
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const openEditor = (assistant) => {
    setError("");
    setEditing(assistant);
  };

  const save = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get("name").trim();
    const model = form.get("model").trim();
    if (!name || !model) {
      setError("Enter an assistant name and model.");
      return;
    }
    const changes = { name, model, instructions: form.get("instructions").trim() };
    onChange(editing.id
      ? assistants.map((item) => item.id === editing.id ? { ...item, ...changes } : item)
      : [...assistants, { ...blank, ...changes, id: crypto.randomUUID() }]);
    setEditing(null);
  };

  return (
    <section className={panel}>
      <div className="section-toolbar">
        <h2 className="section-heading">AI assistants</h2>
        <button type="button" onClick={() => openEditor(blank)} className={primary}>New assistant</button>
      </div>
      <p className="text-sm text-muted">Demo profiles. Live model connections and automated replies require integration.</p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Assistant profiles">
        <table className="data-table min-w-128">
          <thead><tr>{["Assistant", "Model", "Active", "Actions"].map((label) => <th key={label} scope="col" className="font-semibold">{label}</th>)}</tr></thead>
          <tbody>
            {assistants.map((assistant) => (
              <tr key={assistant.id}>
                <th scope="row" className="font-medium">{assistant.name}</th>
                <td >{assistant.model}</td>
                <td >
                  <label className="flex items-center gap-2 whitespace-nowrap">
                    <input type="checkbox" aria-label={`Active status for ${assistant.name}`} checked={assistant.active} onChange={(event) => onChange(assistants.map((item) => item.id === assistant.id ? { ...item, active: event.target.checked } : item))} className="size-3.5 accent-teal-700 dark:accent-teal-300" />
                    {assistant.active ? "On" : "Off"}
                  </label>
                </td>
                <td >
                  <div className="flex gap-3">
                    <button type="button" onClick={() => openEditor(assistant)} className="text-primary hover:underline">Edit</button>
                    <button type="button" className="text-red-300 hover:underline" onClick={() => {
                      if (window.confirm(`Delete "${assistant.name}" from the demo?`)) {
                        onChange(assistants.filter(({ id }) => id !== assistant.id));
                        if (editing?.id === assistant.id) setEditing(null);
                      }
                    }}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {!assistants.length && <tr><td colSpan={4} className="empty-message">No assistant profiles.</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && (
        <form key={editing.id ?? "new"} onSubmit={save} className="workspace-layout inset-panel">
          <h3 className="font-medium">{editing.id ? "Edit assistant" : "New assistant"}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Assistant name<input name="name" defaultValue={editing.name} required maxLength={80} className={field} /></label>
            <label className="grid gap-1 text-sm">Model name<input name="model" defaultValue={editing.model} required maxLength={80} className={field} /></label>
          </div>
          <label className="grid gap-1 text-sm">Instructions<textarea name="instructions" defaultValue={editing.instructions} rows={3} maxLength={2000} className={field} /></label>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="flex gap-2"><button type="submit" className={primary}>Save profile</button><button type="button" onClick={() => setEditing(null)} className={button}>Cancel</button></div>
        </form>
      )}
    </section>
  );
};

export default AssistantSettings;
