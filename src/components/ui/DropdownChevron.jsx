import { ChevronDown } from "lucide-react";

export default function DropdownChevron({ size = 13, className = "" }) {
  return <ChevronDown aria-hidden="true" size={size} className={"dropdown-chevron shrink-0 " + className} />;
}
