const localTime = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const fullDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

export function inboxTimestamp(message, now) {
  if (!Number.isFinite(message?.timestamp)) return { time: message?.time };
  const date = new Date(message.timestamp);
  const today = new Date(now);
  const format = date.getFullYear() === today.getFullYear() ? dayMonth : fullDate;
  const earlierDate = date.toDateString() !== today.toDateString() ? format.format(date) : "";
  return { time: message.time ?? localTime.format(date), earlierDate, dateTime: date.toISOString() };
}
