import { Megaphone, X } from "lucide-react";
import { memo } from "react";
import { NavLink } from "react-router-dom";
import { navigation } from "../config/navigation.js";

const Sidebar = ({ onClose }) => (
  <div className="sidebar-content flex h-full flex-col gap-6 pt-4">
    <div className="sidebar-brand flex items-center gap-3">
      <Megaphone size={23} className="shrink-0 text-primary" aria-hidden="true" />
      <p className="sidebar-label whitespace-nowrap font-semibold leading-tight">Vritti WAT</p>
      {onClose && (
        <button type="button" onClick={onClose} className="ml-auto rounded-md p-2 hover:bg-slate-800" aria-label="Close navigation">
          <X size={20} aria-hidden="true" />
        </button>
      )}
    </div>

    <nav aria-label="Main navigation" className="grid grid-cols-[minmax(0,1fr)] gap-1">
      {navigation.map(({ label, to, icon: Icon }) => (
        <NavLink key={to} to={to} aria-label={label}
          className={({ isActive }) =>
            `sidebar-link relative flex min-w-0 items-center gap-3 rounded-lg py-2.5 text-sm font-medium ${
              isActive ? "bg-teal-500/15 text-teal-200" : "text-muted hover:bg-slate-800 hover:text-content"
            }`
          }>
          <Icon size={18} className="shrink-0" aria-hidden="true" />
          <span aria-hidden="true" className="sidebar-label min-w-0 overflow-hidden whitespace-nowrap">{label}</span>
          <span aria-hidden="true" className="sidebar-tooltip">{label}</span>
        </NavLink>
      ))}
    </nav>
  </div>
);

export default memo(Sidebar);
