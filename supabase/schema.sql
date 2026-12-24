-- BS VYNE CRM / ERM — initial database schema
-- Apply only to a dedicated BS VYNE Supabase project.
-- Browser clients use a publishable key + signed-in user JWT. Never expose secret/service_role keys.

create extension if not exists pgcrypto;

create or replace function public.bsvyne_role()
returns text
language sql
stable
as $$
  select coalesce((select auth.jwt() -> 'app_metadata' ->> 'role'), '')
$$;

create or replace function public.bsvyne_is_internal()
returns boolean
language sql
stable
as $$
  select public.bsvyne_role() in ('owner','admin','manager','employee','finance')
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null check (role in ('owner','admin','manager','employee','finance','client')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  contact_name text,
  email text,
  phone text,
  website text,
  industry text,
  status text not null default 'active' check (status in ('prospect','active','inactive','archived')),
  notes text,
  owner_id uuid references auth.users(id),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  company_name text,
  email text,
  phone text,
  source text,
  service_interest text,
  estimated_value numeric(12,2) not null default 0 check (estimated_value >= 0),
  status text not null default 'new' check (status in ('new','contacted','qualified','proposal','won','lost')),
  notes text,
  assigned_to uuid references auth.users(id),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  name text not null,
  service_type text,
  description text,
  status text not null default 'planning' check (status in ('planning','active','in_progress','on_hold','completed','cancelled')),
  budget numeric(12,2) not null default 0 check (budget >= 0),
  start_date date,
  due_date date,
  owner_id uuid references auth.users(id),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'todo' check (status in ('todo','in_progress','review','completed','cancelled')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  due_date date,
  assigned_to uuid references auth.users(id),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  invoice_number text not null unique,
  status text not null default 'draft' check (status in ('draft','sent','paid','overdue','void')),
  currency text not null default 'THB',
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  tax numeric(12,2) not null default 0 check (tax >= 0),
  total numeric(12,2) generated always as (subtotal + tax) stored,
  issued_at date,
  due_date date,
  paid_at date,
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  description text not null,
  vendor text,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'THB',
  spent_on date not null default current_date,
  receipt_path text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete cascade,
  client_id uuid references public.clients(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  activity_type text not null default 'note',
  title text not null,
  details text,
  occurred_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  constraint activities_parent_check check (num_nonnulls(lead_id,client_id,project_id)=1)
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  subject text not null,
  description text,
  status text not null default 'open' check (status in ('open','in_progress','waiting','resolved','closed')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_to uuid references auth.users(id),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_status_created_idx on public.leads(status, created_at desc);
create index if not exists leads_assigned_idx on public.leads(assigned_to);
create index if not exists clients_status_idx on public.clients(status);
create index if not exists projects_status_idx on public.projects(status);
create index if not exists tasks_assigned_status_idx on public.tasks(assigned_to,status);
create index if not exists invoices_status_due_idx on public.invoices(status,due_date);
create index if not exists expenses_spent_on_idx on public.expenses(spent_on desc);
create index if not exists activities_occurred_idx on public.activities(occurred_at desc);

-- Enable RLS on every exposed business table.
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.leads enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.invoices enable row level security;
alter table public.expenses enable row level security;
alter table public.activities enable row level security;
alter table public.support_tickets enable row level security;

-- Profiles: a user can read their own profile; owner/admin can read the team.
create policy "profiles_read_self_or_admin" on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.bsvyne_role() in ('owner','admin','manager'));
create policy "profiles_admin_manage" on public.profiles for all to authenticated
using (public.bsvyne_role() in ('owner','admin'))
with check (public.bsvyne_role() in ('owner','admin'));

-- CRM records: employees see records assigned to them or created by them.
create policy "clients_read_team_scope" on public.clients for select to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role() in ('employee','finance') and (owner_id=(select auth.uid()) or created_by=(select auth.uid()))));
create policy "clients_insert_internal" on public.clients for insert to authenticated
with check (public.bsvyne_role() in ('owner','admin','manager','employee') and created_by=(select auth.uid()));
create policy "clients_update_team_scope" on public.clients for update to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (owner_id=(select auth.uid()) or created_by=(select auth.uid()))))
with check (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (owner_id=(select auth.uid()) or created_by=(select auth.uid()))));
create policy "clients_delete_admin" on public.clients for delete to authenticated
using (public.bsvyne_role() in ('owner','admin'));

create policy "leads_read_team_scope" on public.leads for select to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role() in ('employee','finance') and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))));
create policy "leads_insert_internal" on public.leads for insert to authenticated
with check (public.bsvyne_role() in ('owner','admin','manager','employee') and created_by=(select auth.uid()));
create policy "leads_update_team_scope" on public.leads for update to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))))
with check (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))));
create policy "leads_delete_admin" on public.leads for delete to authenticated
using (public.bsvyne_role() in ('owner','admin'));

-- Delivery records.
create policy "projects_read_team_scope" on public.projects for select to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role() in ('employee','finance') and (owner_id=(select auth.uid()) or created_by=(select auth.uid()))));
create policy "projects_manage_internal" on public.projects for all to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and created_by=(select auth.uid())))
with check (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and created_by=(select auth.uid())));
create policy "tasks_read_team_scope" on public.tasks for select to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role() in ('employee','finance') and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))));
create policy "tasks_manage_internal" on public.tasks for all to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))))
with check (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))));

-- Financial records are owner/admin/finance only. Employees and clients cannot read finance.
create policy "invoices_finance_read" on public.invoices for select to authenticated
using (public.bsvyne_role() in ('owner','admin','finance'));
create policy "invoices_finance_write" on public.invoices for all to authenticated
using (public.bsvyne_role() in ('owner','admin','finance'))
with check (public.bsvyne_role() in ('owner','admin','finance'));
create policy "expenses_finance_read" on public.expenses for select to authenticated
using (public.bsvyne_role() in ('owner','admin','finance'));
create policy "expenses_finance_write" on public.expenses for all to authenticated
using (public.bsvyne_role() in ('owner','admin','finance'))
with check (public.bsvyne_role() in ('owner','admin','finance'));

create policy "activities_read_internal" on public.activities for select to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and created_by=(select auth.uid())));
create policy "activities_insert_internal" on public.activities for insert to authenticated
with check (public.bsvyne_role() in ('owner','admin','manager','employee') and created_by=(select auth.uid()));
create policy "tickets_read_internal" on public.support_tickets for select to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))));
create policy "tickets_manage_internal" on public.support_tickets for all to authenticated
using (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))))
with check (public.bsvyne_role() in ('owner','admin','manager') or (public.bsvyne_role()='employee' and (assigned_to=(select auth.uid()) or created_by=(select auth.uid()))));

-- Explicit grants. RLS still decides which rows a signed-in user may access.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.clients, public.leads, public.projects, public.tasks, public.invoices, public.expenses, public.activities, public.support_tickets to authenticated;
revoke all on public.profiles, public.clients, public.leads, public.projects, public.tasks, public.invoices, public.expenses, public.activities, public.support_tickets from anon;

-- No public signup. Create team accounts by invitation in Supabase Auth.
-- Set trusted app_metadata.role (owner/admin/manager/employee/finance) via the Supabase
-- Auth user admin interface/API. Never authorize from user_metadata.
-- Then insert/update the matching public.profiles row using a trusted SQL editor.
