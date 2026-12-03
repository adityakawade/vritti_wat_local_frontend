import { useState } from "react";
import { ListingMeta, ListingPage } from "../../components/ui/ListingLayout.jsx";
import { useOutletContext } from "react-router-dom";
import { inboxActor } from "../../services/inboxModel.js";
import { cannedRepliesFor } from "../../services/cannedReplies.js";
import { activeTemplatesForOrganization, loadTemplates } from "../../services/demoTemplates.js";
import AssistantSettings from "./components/AssistantSettings.jsx";
import BusinessAccounts from "./components/BusinessAccounts.jsx";
import CannedReplies from "./components/CannedReplies.jsx";
import OrganizationSettings from "./components/OrganizationSettings.jsx";

import UsageSummary from "./components/UsageSummary.jsx";
import OutboundWebhooks from "./components/OutboundWebhooks.jsx";
import AccessibilitySettings from "./components/AccessibilitySettings.jsx";

const sections = ["Overview", "Usage Summary", "Outbound Webhooks", "Accessibility"];

const SettingsPage = () => {
  const { settings, updateSettings, accessibility, updateAccessibility } = useOutletContext();
  const [section, setSection] = useState(sections[0]);
  const approvedCount = activeTemplatesForOrganization(loadTemplates(), settings.organizationId).filter(({ status }) => status === "approved").length;

  return (
    <ListingPage scrollable={false} className="list-workspace">
      <ListingMeta>
        <div role="group" aria-label="Settings sections" className="flex flex-wrap gap-0.5">
          {sections.map(label => <button type="button" key={label} className="view-tab"
            aria-pressed={section === label} onClick={() => setSection(label)}>{label}</button>)}
        </div>
      </ListingMeta>
      <div className="listing-results" hidden={section !== "Overview"}>
        <div className="workspace-layout">
          <p className="text-sm text-muted">Demo workspace settings</p>
          <BusinessAccounts accounts={settings.accounts} approvedCount={approvedCount} onChange={(accounts) => updateSettings({ accounts })} />
          <OrganizationSettings
            organization={settings.organization}
            members={settings.members}
            onRename={(organization) => updateSettings({ organization })}
            onMembersChange={(members) => updateSettings({ members })}
          />
          <CannedReplies key={settings.organizationId} replies={cannedRepliesFor(settings)} canManage={inboxActor(settings).admin}
            onChange={replies => updateSettings({ repliesByOrganization: { ...settings.repliesByOrganization, [settings.organizationId]: replies } })} />
          <AssistantSettings assistants={settings.assistants} onChange={(assistants) => updateSettings({ assistants })} />
        </div>
      </div>
      {section === "Usage Summary" && <UsageSummary key={settings.organizationId} settings={settings} />}
      {section === "Outbound Webhooks" && <OutboundWebhooks key={settings.organizationId} organizationId={settings.organizationId} />}
      {section === "Accessibility" && <AccessibilitySettings preferences={accessibility} onChange={updateAccessibility} />}
    </ListingPage>
  );
};

export default SettingsPage;
