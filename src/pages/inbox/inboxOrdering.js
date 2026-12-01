import { assignedMember, minutesRemaining } from "../../services/inboxModel.js";

export const inboxSorts = [
  ["latest", "Latest activity"], ["oldest", "Oldest activity"], ["unread", "Unread first"],
  ["waiting", "Longest waiting first"], ["expiring", "Service window expiring first"],
];

export function conversationOrder(sort, now) {
  function expiration(row) {
    return minutesRemaining(row.lastInboundAt, now) ? row.lastInboundAt : Infinity;
  }
  return (a, b) => {
    const latest = (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
    let order = latest;
    if (sort === "oldest") order = -latest;
    if (sort === "unread") order = Number(b.unread > 0) - Number(a.unread > 0) || latest;
    if (sort === "waiting") order = (a.waitingSince || Infinity) - (b.waitingSince || Infinity) || latest;
    if (sort === "expiring") order = expiration(a) - expiration(b) || latest;
    return order || a.id.localeCompare(b.id);
  };
}

export function agentWorkloads(conversations, actor) {
  const counts = new Map(actor.eligible.map(member => [member.id, 0]));
  for (const thread of conversations) {
    if (thread.status !== "open" && thread.status !== "pending") continue;
    const id = assignedMember(thread, actor.current);
    if (counts.has(id)) counts.set(id, counts.get(id) + 1);
  }
  return counts;
}
