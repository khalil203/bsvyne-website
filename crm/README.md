# BS VYNE CRM / ERM

Private internal workspace at `/crm/` in the existing BS VYNE website repository and Cloudflare Pages project. It is not linked from public navigation.

## Architecture

- Existing Cloudflare Pages project `bsvyne` serves the public website and CRM.
- Pages Functions expose same-origin endpoints under `/api/*`.
- Cloudflare Access protects CRM and API paths on the Pages hostname and preview subdomains.
- The API verifies the Cloudflare Access JWT signature, issuer, audience and expiry before accessing D1.
- Cloudflare D1 stores business records; the browser has no database credentials.
- GitHub branch `feature/bsvyne-crm-erm` isolates this work from production. No Supabase dependency is used.

## Cloudflare resources

- Production D1: `bsvyne-crm-erm` (APAC), used by the production environment when approved.
- Preview D1: `bsvyne-crm-preview` (APAC), isolated test data for preview deployments.
- D1 binding: `DB`.
- Pages Functions API: `functions/api/[[path]].js`.
- Access application: `BS VYNE CRM / ERM`.
- Preview and production database bindings are separated in `wrangler.toml`.
- Current Access allow policy is owner-only. Add team emails to Access before onboarding them.

## Database migrations

- `crm/migrations/0001_initial.sql`: profiles, leads, clients, projects, tasks, invoices, expenses, activities and support tickets.
- `crm/migrations/0002_operations.sql`: proposals, marketing campaigns and document link registry.

The preview D1 database has both migrations applied and the owner profile provisioned. Production D1 is intentionally not altered by preview testing.

## Available workspace modules

- Dashboard and pipeline overview.
- Leads and clients: create, list, search and update status.
- Projects and tasks: create, list and update status; task assignment defaults to the current user.
- Finance: create invoices and expenses, view totals and update invoice status.
- Proposals / quotations: create, list and update status.
- Marketing campaigns: create, list and update status.
- Client support: create, list and update ticket status.
- Documents: register secure HTTPS file links and associate them with clients/projects.
- Team directory: read provisioned profiles for authorized administrators.
- Reports: lead pipeline, invoice totals and expense category summaries.

## Roles and access

Roles: `owner`, `admin`, `manager`, `employee`, `finance`.

- Cloudflare Access is the first gate; only explicitly allowed identities can sign in.
- Pages Functions independently verify the signed Access JWT and require an active D1 profile.
- Finance reads and writes are restricted to owner/admin/finance.
- Team directory access is restricted to owner/admin.
- Employee record reads and updates are scoped to assigned or created records where supported.
- Mutations validate fields server-side and require same-origin requests.

To onboard a team member:
1. Add their exact email to the reusable Cloudflare Access allow policy.
2. Add an active profile row in D1 with a unique ID, name and assigned role.
3. Have them sign in through the protected CRM route.

Never expose D1 credentials, Cloudflare API tokens or other secrets in browser code or Git.

## Preview and release

Current protected preview:
`https://feature-bsvyne-crm-erm.bsvyne.pages.dev/crm/`

The preview build passed and reports `uses_functions=true`. It is bound to the preview D1 database and Access audience. Temporary SQL tests for lead/client and operational module inserts, status updates, dashboard/report queries and cleanup passed.

Do not deploy to production or merge to `main` until the owner has signed in through the preview, visually checked the mobile UI and confirmed the CRM workflows. The public website remains on `main` and has not been modified by this branch.

## Remaining enhancements

- Private document uploads require a private R2 bucket and upload/download endpoints; the current Documents module stores HTTPS file links only.
- Team provisioning currently requires both an Access allow-policy entry and a D1 profile; a secure invitation workflow is not yet implemented.
- Full edit forms, record deletion/archiving, proposal/invoice PDF generation, client portal, automations, notifications, advanced analytics/export and HR/partner workflows remain future enhancements.
