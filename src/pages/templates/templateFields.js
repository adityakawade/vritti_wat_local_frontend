export const languages = { en: "English", hi: "Hindi", gu: "Gujarati", mr: "Marathi", kn: "Kannada" };
export const headerFormats = { none: "None", text: "Text", image: "Image", video: "Video", document: "Document" };

export const draftCopyName = (name) =>
  `${name.toLowerCase().replace(/[^a-z0-9_]+/g, "_").slice(0, 74)}_draft`;
