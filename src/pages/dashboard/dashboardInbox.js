import { assignedMember, canAccessThread, minutesRemaining } from "../../services/inboxModel.js";

export function dashboardInboxCounts(threads, organizationId, actor, now) {
  const counts = [0, 0, 0, 0];
  for (const thread of threads) {
    if (thread.organizationId !== organizationId || !canAccessThread(thread, actor)) continue;
    const open = thread.status === "open";
    if (!open && thread.status !== "pending") continue;
    const assigned = assignedMember(thread, actor.current);
    if (assigned === actor.current.id) counts[1]++;
    if (!assigned) counts[2]++;
    if (open) {
      counts[0]++;
      const minutes = minutesRemaining(thread.lastInboundAt, now);
      if (minutes > 0 && minutes <= 180) counts[3]++;
    }
  }
  return counts;
}
