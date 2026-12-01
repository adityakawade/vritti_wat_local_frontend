import { useOutletContext } from "react-router-dom";
import { inboxActor } from "../../services/inboxModel.js";
import { cannedRepliesFor } from "../../services/cannedReplies.js";
import { loadTemplates } from "../../services/demoTemplates.js";
import AssistantSettings from "./components/AssistantSettings.jsx";
import BusinessAccounts from "./components/BusinessAccounts.jsx";
import CannedReplies from "./components/CannedReplies.jsx";
import OrganizationSettings from "./components/OrganizationSettings.jsx";

const SettingsPage = () => {
  const { settings, updateSettings } = useOutletContext();
  const approvedCount = loadTemplates().filter(({ status }) => status === "approved").length;

  return (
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
  );
};

export default SettingsPage;
