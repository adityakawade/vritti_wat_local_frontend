import { FileText, Image, Video } from "lucide-react";
import { headerFormats } from "../templateFields.js";

const mediaIcons = { image: Image, video: Video, document: FileText };

const TemplatePreview = ({ body, examples = {}, headerFormat, headerText, mediaName, mediaUrl }) => {
  const message = body.replace(/\{\{(\d+|first_name)\}\}/g, (token, variable) => examples[variable]?.trim() || token);
  const MediaIcon = mediaIcons[headerFormat];

  return (
    <div className="rounded-lg bg-field bg-[radial-gradient(var(--chat-dot)_1px,transparent_1px)] bg-size-[18px_18px] p-4">
      <div className="max-w-sm rounded-xl rounded-bl-sm bg-teal-950 p-3 text-sm text-teal-200 wrap-anywhere">
        {headerFormat === "text" && headerText && <p className="mb-2 font-semibold">{headerText}</p>}
        {headerFormat === "image" && mediaUrl && (
          <img src={mediaUrl} alt={mediaName} className="mb-3 max-h-64 w-full rounded-lg bg-field object-contain" />
        )}
        {headerFormat === "video" && mediaUrl && (
          <video src={mediaUrl} controls preload="metadata" className="mb-3 max-h-64 w-full rounded-lg bg-field" aria-label={mediaName} />
        )}
        {MediaIcon && !mediaUrl && (
          <div className="mb-3 grid min-h-28 place-content-center justify-items-center gap-2 rounded-lg bg-field text-muted">
            <MediaIcon size={24} aria-hidden="true" />
            <span className="max-w-full break-all px-2 text-center">{mediaName || `${headerFormats[headerFormat]} header`}</span>
          </div>
        )}
        <p className="whitespace-pre-wrap">{message.trim() || "Enter a message to see its preview."}</p>
      </div>
    </div>
  );
};

export default TemplatePreview;
