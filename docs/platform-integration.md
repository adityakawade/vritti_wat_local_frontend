# Campaign platform integration

## Simple guide

### Templates aur Campaigns kaise connected hain?

Templates ki list mein **Used in campaigns** column dikhata hai ki kaunsa campaign us template ko use karta hai. Agar **Diwali Offer +2** dikhe, to **Diwali Offer** ke alawa do aur campaigns bhi us template se jude hain. Naam par click karke unki list aur details dekh sakte ho.

Agar tumhe sirf kisi particular campaign ke templates dekhne hain, to **Campaign** filter mein us campaign ko select karo. Ek se zyada campaigns bhi select kar sakte ho. Category, Language aur Status filters saath mein kaam karte hain. Date ka type aur range ab ek hi **Date** menu mein milte hain.

### CSV se contacts kaise import karein?

1. **Contacts → Import CSV** kholo aur apni file select karo. File mein country code ke saath phone number hona chahiye.
2. **Review CSV** par click karo. App zyada se zyada 15 sample rows dikhata hai, saath mein invalid rows aur duplicates ki ginti bhi.
3. Duplicates ke liye decide karo ki existing contact skip karna hai, uski allowed details update karni hain, ya usmein tags jodne hain. Phir **Import contacts** par click karo.
4. Progress dekh sakte ho ya **Continue working** dabakar doosre page par ja sakte ho. **Cancel import** dabane par jo batches pehle se save ho chuke hain, woh safe rehte hain. Agar koi batch fail ho, to isi tab mein us batch ko retry kar sakte ho.
5. Import ke baad **View imported contacts** kholo. App us import ke tag se Contacts list filter kar dega.

### Automatic tag ka practical example

Maan lo tum **ERP Leads.csv** import karte ho. App filename aur import date se `erp_leads_2026-11-27` jaisa ek tag banata hai. Har successfully imported contact ko wahi tag milta hai. Usi din wahi file dobara import karne par naya tag `erp_leads_2026-11-27_02` ho sakta hai.

Campaign banate waqt is tag ko audience mein select kar sakte ho. Agar ek contact **ERP Leads** aur **Customers** dono tags mein hai, to campaign us number ko sirf ek baar count karega. Campaign audience mein sirf eligible opt-in contacts aate hain. Tag lagne se consent nahi milta.

### Kya test hua?

Local Chrome test mein ek **100,000-row CSV** ko **100 batches** mein save karne mein lagbhag **7.5 seconds** lage. Cancellation, failed batch retry aur import ke dauran doosre page par jaana bhi test hua. Yeh browser-based demo hai. Tab reload karne par current job ka progress reset hota hai, lekin save ho chuke contacts browser storage mein rehte hain.

## Application audit

| Module | Workflow and data source |
| --- | --- |
| Contacts, Tags, Segments | Search-first contact management, CSV import and export, contact editing, and bulk tagging. Tags and consent segments use membership counts from the contact repository. |
| Templates and editor | On-demand explorer, date and field filters, favorites, recent usage, approved-template selection, and draft editing. The demo catalog retains its existing persistence and media storage. |
| Campaigns | Local campaign records hold template IDs, sender IDs, audience criteria, and recipient snapshots where available. The wizard resolves eligible recipients from the contact repository and deduplicates normalized destinations. Campaign detail uses the existing demo delivery service. |
| Inbox | Sample conversations, assignment, reply, and note actions. The mock data does not provide reliable joins from these samples to the contact or campaign repositories. |
| Dashboard | Demonstration metrics, chart ranges, recent campaigns, and existing navigation. Some sample metrics are independent of saved campaign records. |
| Settings, authentication, Archive | One demo workspace with editable settings, demonstration login and password-reset forms, and an Archive placeholder. |

The largest gaps were the lack of a campaign relationship in the template explorer, a CSV review that moved every parsed row into React, a single synchronous import write, and large tag and recipient lists rendered in full. The shared Contacts visual tokens and control styles remain the reference. The explorer uses the existing compact search, toolbar and table treatment, native popovers and shared dialogs. Campaigns, Inbox, Dashboard and configuration pages retain their respective layouts.

## Templates and campaigns

The demo campaign catalog supplies the template join through `templateId`. The explorer displays one deterministic representative campaign and the remaining count. The popover searches and pages related campaign records and links to both campaign details and the template-filtered campaign list. The campaign filter stores campaign IDs, supports OR within the campaign selection, and combines with the existing search, views, date, category, language, and status rules. The selected-only option lets users remove selections without scrolling through the full catalog. The date field and range share a popover because the service applies both to one date predicate.

The campaign detail links to the current template when available. New campaigns save the selected template name, body and update timestamp for the configured message preview. Existing records keep their original IDs and any available fallback display information. Campaign recipient previews page the recorded recipient snapshot. Changing live membership does not mutate that snapshot. The sample catalog has no execution-time content versions, campaign archival, or campaign deletion workflow.

## Contact import and persistence

The upload modal hands off a confirmed job to the application shell. A worker parses the selected file and returns detected columns, validation counts, and a review sample of up to 15 records. The worker retains parsed rows and answers requests for up to 1,000 rows at a time. One active job per tab owns the filename, tag, counters and in-memory retry position. The worker processes a whole file in memory, so peak worker memory still scales with file size.

The automatic tag uses the filename and the date in Asia/Kolkata. It follows the 40-character limit and adds a numeric suffix on collision. Each successful transaction writes the contacts, actual tag assignments and updated metadata together. The same generated tag is reused after the first committed batch. Contending tabs resolve collisions during the first write transaction. A file with zero successful rows leaves no generated tag in the tag catalog.

IndexedDB migrates the legacy contact snapshot on the first write and records a lightweight migration marker. It stores contacts individually, indexes normalized phones and updates aggregate counts from the affected contacts. Campaign tag counts use distinct eligible phone numbers while contact tag counts count linked contacts. Legacy contact storage is retained as migration source data. Reads of idle Contacts still avoid loading existing contact records. Active contact searches scan the local database inside a worker and return one page. Tag management and tag selectors page their results.

Existing skip, update and merge policies remain available. Skipped duplicates are untouched. Imports preserve opted-out or unknown consent on existing contacts and can apply explicit opt-outs under the update policy. The wizard applies the existing consent rule again when resolving recipients. Any partially imported tag used for an audience shows job progress and a changing-audience notice. Open campaign snapshots stay fixed.

Cancellation stops subsequent batches and preserves committed work. A failed transaction can retry the same batch in this tab. The current result offers progress, errors and a link to paged contacts filtered by the generated tag. Temporary job state ends on dismissal or a full page reload. There is no import history UI or history service.

## Future API contracts

All routes below assume a server-authorized organization context. The server must validate tenant ownership of every requested and referenced ID. Browser state is only a presentation constraint. The current demo has one workspace and has no organization-switching or server authorization flow.

| Operation | Proposed contract |
| --- | --- |
| Contact and tag retrieval | `GET /organizations/{orgId}/contacts` accepts search, tag IDs, consent, date, sort and cursor. Return records, paging metadata and matching count. `GET /organizations/{orgId}/tags` accepts a search and cursor and returns IDs, names, linked counts and eligible unique counts. |
| Template explorer | `GET /organizations/{orgId}/templates` accepts view, template search, campaign IDs, category, language, status, date field/range and cursor. Return a page with `campaignUsage.count` and one representative campaign ID/name per record. |
| Related campaigns and filters | `GET /organizations/{orgId}/campaigns` accepts an optional template ID, search and cursor. Return compact campaign ID, name, status and relevant timestamps. Fetch delivery and snapshot data through separate paged endpoints. |
| Import | `POST /organizations/{orgId}/contact-imports` accepts an uploaded file reference, duplicate policy, shared tag IDs and an idempotency key. Return a job ID and generated tag reservation. `GET /contact-imports/{jobId}` returns status, committed counts, pending counts and batch checkpoints. Provide job-scoped cancel, retry, result and error-report endpoints. |
| Audience and campaign scheduling | `POST /organizations/{orgId}/audience-estimates` accepts selected tag, segment and contact IDs and returns eligible, unique and excluded counts plus incomplete-source warnings. Campaign creation accepts an audience or verified snapshot ID, template version and send configuration. |

Use normalized phone uniqueness and tag-name uniqueness scoped to organization, stable tag IDs, unique contact-tag pairs, transactional batches and idempotent checkpoints. Store immutable template versions and recipient snapshots for campaign execution, preserve historical references across archive and deletion, and enforce suppression again at send time. Use per-organization authorization for upload, progress, results, report downloads, and all filter and related-entity queries.

Give campaign execution and contact import dedicated queues and workers. Enforce concurrency limits, shared database connection budgets, per-organization quotas, CPU and memory budgets, file and network limits, and backpressure. Retry transient work with capped backoff and durable checkpoints. Monitor throughput, queue latency and storage pressure. The browser demo provides no persistent background jobs, production sending, production tenant isolation, or concurrency guarantees across users.

## Verification boundaries

Lint and the Vite production build passed. The build reported a large main bundle. This JavaScript repository has no separate TypeScript check. All 17 Node tests passed, covering campaign joins and filter combinations, date and consent rules, import-tag collisions, CSV errors and quoting, incremental count accuracy, and overlapping audience deduplication.

| CSV rows | Parse in Node | Batch transformations in Node |
| --- | ---: | ---: |
| 100 | 0.6 ms | 0.4 ms |
| 1,000 | 2.3 ms | 2.5 ms |
| 10,000 | 24.5 ms | 11.5 ms |
| 50,000 | 92.6 ms | 46.6 ms |
| 100,000 | 208.2 ms | 71.9 ms |

The Node measurements exclude browser persistence. In a temporary Chrome profile, the 100,000-row review became available in 224 ms and the import completed in 7.53 seconds across 100 committed batches. The browser measured an approximately 26.5 MB increase in origin storage, a 19 ms maximum excess delay on a 20 ms main-thread timer, and approximately 84.1 MB of JavaScript heap after import. The heap measurement is an observation after completion and does not represent a peak or total worker memory.

Chrome also covered four viewport widths from 375 px to 1,366 px, dark and light themes, template campaign filters and contextual navigation, the grouped date filter, CSV review limits, generated-tag pagination, cancellation after a committed batch, a failed transaction followed by retry, and route smoke tests. A demo campaign selected two overlapping tags from the imported records and saved a snapshot of 1,001 unique eligible recipients and its template association. Interactive checks were selective. Full keyboard coverage, all filter permutations in the browser, organization switching, and production-scale concurrent use remain unverified.

Local IndexedDB search still scans records for arbitrary name, tag and combined predicates, and runs those scans in a worker. Campaign persistence uses the existing browser mock store, which can reach its quota for large recipient snapshots. Backend queries, import streaming, cross-user concurrency and sustained campaign throughput require separate implementation and testing.

## Source changes

| Area | Files and responsibilities |
| --- | --- |
| Shared shell and controls | [AppLayout.jsx](../src/layouts/AppLayout.jsx) hosts the current import. [Popover.jsx](../src/components/ui/Popover.jsx) reuses the Contacts interaction for Templates. |
| Templates | [TemplatesPage.jsx](../src/pages/templates/TemplatesPage.jsx), [TemplateCampaigns.jsx](../src/pages/templates/components/TemplateCampaigns.jsx), and [demoTemplates.js](../src/services/demoTemplates.js) handle toolbar grouping, relationship views and combined filtering. |
| Campaigns | [demoCampaigns.js](../src/services/demoCampaigns.js), [CampaignLayout.jsx](../src/layouts/CampaignLayout.jsx), the list, details, wizard and audience selector handle persistence, relationship indexes, navigation and bounded rendering. [audiencePlan.js](../src/pages/campaigns/audiencePlan.js) holds the shared recipient selection rules. |
| Contacts | [ContactsPage.jsx](../src/pages/contacts/ContactsPage.jsx), [ContactEditor.jsx](../src/pages/contacts/components/ContactEditor.jsx), [TagSelector.jsx](../src/pages/contacts/components/TagSelector.jsx), [contactStore.js](../src/pages/contacts/contactStore.js), [contactRepository.js](../src/pages/contacts/contactRepository.js), [contactStats.js](../src/pages/contacts/contactStats.js), and [contactSearchWorker.js](../src/pages/contacts/contactSearchWorker.js) cover storage, metadata and search. |
| Import | [ContactImport.jsx](../src/pages/contacts/components/ContactImport.jsx), [ImportStatus.jsx](../src/pages/contacts/components/ImportStatus.jsx), [ImportSteps.jsx](../src/pages/contacts/components/ImportSteps.jsx), [contactCsv.js](../src/pages/contacts/contactCsv.js), [contactCsvWorker.js](../src/pages/contacts/contactCsvWorker.js), and [contactImportJob.js](../src/pages/contacts/contactImportJob.js) cover review, parsing, batch execution and recovery. |
| Tests | [platform-integration.test.mjs](../tests/platform-integration.test.mjs) adds campaign and import coverage to the existing contact retrieval and search suites. |
