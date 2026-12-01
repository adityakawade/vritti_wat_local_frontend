import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { matchPath, Outlet, useLocation } from "react-router-dom";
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
  const { pathname } = location;
  const title = listingPaths.some(path => matchPath(path, pathname)) ? null : getPageTitle(pathname);
  const theme = useContext(ThemeContext);
  const [settings, setSettings] = useState(loadSettings);
  const workspace = useMemo(() => ({
    settings,
    updateSettings: changes => setSettings(current => ({ ...current, ...changes })),
  }), [settings]);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(sidebarKey) === "true"; }
    catch { return false; }
  });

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

  useEffect(() => { drawer.current?.close(); }, [location.key]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = event => { if (event.matches) drawer.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return <div className="workspace-shell min-h-dvh" data-collapsed={collapsed}>
    <aside id="workspace-sidebar" className="workspace-sidebar sticky top-0 z-40 hidden h-dvh min-w-0 border-r border-slate-800 bg-sidebar lg:block">
      <Sidebar />
    </aside>
    <dialog id="workspace-drawer" ref={drawer} aria-label="Navigation"
      onClick={event => { if (event.target === event.currentTarget) drawer.current.close(); }}
      className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(18rem,calc(100%-2rem))] max-w-none border-r border-slate-800 bg-sidebar text-content backdrop:bg-black/65">
      <Sidebar onClose={() => drawer.current?.close()} />
    </dialog>

    <div className="min-w-0">
      <Header {...theme} collapsed={collapsed} onToggleSidebar={() => setCollapsed(value => !value)}
        onOpenMenu={() => drawer.current?.showModal()} organization={settings.organization} profileName={inboxActor(settings).current?.name} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {title && <h1 className="mb-4 text-2xl font-semibold">{title}</h1>}
        <Outlet context={workspace} />
      </main>
      <ImportStatus organizationId={settings.organizationId} />
    </div>
  </div>;
}
