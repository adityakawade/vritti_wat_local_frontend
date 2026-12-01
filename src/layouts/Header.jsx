import { ChevronDown, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Sun, UserRound } from "lucide-react";
import { useCallback, useEffect, useId, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import CommandPalette from "./CommandPalette.jsx";
import { actionForShortcut, workspaceActions } from "./workspaceActions.js";

export default function Header({ collapsed, onToggleSidebar, onOpenMenu, theme, onToggleTheme, organization, profileName }) {
  const palette = useRef(null);
  const paletteId = useId();
  const quick = useId();
  const profile = useId();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const themeLabel = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  const execute = useCallback(action => navigate(destination(action, pathname)), [navigate, pathname]);

  useEffect(() => {
    function shortcut(event) {
      const action = actionForShortcut(event);
      if (!action) return;
      event.preventDefault();
      execute(action);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [execute]);

  return <header className="sticky top-0 z-30 border-b border-slate-800 bg-panel" data-global-header>
    <div className="mx-auto flex h-14 max-w-7xl min-w-0 items-center justify-between gap-1 px-2 sm:gap-3 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
        <button type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed} aria-controls="workspace-sidebar" onClick={onToggleSidebar}
          className="shell-control hidden lg:inline-flex">
          {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
        </button>
        <button type="button" aria-label="Open navigation" aria-haspopup="dialog" aria-controls="workspace-drawer"
          onClick={onOpenMenu} className="shell-control inline-flex lg:hidden">
          <Menu size={19} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Find a command" aria-haspopup="dialog" aria-controls={paletteId}
          onClick={() => {
            palette.current.showModal();
            palette.current.querySelector("input").focus();
          }}
          className="shell-control inline-flex min-w-0 justify-center border border-slate-700 bg-field text-muted sm:w-48 sm:justify-start">
          <Search size={16} className="shrink-0" aria-hidden="true" />
          <span className="hidden truncate sm:inline">Find a command</span>
        </button>
        <CommandPalette id={paletteId} dialog={palette} onAction={execute} />
      </div>
      <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
        <button type="button" popoverTarget={quick} aria-label="Quick actions" className="shell-control inline-flex text-primary">
          <Plus size={17} aria-hidden="true" /><span className="hidden lg:inline">Quick actions</span>
        </button>
        <div id={quick} popover="auto" aria-label="Quick actions" className="shell-menu">
          {workspaceActions.map(action => <button key={action.key} type="button" aria-keyshortcuts={`Shift+${action.key}`}
            className="shell-menu-item" onClick={event => {
              event.currentTarget.closest("[popover]").hidePopover();
              execute(action);
            }}>
            <action.icon size={16} aria-hidden="true" />{action.label}
          </button>)}
          <Link to="/inbox?status=closing-soon" className="shell-menu-item"
            onClick={event => event.currentTarget.closest("[popover]").hidePopover()}>Closing-soon conversations</Link>
        </div>
        <div className="relative w-24 sm:w-40 xl:w-48">
          <select aria-label="Organization" title={organization}
            className="h-9 w-full appearance-none truncate rounded-md border border-slate-600 bg-field py-1 pr-5 pl-2 text-xs sm:text-sm">
            <option>{organization}</option>
          </select>
          <ChevronDown size={13} className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-muted" aria-hidden="true" />
        </div>
        <button type="button" onClick={onToggleTheme} aria-label={themeLabel} title={themeLabel} className="shell-control inline-flex text-amber-300">
          {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
        <button type="button" aria-label="User profile" popoverTarget={profile} className="shell-control inline-flex">
          <UserRound size={18} aria-hidden="true" />
        </button>
        <div id={profile} popover="auto" aria-label="User profile" className="shell-menu">
          <p className="truncate px-2 py-1 text-sm font-medium">{profileName ?? "Demo user"}</p>
          <Link to="/login" replace className="shell-menu-item"
            onClick={event => event.currentTarget.closest("[popover]").hidePopover()}>Log out</Link>
        </div>
      </div>
    </div>
  </header>;
}

function destination(action, pathname) {
  return pathname === action.to && action.to.endsWith("/new")
    ? `${action.to}?new=${crypto.randomUUID()}`
    : action.to;
}
