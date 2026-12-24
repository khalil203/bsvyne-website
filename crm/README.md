# BS VYNE CRM / ERM

Private internal workspace at `/crm/` in the existing BS VYNE website repository and Cloudflare Pages project. It is not linked from public navigation.

## Architecture

- Cloudflare Pages serves the existing public site and private CRM route.
- Pages Functions expose same-origin endpoints under `/api/*`.
- Cloudflare Access protects `bsvyne.pages.dev/crm/*` with identity login.
- The API verifies the Cloudflare Access JWT signature, issuer, audience and expiry before reading D1.
- Cloudflare D1 stores business records. The browser has no database credentials.
- GitHub feature branch `feature/bsvyne-crm-erm` isolates this work from production.

## Database

Apply `crm/migrations/0001_initial.sql` to the dedicated D1 database `bsvyne-crm-erm`. The migration creates profiles, leads, clients, projects, tasks, invoices, expenses, activities and support tickets. The first owner profile is provisioned separately after the Access application and policy are configured.

## Cloudflare configuration

The root `wrangler.toml` binds D1 as `DB`. Set `ACCESS_AUD` to the audience tag returned by the CRM's Cloudflare Access application. The Access issuer is the existing account organization domain `dawn-credit-f732.cloudflareaccess.com`.

Do not add service tokens, API tokens, private keys or database passwords to Git. The CRM is not ready for sign-in until Access, the audience variable, database migration and owner profile are configured and a preview deployment has passed tests.

## Current functionality

- Cloudflare Access sign-in (no separate password database).
- Role-based profile checks (owner, admin, manager, employee, finance).
- Dashboard, lead and client creation/listing, project/task overview and finance summary.
- Finance API endpoints restricted to owner/admin/finance.
- Responsive dark BS VYNE branding using the existing phoenix logo.

## Security and release gates

- A hidden URL is not security; Cloudflare Access and API JWT verification are the boundary.
- Every API request is authenticated and matched to an active D1 profile.
- Mutations require same-origin requests and server-side validation.
- Finance reads are role-restricted on the server.
- Do not deploy this branch to production or merge to `main` until Access policies, D1 bindings, owner provisioning, preview tests and a security review are complete.

## Remaining build work

Edit/update flows, projects/tasks creation and assignment, invoice/expense entry, team administration, support ticket management, document storage, automation, analytics exports and a client portal are not complete.
