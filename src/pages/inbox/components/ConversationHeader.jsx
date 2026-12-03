import { moveMenuFocus } from "../../../components/ui/optionKeyboard.js";
import { ChevronLeft, Clock3, EllipsisVertical } from "lucide-react";

import { compactField, menuCommand, quietButton } from "../../../components/ui/controlStyles.js";

import AgentAssignment from "./AgentAssignment.jsx";
import ContactAvatar from "./ContactAvatar.jsx";
import Popover from "../../../components/ui/Popover.jsx";

const ConversationHeader = ({ conversation, minutesLeft, onUpdate, onBack, onDetails, onSearch, actor, workload }) => {
  const windowOpen = minutesLeft > 0;
  const windowStyle = !windowOpen ? "bg-field text-muted" : minutesLeft <= 180
    ? "bg-amber-950 text-amber-200" : "bg-teal-950 text-teal-200";
  const windowLabel = windowOpen
    ? `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m`
    : "Window closed";

  return (
    <header className="grid min-w-0 shrink-0 gap-1.5 border-b border-slate-700 px-2.5 py-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <button type="button" onClick={onBack} className={quietButton + " text-xs text-primary lg:hidden"}>
          <ChevronLeft size={16} aria-hidden="true" /><span className="sr-only sm:not-sr-only">Conversations</span>
        </button>
        <ContactAvatar name={conversation.name} compact />
        <div className="min-w-0 flex-1">
          <h2 tabIndex={-1} title={conversation.name} className="truncate text-sm font-semibold">{conversation.name}</h2>
          <p className="truncate text-xs tabular-nums text-muted" title={conversation.phone}>{conversation.phone}</p>
        </div>
        <span aria-label={windowOpen ? `Reply window: ${windowLabel} remaining` : windowLabel} className={`status-badge shrink-0 ${windowStyle}`}>
          <Clock3 size={12} aria-hidden="true" />{windowLabel}
        </span>
        <div className="shrink-0">
          <Popover icon={false} title="Conversation actions" onKeyDown={moveMenuFocus} className={quietButton}
            label={<EllipsisVertical size={18} aria-hidden="true" />}>
            {close => <>
              <button type="button" className={menuCommand} onClick={() => { close(); onDetails(); }}>Contact Details</button>
              <button type="button" className={menuCommand} onClick={() => { close(); onSearch(); }}>Search messages</button>
            </>}
          </Popover>
        </div>
      </div>
      {conversation.senderNumber && <p className="truncate text-[11px] text-muted" title={conversation.senderNumber}>Business sender {conversation.senderNumber}</p>}

      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <AgentAssignment value={conversation.assignedTo} members={actor.eligible} workload={workload} disabled={!actor.admin}
          onChange={assignedTo => onUpdate({ assignedTo })} />
        <select aria-label="Reply mode" value={conversation.replyMode === "ai" ? "ai" : "manual"} onChange={(event) => onUpdate({ replyMode: event.target.value })} className={compactField}>
          <option value="manual">Manual replies</option>
          <option value="ai">AI Reply</option>
        </select>
        <select aria-label="Change conversation status" value={conversation.status} onChange={(event) => onUpdate({ status: event.target.value })} className={compactField}>
          <option value="open">Open</option>
          <option value="pending">Pending</option>
          <option value="resolved">Resolved</option>
        </select>

      </div>
    </header>
  );
};

export default ConversationHeader;
