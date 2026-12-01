import { useEffect, useState } from "react";
import { Modal } from "../../../components/ui/Modal.jsx";
import SearchInput from "../../../components/ui/SearchInput.jsx";
import PageNavigation from "../../../components/ui/PageNavigation.jsx";
import useDebouncedSearch from "../../../components/ui/useDebouncedSearch.js";
import { compactField, compactPrimary } from "../../../components/ui/controlStyles.js";
import { availableSendingNumbers } from "../../../services/demoSettings.js";
import { searchContactPage, contactSearchIntent } from "../../contacts/contactRepository.js";
import { defaultFilters } from "../../contacts/contactQuery.js";
import InboxTemplateDrawer from "./InboxTemplateDrawer.jsx";

export default function InboxNewConversation({ settings, onClose, onSent }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [contact, setContact] = useState(null);
  const senders = availableSendingNumbers(settings);
  const [senderId, setSenderId] = useState(() => String(senders[0]?.id ?? ""));
  const [compose, setCompose] = useState(false);
  const query = useDebouncedSearch(search);
  const intent = contactSearchIntent(query, defaultFilters);

  useEffect(() => {
    if (!intent.active) return;
    const controller = new AbortController();
    searchContactPage({ query: intent.query, filters: defaultFilters, sort: "name", page, size: 8 },
      { signal: controller.signal }).then(
      value => { if (!controller.signal.aborted) setResult({ query: intent.query, page, value }); },
      () => { if (!controller.signal.aborted) setResult({ query: intent.query, page, error: true }); },
    );
    return () => controller.abort();
  }, [intent.active, intent.query, page]);

  if (compose) {
    const sender = senders.find(item => String(item.id) === senderId);
    return <InboxTemplateDrawer settings={settings} conversation={{ contact, name: contact.name, phone: contact.phone,
      senderId, senderNumber: sender?.number, proposed: true }} onClose={onClose} onSent={onSent} />;
  }

  const current = intent.active && result?.query === intent.query && result.page === page ? result : null;
  return <Modal title="New conversation" drawer fillDrawer mobile onClose={onClose}
    footer={<div className="flex justify-end">
      <button type="button" className={compactPrimary} disabled={!contact || !senderId}
        onClick={() => setCompose(true)}>Choose template</button>
    </div>}>
    <div className="grid gap-3 text-sm">
      <label className="grid gap-1">WhatsApp sender
        <select className={compactField} value={senderId} onChange={event => setSenderId(event.target.value)}>
          <option value="">Choose a sender</option>
          {senders.map(sender => <option key={sender.id} value={sender.id}>{sender.number}</option>)}
        </select>
      </label>
      <SearchInput label="Search contacts for Inbox" placeholder="Search by name or phone" value={search}
        onChange={value => { setSearch(value); setPage(1); }} />
      <p role="status" className="text-xs text-muted">{contact ? "Selected " + (contact.name || contact.phone)
        : current?.error ? "Unable to search contacts." : !intent.active ? "Enter at least two characters."
        : !current ? "Searching contacts..." : !current.value.records.length ? "No contacts match." : "Choose a contact."}</p>
      <ul className="divide-y divide-slate-700">
        {current?.value?.records.map(item => <li key={item.id}>
          <button type="button" aria-pressed={contact?.id === item.id}
            className="flex w-full flex-wrap items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-field aria-pressed:bg-field"
            onClick={() => setContact(item)}>{item.name || item.phone}<span className="text-xs text-muted">{item.phone}</span></button>
        </li>)}
      </ul>
      {current?.value?.pages > 1 && <PageNavigation page={current.value.page} pages={current.value.pages} onPage={setPage} />}
    </div>
  </Modal>;
}
