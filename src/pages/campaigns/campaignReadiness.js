import { variablesIn } from "../templates/builderModel.js";
import { headerOptions, restoreHeader, validateHeader } from "../templates/headerModel.js";
import { whatsAppAccountForTemplate } from "../../services/demoSettings.js";

export function campaignSendingNumbers(template, accounts) {
  const account = whatsAppAccountForTemplate(template, accounts);
  const candidates = template ? (account ? [account] : []) : accounts;
  return candidates.filter(({ status }) => status === "Active")
    .flatMap(({ numbers }) => numbers.filter(({ connection }) => connection === "Connected"));
}

export function compatibleSender(template, sender, accounts) {
  if (!template || !sender) return false;
  return campaignSendingNumbers(template, accounts).some(({ id }) => String(id) === String(sender.id));
}

export function campaignStepBlocks({ name, count, template, compatible, timing, date, rate }, now = Date.now()) {
  return [
    !name.trim() ? "Enter a campaign name." : !count ? "Choose at least one eligible recipient." : "",
    !template || !compatible ? "Choose a template and a compatible connected sender." : "",
    scheduleBlock(timing, date, rate, now),
  ];
}

function scheduleBlock(timing, date, rate, now) {
  if (timing !== "now" && timing !== "later") return "Choose when to send.";
  if (timing === "later" && !(Date.parse(date) > now)) return "Review the schedule and choose a future time.";
  if (!Number.isSafeInteger(rate) || rate < 1) return "Enter a positive whole number for the send rate.";
  return "";
}

function templateConfigurationBlock(template) {
  const header = restoreHeader(template.headerContent || !template.headerFormat ? template : {
    ...template, headerContent: { format: template.headerFormat, text: template.headerText ?? template.header ?? "" },
  });
  if (!headerOptions.some(({ value }) => value === header.format) ||
    (header.format === "text" && typeof header.text !== "string") || validateHeader(header)) {
    return "Review the selected template’s header before sending.";
  }
  const samples = { ...template.examples, ...template.bodySamples };
  if (variablesIn(template.body ?? "").some(id => id !== "first_name" && !String(samples[id] ?? "").trim()) ||
    (header.format === "text" && variablesIn(header.text).some(id => !String(template.headerSamples?.[id] ?? "").trim()))) {
    return "Provide values for the selected template’s variables before sending.";
  }
  return "";
}

export function campaignLaunchBlock({ name, count, template, compatible, timing, date, rate }, now = Date.now()) {
  if (!name.trim()) return "Enter a campaign name.";
  if (!count) return "Choose eligible recipients.";
  if (!template) return "Choose an available template.";
  if (template.status !== "approved") return "Sending requires an approved template.";
  if (!compatible) return "Choose a connected sender on the template’s WhatsApp account.";
  return scheduleBlock(timing, date, rate, now) || templateConfigurationBlock(template);
}


export function canPersistCampaignDraft(name, existing) {
  return Boolean(name.trim() || (existing && !existing.name?.trim()));
}
