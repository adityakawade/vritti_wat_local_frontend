import Popover from "../../../components/ui/Popover.jsx";
import { button } from "../../../components/ui/controlStyles.js";

export default function ContactPopover({
  className = button + " flex h-8 items-center gap-1.5 px-2 py-1 text-xs",
  ...props
}) {
  return <Popover {...props} className={className} />;
}
