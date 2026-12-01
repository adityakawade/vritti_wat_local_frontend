import { createBrowserRouter, createRoutesFromElements, Navigate, Route } from "react-router-dom";
import ArchivePage from "../pages/archive/ArchivePage.jsx";
import AppLayout from "../layouts/AppLayout.jsx";
import AuthLayout from "../layouts/AuthLayout.jsx";
import CampaignLayout from "../layouts/CampaignLayout.jsx";
import ForgotPasswordPage from "../pages/auth/ForgotPasswordPage.jsx";
import LoginPage from "../pages/auth/LoginPage.jsx";
import CampaignDetailsPage from "../pages/campaigns/CampaignDetailsPage.jsx";
import CampaignsPage from "../pages/campaigns/CampaignsPage.jsx";
import NewCampaignPage from "../pages/campaigns/NewCampaignPage.jsx";
import DashboardPage from "../pages/dashboard/DashboardPage.jsx";
import InboxPage from "../pages/inbox/InboxPage.jsx";
import SettingsPage from "../pages/settings/SettingsPage.jsx";
import ContactsPage from "../pages/contacts/ContactsPage.jsx";
import TemplatesPage from "../pages/templates/TemplatesPage.jsx";
import TemplateDraftPage from "../pages/templates/TemplateDraftPage.jsx";



const router = createBrowserRouter(createRoutesFromElements(
  <>
    <Route path="/" element={<Navigate to="/login" replace />} />

    <Route element={<AuthLayout />}>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    </Route>

    <Route element={<AppLayout />}>
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/inbox" element={<InboxPage />} />
      <Route path="/campaigns" element={<CampaignLayout />}>
        <Route index element={<CampaignsPage />} />
        <Route path="new" element={<NewCampaignPage />} />
        <Route path=":id" element={<CampaignDetailsPage />} />
      </Route>
      <Route path="/templates" element={<TemplatesPage />} />
      <Route path="/templates/new" element={<TemplateDraftPage />} />
      <Route path="/templates/:id/edit" element={<TemplateDraftPage />} />
      <Route path="/contacts" element={<ContactsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/archive" element={<ArchivePage />} />
      <Route path="*" element={<p className="panel-surface empty-message">Choose a page from the navigation.</p>} />
    </Route>
  </>
));

export default router;
