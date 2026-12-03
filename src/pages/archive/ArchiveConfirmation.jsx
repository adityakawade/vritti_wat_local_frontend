import { useRef, useState } from "react";
import { Modal } from "../../components/ui/Modal.jsx";
import { button, primary } from "../../components/ui/controlStyles.js";
import { changeArchive, deleteArchivedRecords } from "../../services/archiveRepository.js";

export default function ArchiveConfirmation({ category, targets, settings, restore, deleting, description, onClose, onDone, onFailure }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const action = deleting ? "Delete" : restore ? "Restore" : "Archive";
  const count = targets.length;
  const kind = count === 1 ? category.toLowerCase().slice(0, -1) : category.toLowerCase();
  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setError("");
    setProgress(0);
    try {
      onDone(deleting ? await deleteArchivedRecords(category, targets, settings, setProgress, onFailure) : await changeArchive(category, targets, settings, restore, setProgress, onFailure));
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
      <button type="button" className={deleting ? "rounded-md bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" : primary} disabled={progress !== null} onClick={confirm}>{action}</button>
    </div>}>
    <p className="text-sm">{description ?? (deleting ? "Selected records will be removed from active and archived lists. History and references are retained. Records required by an active campaign cannot be deleted." : restore ? "These records will return to the active list with their history and original status."
      : category === "Contacts" ? "Archived contacts will be excluded from campaign audiences. Their consent, tags and conversation history are preserved."
        : category === "Templates" ? "These templates will be unavailable for new campaigns. Templates required by active campaigns stay available."
        : "This campaign will be hidden from the active list. Its status, recipients and delivery history are preserved.")}</p>
    {progress !== null && <p role="status" className="mt-2 text-sm">Processed {progress.toLocaleString()} of {count.toLocaleString()}</p>}
    {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
  </Modal>;
}
