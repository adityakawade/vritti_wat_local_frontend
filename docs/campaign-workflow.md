# Vritti-WAT campaign workflow

## Simple guide

1. **Audience:** Campaign ka naam likho aur tags ya individual contacts select karo. Contacts chahiye to isi step par **Import contacts** kholo. Import ke baad **Add to audience** dabane par naya tag select hoga. Pehle ki selections save rehti hain.
2. **Template:** Approved template select karo ya **Create template** se poora editor kholo. **Duplicate and edit** se ek existing template ki copy bana sakte ho. Approval pending ho tab bhi schedule set kar sakte ho.
3. **Schedule:** Abhi queue karna hai ya future date choose karni hai, yeh decide karo. Pending template ke liye date sirf draft preference hai. Agar date beet jaaye to future time dobara select karo.
4. **Confirm:** Audience, template, sender aur schedule check karo. Earlier step edit karne ke liye us step par click karo. Approved template, compatible sender aur eligible audience hone par demo queue ya schedule kar sakte ho.

Draft browser mein auto-save hota hai. Campaigns list mein **Resume** se wahi draft kholo. **Save draft** list par wapas le jaata hai. Ek se zyada independent drafts rakh sakte ho.

## What changed

The wizard previously held its fields in React and created a record at the end. The Campaign layout now owns draft upserts, confirmed deletion and guarded submission. A draft has a stable ID in its resume URL. It stores the workspace ID, step, selected entity IDs, schedule preference and update time. Submission replaces the draft and snapshots eligible recipients and the configured message body.

- **Audience.** The wizard reuses ContactImport, the shell’s ImportStatus and the existing Worker/IndexedDB processing. Contacts and Campaigns read from the same repository. The wizard refreshes tag metadata and calculates eligible and duplicate recipients from the selected lists. Adding an imported tag is explicit.
- **Templates.** The wizard opens the same editor used by Templates. New submissions enter Pending. The browser mock processes due submissions after about a minute, and a shared catalog event refreshes affected views. Start Vite with VITE_DEMO_REJECT_TEMPLATES=true to exercise rejection in development. Rejected templates show a demo reason and can be edited or replaced.
- **Readiness.** Template approval stays separate from campaign status. Sender compatibility uses active accounts and connected numbers from Settings. The final action rechecks audience, template and schedule. The layout guards against submitting the same draft ID twice.
- **Campaigns and Dashboard.** Campaigns retains its filters and offers Resume and confirmed draft deletion. Dashboard queued, scheduled and review counts use the shared demo data. Inbox and Archive retain their existing workflows.

## Main files

| Area | Source |
| --- | --- |
| Drafts and campaign management | [CampaignLayout.jsx](../src/layouts/CampaignLayout.jsx), [NewCampaignPage.jsx](../src/pages/campaigns/NewCampaignPage.jsx), [campaignReadiness.js](../src/pages/campaigns/campaignReadiness.js), [CampaignsPage.jsx](../src/pages/campaigns/CampaignsPage.jsx), [CampaignDetailsPage.jsx](../src/pages/campaigns/CampaignDetailsPage.jsx), [demoCampaigns.js](../src/services/demoCampaigns.js) |
| Audience and contact repository | [CampaignAudienceSelector.jsx](../src/pages/campaigns/components/CampaignAudienceSelector.jsx), [campaignAudience.js](../src/pages/campaigns/campaignAudience.js), [audiencePlan.js](../src/pages/campaigns/audiencePlan.js), [contactSearchWorker.js](../src/pages/contacts/contactSearchWorker.js) |
| Shared template editor and approval | [TemplateDraftPage.jsx](../src/pages/templates/TemplateDraftPage.jsx), [demoTemplates.js](../src/services/demoTemplates.js), [TemplatesPage.jsx](../src/pages/templates/TemplatesPage.jsx), [AppLayout.jsx](../src/layouts/AppLayout.jsx) |
| Settings and dashboard | [demoSettings.js](../src/services/demoSettings.js), [DashboardPage.jsx](../src/pages/dashboard/DashboardPage.jsx), [RecentCampaigns.jsx](../src/pages/dashboard/components/RecentCampaigns.jsx) |

## Verification

- ESLint, the production build and all 19 Node tests passed. The build reported a large main bundle.
- A Chrome test created a draft, imported a CSV with valid and invalid rows from Audience, explicitly added the generated tag, created a template inside the wizard, and saved scheduling preferences while approval was pending. It verified the launch block, restored Confirm after reload, kept a second draft independent, resumed the first draft, and queued it once after simulated approval.
- Chrome also verified that the imported contact appeared in Contacts and the approved template appeared in Templates. The audience picker paginated and searched across 500 added tags. The wizard was checked at 375, 768 and 1,280 pixels for horizontal page overflow.
- The Node suite covers duplicate and consent rules, approval and rejection transitions, sender compatibility, expired schedules, and campaign organization filtering. Full rejection recovery in the browser, multi-user concurrency and every UI edge case were outside this run.

## Limits and future backend integration

The prototype runs in one browser workspace. Cross-device drafts, concurrent edits across users, authorization and actual tenant switching need server support. Campaign storage remains subject to the browser quota, particularly for large recipient snapshots. The approval clock is evaluated while the app is open or on the next visit. Pending seed templates without a simulated deadline retain their existing status. Queueing and scheduling create demo records.

A backend can replace the browser draft methods with organization-scoped draft reads and versioned updates. It should supply paginated audience queries, authoritative eligibility checks, shared import job results, approval events and an idempotent submission operation. Submission should create immutable recipient and template-version snapshots and recheck consent and sender authorization before execution.
