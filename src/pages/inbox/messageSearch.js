import { parseWhatsApp } from "../templates/whatsappFormatting.js";

function plainNodes(nodes) {
  return nodes.map(node => node.children ? plainNodes(node.children) : node.text).join("");
}

function plainMessage(text) {
  return (text ? parseWhatsApp(text).map(line => plainNodes(line.content)).join(" ") : "").toLowerCase();
}

export function findMessageMatches(messages, query) {
  const result = [];
  if (!query) return result;
  for (const [index, message] of messages.entries()) {
    if (!["agent", "customer"].includes(message.from)) continue;
    const fields = [message.template?.header, message.template?.body ?? message.text, message.template?.footer];
    if (fields.some(value => plainMessage(value).includes(query))) result.push({ id: message.id, index });
  }
  return result;
}
