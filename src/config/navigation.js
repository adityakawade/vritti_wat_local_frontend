import { Archive, Contact, House, Inbox, LayoutTemplate, Megaphone, Settings } from "lucide-react";

export const navigation = [
  { label: "Dashboard", to: "/dashboard", icon: House },
  { label: "Inbox", to: "/inbox", icon: Inbox },
  { label: "Campaigns", to: "/campaigns", icon: Megaphone },
  { label: "Templates", to: "/templates", icon: LayoutTemplate },
  { label: "Contacts", to: "/contacts", icon: Contact },
  { label: "Archive", to: "/archive", icon: Archive },
  { label: "Settings", to: "/settings", icon: Settings },
];
