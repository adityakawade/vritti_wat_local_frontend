import { useRef, useState } from "react";
import { Modal } from "../../components/ui/Modal.jsx";
import { button, primary } from "../../components/ui/controlStyles.js";
import { changeArchive } from "../../services/archiveRepository.js";

export default function ArchiveConfirmation({ category, targets, settings, restore, onClose, onDone }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const action = restore ? "Restore" : "Archive";
  const count = targets.length;
  const kind = count === 1 ? category.toLowerCase().slice(0, -1) : category.toLowerCase();
  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setError("");
    setProgress(0);
    try {
      onDone(await changeArchive(category, targets, settings, restore, setProgress));
    } catch (failure) {
      setError(failure.message);
    } finally {
      busy.current = false;
      setProgress(null);
    }
  }
  return <Modal title={`${action} ${count.toLocaleString()} ${kind}?`} onClose={() => { if (!busy.current) onClose(); }}
    footer={<div className="flex justify-end gap-2">
      <button type="button" className={button} disabled={progress !== null} onClick={onClose}>Cancel</button>
      <button type="button" className={primary} disabled={progress !== null} onClick={confirm}>{action}</button>
    </div>}>
    <p className="text-sm">{restore ? "These records will return to the active list with their history and original status."
      : category === "Contacts" ? "Archived contacts will be excluded from campaign audiences. Their consent, tags and conversation history are preserved."
        : "This campaign will be hidden from the active list. Its status, recipients and delivery history are preserved."}</p>
    {progress !== null && <p role="status" className="mt-2 text-sm">Processed {progress.toLocaleString()} of {count.toLocaleString()}</p>}
    {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
  </Modal>;
}
