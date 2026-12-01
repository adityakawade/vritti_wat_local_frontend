import { validateHeader, restoreHeader } from "../pages/templates/headerModel.js";
import { readMedia } from "../pages/templates/headerMediaStore.js";

const variables = /{{\s*([a-z][a-z_0-9]*|[1-9][0-9]*)\s*}}/gi;

export function messageTemplateSnapshot(template) {
  return structuredClone({
    id: template.id, name: template.name, updatedAt: template.updatedAt, languageCode: template.languageCode,
    body: template.body ?? "", footer: template.footer ?? "", headerContent: template.headerContent ??
      (template.header ? { format: "text", text: template.header } : { format: "none" }),
    buttons: template.buttons ?? [], headerSamples: template.headerSamples ?? {},
    bodySamples: { ...template.examples, ...template.bodySamples }, complete: true,
  });
}

export function requiredTemplateValues(template) {
  return [...new Set([template.body, template.headerContent?.text].flatMap(text =>
    Array.from((text ?? "").matchAll(variables), match => match[1])))];
}

export function resolveSentTemplate(snapshot, customer, values = {}) {
  const used = {};
  function resolve(text, samples) {
    return (text ?? "").replace(variables, (token, name) => {
      const value = values[name] ?? (name === "first_name" ? customer.name?.trim().split(/\s+/, 1)[0] : samples?.[name]);
      if (!String(value ?? "").trim()) return token;
      used[name] = value;
      return value;
    });
  }
  const header = resolve(snapshot.headerContent?.text, snapshot.headerSamples);
  const body = resolve(snapshot.body, snapshot.bodySamples);
  const media = snapshot.headerContent?.media;
  return { templateId: snapshot.id, name: snapshot.name, version: snapshot.updatedAt, language: snapshot.languageCode,
    header, body, footer: snapshot.footer, buttons: snapshot.buttons ?? [], values: used,
    media: media && { ...media, type: snapshot.headerContent.format } };
}

export async function verifyTemplateMedia(template, organizationId) {
  const issue = validateHeader(restoreHeader(template));
  if (issue) throw Error(issue);
  const media = template.headerContent?.media;
  if (media && ((media.organizationId && media.organizationId !== organizationId) || !(await readMedia(media.id, media.organizationId))?.size)) throw Error("The template attachment is unavailable.");
}
