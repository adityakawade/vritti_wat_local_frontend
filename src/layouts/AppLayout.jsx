import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { matchPath, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ThemeContext } from "../ThemeContext.js";
import { navigation } from "../config/navigation.js";
import { loadSettings, saveSettings } from "../services/demoSettings.js";
import Header from "./Header.jsx";
import Sidebar from "./Sidebar.jsx";
import ImportStatus from "../pages/contacts/components/ImportStatus.jsx";
import { refreshDemoApprovals } from "../services/demoTemplates.js";
import { executeDueSegmentCampaigns } from "../services/segmentCampaignExecution.js";
import { inboxActor } from "../services/inboxModel.js";
import { executeInboxMockSends } from "../services/inboxCampaignSync.js";
import { readAccessibility, writeAccessibility } from "../services/accessibilityPreferences.js";
import "./workspaceShell.css";

const listingPaths = ["/contacts", "/templates", "/campaigns", "/inbox", "/archive"];
const sidebarKey = "sidebar-collapsed";

function getPageTitle(pathname) {
  if (matchPath("/campaigns/new", pathname)) return "New Campaign";
  if (matchPath("/campaigns/:id", pathname)) return "Campaign Details";
  // The template builder renders its own title.
  if (matchPath("/templates/new", pathname) || matchPath("/templates/:id/edit", pathname)) return null;
  return navigation.find(({ to }) => matchPath(to, pathname))?.label ?? "Page not found";
}

export default function AppLayout() {
  const drawer = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { pathname } = location;
  const title = listingPaths.some(path => matchPath(path, pathname)) ? null : getPageTitle(pathname);
  const theme = useContext(ThemeContext);
  const [settings, setSettings] = useState(loadSettings);
  const member = inboxActor(settings).current;
  const preferenceOwner = member?.email?.trim().toLowerCase() || (member?.id ? settings.organizationId + ":" + member.id : null);
  const [personal, setPersonal] = useState(() => ({
    owner: preferenceOwner, value: readAccessibility(browserStorage(), preferenceOwner),
  }));
  const accessibility = personal.owner === preferenceOwner ? personal.value : readAccessibility(browserStorage(), preferenceOwner);
  const workspace = useMemo(() => ({
    settings,
    updateSettings: changes => setSettings(current => ({ ...current, ...changes })),
    accessibility,
    updateAccessibility: value => setPersonal({ owner: preferenceOwner, value: writeAccessibility(browserStorage(), preferenceOwner, value) }),
  }), [settings, accessibility, preferenceOwner]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.accessibilityFocus = String(accessibility.focus);
    root.dataset.accessibilityContrast = String(accessibility.highContrast);
    root.dataset.accessibilityMotion = String(accessibility.reducedMotion);
    root.dataset.accessibilityText = accessibility.textSize;
    return () => {
      delete root.dataset.accessibilityFocus;
      delete root.dataset.accessibilityContrast;
      delete root.dataset.accessibilityMotion;
      delete root.dataset.accessibilityText;
    };
  }, [accessibility]);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(sidebarKey) === "true"; }
    catch { return false; }
  });
  const toggleSidebar = useCallback(() => setCollapsed(value => !value), []);
  const openDrawer = useCallback(() => drawer.current?.showModal(), []);
  const closeDrawer = useCallback(() => drawer.current?.close(), []);
  const executeWorkspaceAction = useCallback(({ to }) => {
    // Reopen an already active creation route as a fresh draft.
    const restart = window.location.pathname === to && to.endsWith("/new");
    return navigate(restart ? `${to}?new=${crypto.randomUUID()}` : to);
  }, [navigate]);

  useEffect(() => { saveSettings(settings); }, [settings]);
  useEffect(() => {
    try { localStorage.setItem(sidebarKey, String(collapsed)); }
    catch { /* Keep the preference for this session. */ }
  }, [collapsed]);
  useEffect(() => {
    refreshDemoApprovals();
    const timer = setInterval(refreshDemoApprovals, 2000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    function tick() {
      void executeDueSegmentCampaigns().then(() => executeInboxMockSends()).catch(() => {});
    }
    tick();
    const timer = setInterval(tick, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => { closeDrawer(); }, [closeDrawer, location.key]);
  useEffect(() => {
    for (const panel of document.querySelectorAll(":popover-open")) {
      if (panel.matches(":popover-open")) panel.hidePopover();
    }
  }, [pathname]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = event => { if (event.matches) drawer.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return <div className="workspace-shell min-h-dvh" data-collapsed={collapsed}>
    <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-panel focus:p-2 focus:text-primary">
      Skip to main content
    </a>
    <aside id="workspace-sidebar" className="workspace-sidebar sticky top-0 z-40 hidden h-dvh min-w-0 border-r border-slate-800 bg-sidebar lg:block">
      <Sidebar />
    </aside>
    <dialog id="workspace-drawer" ref={drawer} aria-label="Navigation"
      onClick={event => { if (event.target === event.currentTarget) drawer.current.close(); }}
      className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(18rem,calc(100%-2rem))] max-w-none border-r border-slate-800 bg-sidebar text-content backdrop:bg-black/65">
      <Sidebar onClose={closeDrawer} />
    </dialog>

    <div className="min-w-0">
      <Header {...theme} collapsed={collapsed} onToggleSidebar={toggleSidebar} onOpenMenu={openDrawer}
        execute={executeWorkspaceAction} organization={settings.organization} profileName={member?.name} shortcuts={accessibility.shortcuts} />
      <main id="workspace-main" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {title && <h1 className="mb-4 text-2xl font-semibold">{title}</h1>}
        <Outlet context={workspace} />
      </main>
      <ImportStatus organizationId={settings.organizationId} />
    </div>
  </div>;
}

function browserStorage() {
  try { return window.localStorage; } catch { return null; }
}
