import { X } from "lucide-react";
import { useState } from "react";
import { compactButton, input, quietButton } from "../../../components/ui/controlStyles.js";
import { Link } from "react-router-dom";
import { fetchContactMetadata } from "../../contacts/contactRepository.js";
import { consentLabels, normalizePhone } from "../../contacts/contactData.js";
import TagSelector from "../../contacts/components/TagSelector.jsx";
import { updateInboxContact } from "../../../services/inboxActions.js";
import ContactAvatar from "./ContactAvatar.jsx";

const ContactDetails = ({ conversation, onBack, onAddNote, settings, actor, onContactChange }) => {
  const [note, setNote] = useState("");
  const [source, setSource] = useState("");
  const [tags, setTags] = useState([]);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const contact = conversation.contact;
  const displayTags = contact?.tags ?? conversation.tags ?? [];

  async function changeContact(changes) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      onContactChange(await updateInboxContact(settings, conversation, changes));
      if ("consent" in changes) setConsentOpen(false);
    } catch (cause) { setProblem(cause.message); }
    finally { setBusy(false); }
  }

  async function openTags() {
    try { setTags((await fetchContactMetadata(settings.organizationId)).tags); }
    catch { setProblem("Unable to load contact tags."); }
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!note.trim() || busy) return;
    setBusy(true);
    try { if (await onAddNote(note.trim())) setNote(""); }
    finally { setBusy(false); }
  };

  return (
    <section className="flex min-h-0 flex-col panel-surface">
      <header className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-slate-700 px-2.5 py-2">
        <button type="button" aria-label="Close contact details" onClick={onBack} className={quietButton}>
          <X size={16} aria-hidden="true" />
        </button>
        <h2 tabIndex={-1} className="text-sm font-semibold">Contact Details</h2>
      </header>
      <div role="region" aria-label="Contact information" tabIndex={0}
        className="audience-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 focus-visible:-outline-offset-2">
        <div className="flex items-center gap-2">
          <ContactAvatar name={conversation.name} />
          <div className="min-w-0">
            <p className="text-sm font-semibold wrap-anywhere">{conversation.name}</p>
            <p className="text-xs tabular-nums text-muted">{contact?.phone ?? conversation.phone}</p>
            {contact && normalizePhone(contact.phone) !== normalizePhone(conversation.phone) &&
              <p className="text-xs text-muted">Thread number {conversation.phone}</p>}
          </div>
        </div>
        <p className={`mt-2 status-badge ${contact?.consent === "opted_in" ? "bg-emerald-950 text-emerald-200" : "bg-field text-muted"}`}>
          {contact ? consentLabels[contact.consent] ?? consentLabels.unknown : "Contact consent unavailable"}
        </p>
        {contact?.optInSource && <p className="mt-1 text-xs text-muted wrap-anywhere">{contact.optInSource}</p>}
        {contact && actor.admin && <div className="mt-2 grid gap-1">
          <button type="button" className={compactButton + " justify-self-start"} onClick={() => setConsentOpen(value => !value)}>Change consent</button>
          {consentOpen && <>
            <input className={input} value={source} onChange={event => setSource(event.target.value)} placeholder="Consent source" aria-label="Consent source" />
            <div className="flex flex-wrap gap-1">
              <button type="button" className={compactButton} disabled={busy || !source.trim()}
                onClick={() => void changeContact({ consent: "opted_in", optInSource: source })}>Opt in</button>
              <button type="button" className={compactButton} disabled={busy}
                onClick={() => void changeContact({ consent: "opted_out" })}>Opt out</button>
            </div>
          </>}
        </div>}
        {contact?.attributes && Object.keys(contact.attributes).length > 0 && <>
          <h3 className="mt-4 border-t border-slate-700 pt-2 text-xs font-semibold">Attributes</h3>
          <dl className="space-y-1 text-xs">
            {Object.entries(contact.attributes).map(([name, value]) => <div key={name} className="wrap-anywhere"><dt className="text-muted">{name}</dt><dd>{String(value)}</dd></div>)}
          </dl>
        </>}
        <h3 className="mt-4 border-t border-slate-700 pt-2 text-xs font-semibold">Tags</h3>
        <ul className="mt-1 flex flex-wrap gap-1">
          {displayTags.map((tag) => <li key={tag} className="min-w-0 wrap-anywhere rounded border border-slate-700 bg-field px-1.5 py-0.5 text-xs text-muted">{tag}</li>)}
        </ul>

        {contact && <div className="mt-2" aria-busy={busy}>
          <TagSelector label="Edit tags" tags={tags} value={displayTags} chips={false} onOpen={() => void openTags()}
            onChange={value => void changeContact({ tags: value })} />
        </div>}

        <h3 className="mt-4 border-t border-slate-700 pt-2 text-xs font-semibold">Notes</h3>
        <ul className="mt-1 space-y-2 text-xs text-muted">
          {conversation.notes.map(item => <li key={item.id} className="wrap-anywhere">
            <p>{item.text}</p>
            {item.author && <p className="text-muted">{item.author} {"\u00b7"} {new Date(item.timestamp).toLocaleString()}</p>}
          </li>)}
        </ul>
        {conversation.notes.length === 0 && <p className="mt-1 text-xs text-muted">No notes yet.</p>}
        <form onSubmit={handleSubmit} className="mt-2 grid gap-1.5">
          <textarea aria-label="Contact note" placeholder="Add a note" rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} className={input + " w-full resize-y"} />
          <button type="submit" disabled={busy || !note.trim()} className={compactButton + " justify-self-start"}>Add note</button>
        </form>
        {problem && <p role="alert" className="mt-2 text-xs text-red-300">{problem}</p>}
        {conversation.campaigns.length > 0 && <>
          <h3 className="mt-4 border-t border-slate-700 pt-2 text-xs font-semibold">Recent Campaigns</h3>
          <ul className="mt-1 grid gap-1 text-xs">
            {[...conversation.campaigns].reverse().map(item => <li key={item.id}>
              <Link to={"/campaigns/" + encodeURIComponent(item.id)} className="text-primary underline wrap-anywhere">{item.name ?? item.id}</Link>
            </li>)}
          </ul>
        </>}
      </div>
    </section>
  );
};

export default ContactDetails;
