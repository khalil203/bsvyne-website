# BS VYNE CRM / ERM

Private internal business application served from the existing BS VYNE website at `/crm/`. It shares the existing GitHub repository, Cloudflare Pages deployment and phoenix identity. It is not linked from public navigation.

## Current implementation

- Email/password sign-in through Supabase Auth REST endpoints.
- Invitation-only access; public signup is not implemented.
- Trusted authorization role is read from Supabase `app_metadata.role`, never user-editable `user_metadata`.
- Role-aware navigation for owner, admin, manager, employee and finance.
- Live dashboard, lead creation/list, client creation/list, projects/tasks overview and finance summary.
- Database schema and row-level security policies in `/supabase/schema.sql`.
- Responsive dark BS VYNE visual identity; existing public website files are not replaced.

## Required setup before use

A dedicated Supabase project for BS VYNE is required. Do not reuse a database belonging to another product or business.

1. Create a Supabase project named `bsvyne-crm-erm` in the preferred region.
2. In the SQL Editor, apply the complete contents of `supabase/schema.sql`.
3. In Authentication settings, disable public sign-ups. Create the first owner account through the dashboard/admin invitation flow.
4. Set the first user's trusted `app_metadata.role` to `owner`. Add a matching row to `public.profiles` with the same auth user UUID, full name and role.
5. Add other users through invitations and set their trusted app metadata role to one of `admin`, `manager`, `employee` or `finance`. Insert their matching profile rows.
6. Copy the project URL and its **publishable** key (starts with `sb_publishable_`) into `crm/config.js`.
7. Deploy the feature branch to a preview first, test login, role access and RLS, then merge to `main` when verified.

Example config:

```js
window.BSVYNE_CRM_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT_REF.supabase.co",
  supabasePublishableKey: "sb_publishable_YOUR_PUBLIC_KEY"
};
```

The publishable key is designed for browser use. Never add a secret key, legacy service_role key, database password, or personal access token to this repository.

## Roles

| Role | Access |
|---|---|
| owner | Full business and team administration |
| admin | Business administration, except owner-level account control |
| manager | CRM, clients, projects, tasks, support and reports |
| employee | Assigned/created operational records |
| finance | Financial records and assigned/created CRM context |

Finance data is restricted to owner/admin/finance. Team roles are supplied through trusted Auth app metadata and must match the profiles table.

## Important security note

The route is not a secret. Search-engine directives and the absence of a public navigation link reduce discovery only; they are not access control. The real boundary is Supabase Auth plus RLS on every exposed table. The schema intentionally does not enable a client portal or public lead intake. Those should be implemented as separate, explicitly scoped flows.

## Current limitations / next build stage

The first release is the secure application foundation and core CRM capture. Project/task editing, invoices, expenses, employee administration, support workflows, document storage, audit logs, automations, reporting exports and client portal require their own UI and additional tested policies before production use.
