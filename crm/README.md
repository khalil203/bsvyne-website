# BS VYNE CRM / ERM

Private internal workspace at `/crm/` in the existing BS VYNE website repository and Cloudflare Pages project. It is not linked from public navigation.

## Architecture

- Cloudflare Pages serves the existing public website and CRM.
- Pages Functions expose same-origin endpoints under `/api/*`.
- Cloudflare Access protects both `bsvyne.pages.dev/crm/*` and `bsvyne.pages.dev/api/*`.
- The API verifies the Cloudflare Access JWT signature, issuer, audience and expiry before reading D1.
- Cloudflare D1 stores business records. The browser has no database credentials.
- GitHub feature branch `feature/bsvyne-crm-erm` isolates this work from production.

## Cloudflare resources

- D1 database: `bsvyne-crm-erm` (APAC).
- D1 binding: `DB`.
- Pages Functions API: `functions/api/[[path]].js`.
- Access application: `BS VYNE CRM / ERM`.
- Access application and API audience are configured in `wrangler.toml`.
- Current Access allow policy is restricted to the business owner identity. Other team members are not yet authorized.

## Database

Migration: `crm/migrations/0001_initial.sql`.

The dedicated D1 database has been initialized with profiles, leads, clients, projects, tasks, invoices, expenses, activities and support tickets. The first owner profile has been provisioned in D1.

To authorize a new team member:
1. Add their exact business email to the reusable Cloudflare Access policy.
2. Add a matching active row to `profiles` with a unique ID, name and one of the roles: `admin`, `manager`, `employee` or `finance`.
3. Have them sign in through the protected CRM route.

Never expose D1 credentials, Cloudflare API tokens or other secrets in browser code or Git.

## Current functionality

- Cloudflare Access identity login; no separate password database.
- Server-side Access JWT verification and active-profile checks.
- Role-aware navigation and finance restrictions.
- Dashboard, lead and client creation/listing, project/task overview and finance summary.
- Responsive dark BS VYNE branding using the existing phoenix logo.

## Security and release gates

A hidden URL is not security. Cloudflare Access protects the CRM and API paths; Pages Functions independently verify the signed Access JWT and check the user's D1 role. Mutations require same-origin requests and server-side validation. Finance reads are restricted to owner/admin/finance.

Do not deploy to production or merge to `main` until the feature-branch preview has been tested, the Access policy has been verified from an authorized and unauthorized account, and the API and D1 bindings have passed runtime checks.

## Remaining build work

Edit/update flows, project/task creation and assignment, invoice/expense entry, team administration, support ticket management, document storage, automations, analytics exports and a client portal are not complete.
