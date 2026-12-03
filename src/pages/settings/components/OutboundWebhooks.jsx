import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { compactField, compactPrimary } from "../../../components/ui/controlStyles.js";
import { addWebhook, readWebhooks, webhookStorageKey, webhookUrl } from "../../../services/demoWebhooks.js";

function read(organizationId) {
  try { return { urls: readWebhooks(organizationId), error: "" }; }
  catch { return { urls: [], error: "Saved webhooks could not be read." }; }
}

export default function OutboundWebhooks({ organizationId }) {
  const [input, setInput] = useState("");
  const [saved, setSaved] = useState(() => read(organizationId));
  const [feedback, setFeedback] = useState("");
  const [saveError, setSaveError] = useState("");
  const url = webhookUrl(input);
  const duplicate = url && saved.urls.includes(url);
  const inputError = duplicate ? "This webhook is already configured."
    : input.trim() && !url ? "Enter a valid HTTPS webhook URL." : "";

  useEffect(() => {
    function refresh(event) {
      if (!event.key || event.key === webhookStorageKey(organizationId)) setSaved(read(organizationId));
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [organizationId]);

  function submit(event) {
    event.preventDefault();
    if (!url || duplicate || saved.error) return;
    try {
      setSaved({ urls: addWebhook(organizationId, input), error: "" });
      setInput("");
      setSaveError("");
      setFeedback("Webhook configured.");
    } catch (error) {
      setSaveError(error.message === "This webhook is already configured." ? error.message : "The webhook could not be saved.");
    }
  }

  return <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
    <h2 className="section-heading">Outbound Webhooks</h2>
    <form className="listing-toolbar" onSubmit={submit} noValidate>
      <input type="url" aria-label="Webhook URL" placeholder="https://example.com/webhook"
        className={compactField + " w-full shrink-0 sm:w-76"}
        value={input} aria-invalid={Boolean(inputError)} aria-describedby={inputError ? "webhook-url-error" : undefined}
        onChange={event => { setInput(event.target.value); setFeedback(""); setSaveError(""); }} />
      <button type="submit" className={compactPrimary} disabled={!url || duplicate || Boolean(saved.error)}>
        <Plus size={16} aria-hidden="true" />Add webhook
      </button>
    </form>
    <div className="listing-meta"><p className="text-muted">Demo configuration only. No delivery requests are sent.</p></div>
    {inputError && <p id="webhook-url-error" role="alert" className="shrink-0 text-xs text-red-700 dark:text-red-300">{inputError}</p>}
    {saveError && <p role="alert" className="shrink-0 text-xs text-red-700 dark:text-red-300">{saveError}</p>}
    {feedback && <p role="status" className="shrink-0 text-xs">{feedback}</p>}
    <div className="listing-panel">
      <div className="listing-results" role="region" aria-label="Configured webhooks" tabIndex={0}>
        <table className="data-table table-fixed">
          <thead className="sticky top-0 z-10"><tr><th scope="col">Webhook URL</th></tr></thead>
          <tbody>
            {saved.urls.map(value => <tr key={value}><td className="truncate" title={value}>{value}</td></tr>)}
            {!saved.urls.length && <tr><td><div className="empty-message" role={saved.error ? "alert" : "status"}>
              {saved.error ? <>{saved.error} <button type="button" className="text-primary underline" onClick={() => setSaved(read(organizationId))}>Retry</button></>
                : "No webhooks configured."}
            </div></td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  </section>;
}
