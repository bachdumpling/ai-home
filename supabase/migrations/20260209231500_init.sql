create extension if not exists pgcrypto;

create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  full_name text,
  phone text,
  role text not null default 'sales',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  project_name text not null,
  client_name text,
  status text not null default 'new',
  source_channel text not null default 'zalo',
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists lead_briefs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references projects(id) on delete cascade,
  client_name text,
  phone text,
  project_address text,
  tower_code text,
  unit_code text,
  area_m2 numeric,
  handover_status text not null default 'unknown',
  style_intent text,
  budget_range text,
  move_in_date text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists intake_artifacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  artifact_type text not null check (artifact_type in ('chat', 'floorplan')),
  raw_text text,
  raw_urls jsonb not null default '[]'::jsonb,
  parsed_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists style_presets (
  id uuid primary key default gen_random_uuid(),
  name_vi text not null,
  description_vi text,
  prompt_template text not null,
  prompt_version text not null default 'v1',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists style_profiles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references projects(id) on delete cascade,
  preset_id uuid references style_presets(id),
  reference_image_urls jsonb not null default '[]'::jsonb,
  free_text_edits text not null default '',
  negative_constraints text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists room_scenarios (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  room_type text not null check (room_type in ('living', 'kitchen', 'master_bedroom', 'small_bedroom')),
  prompt_version text not null,
  render_urls jsonb not null default '[]'::jsonb,
  selected_render_url text,
  cache_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_room_scenarios_project_room_cache on room_scenarios (project_id, room_type, cache_key);

create table if not exists pricebook_items (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label_vi text not null,
  item_type text not null check (item_type in ('tier_rate', 'addon')),
  package_tier text,
  price_value numeric not null check (price_value >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists quote_estimates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  area_m2 numeric not null,
  package_tier text not null,
  room_add_ons jsonb not null default '[]'::jsonb,
  subtotal numeric not null,
  exclusions jsonb not null default '[]'::jsonb,
  range_min numeric not null,
  range_max numeric not null,
  disclaimer_vi text not null,
  created_at timestamptz not null default now()
);

create table if not exists proposal_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  pdf_url text not null,
  image_urls jsonb not null default '[]'::jsonb,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists generation_jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  job_type text not null check (job_type in ('chat_parse', 'floorplan_parse', 'scenario_generation', 'quote_generation', 'proposal_generation')),
  status text not null check (status in ('queued', 'processing', 'completed', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  attempts integer not null default 0,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists prompt_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null,
  version text not null,
  template_vi text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (template_key, version)
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete set null,
  action_type text not null,
  actor_type text not null check (actor_type in ('system', 'user')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create trigger trg_users_updated_at before update on users for each row execute function set_updated_at();
create trigger trg_projects_updated_at before update on projects for each row execute function set_updated_at();
create trigger trg_lead_briefs_updated_at before update on lead_briefs for each row execute function set_updated_at();
create trigger trg_style_presets_updated_at before update on style_presets for each row execute function set_updated_at();
create trigger trg_style_profiles_updated_at before update on style_profiles for each row execute function set_updated_at();
create trigger trg_pricebook_items_updated_at before update on pricebook_items for each row execute function set_updated_at();
create trigger trg_generation_jobs_updated_at before update on generation_jobs for each row execute function set_updated_at();

alter table users enable row level security;
alter table projects enable row level security;
alter table lead_briefs enable row level security;
alter table intake_artifacts enable row level security;
alter table style_presets enable row level security;
alter table style_profiles enable row level security;
alter table room_scenarios enable row level security;
alter table pricebook_items enable row level security;
alter table quote_estimates enable row level security;
alter table proposal_documents enable row level security;
alter table generation_jobs enable row level security;
alter table prompt_templates enable row level security;
alter table audit_logs enable row level security;

do $$
declare
  table_name text;
  table_list text[] := array[
    'users',
    'projects',
    'lead_briefs',
    'intake_artifacts',
    'style_presets',
    'style_profiles',
    'room_scenarios',
    'pricebook_items',
    'quote_estimates',
    'proposal_documents',
    'generation_jobs',
    'prompt_templates',
    'audit_logs'
  ];
begin
  foreach table_name in array table_list loop
    execute format('drop policy if exists "authenticated_all_%s" on %I', table_name, table_name);
    execute format('create policy "authenticated_all_%s" on %I for all to authenticated using (true) with check (true)', table_name, table_name);
  end loop;
end $$;

insert into storage.buckets (id, name, public)
values ('ai-home-assets', 'ai-home-assets', false)
on conflict (id) do nothing;

drop policy if exists "storage_read_assets" on storage.objects;
drop policy if exists "storage_write_assets" on storage.objects;

create policy "storage_read_assets"
on storage.objects
for select
to authenticated
using (bucket_id = 'ai-home-assets');

create policy "storage_write_assets"
on storage.objects
for all
to authenticated
using (bucket_id = 'ai-home-assets')
with check (bucket_id = 'ai-home-assets');

insert into style_presets (name_vi, description_vi, prompt_template, prompt_version, active)
values
  (
    'Modern toi gian',
    'Goi hien dai toi gian, sach se, trung tinh',
    'Phong cach modern toi gian, duong net gon, mau trung tinh, toi uu cong nang cho can ho Viet Nam.',
    'v1',
    true
  ),
  (
    'Japandi am ap',
    'Ket hop Nhat Ban + Bac Au, nhieu chat lieu go sang',
    'Phong cach japandi am ap, vat lieu go sang, bo cuc thong thoang, toi uu luu tru cho gia dinh tre.',
    'v1',
    true
  ),
  (
    'Luxury nhe',
    'Phong cach cao cap, mau dam nhat quan, vat lieu nhan nham',
    'Phong cach luxury nhe, an toan thi cong, dung diem nhan den va vat lieu op trang tri co kiem soat.',
    'v1',
    true
  )
on conflict do nothing;

insert into pricebook_items (code, label_vi, item_type, package_tier, price_value, metadata)
values
  ('basic', 'Goi Basic', 'tier_rate', 'basic', 2800000, '{}'),
  ('standard', 'Goi Standard', 'tier_rate', 'standard', 3300000, '{}'),
  ('premium', 'Goi Premium', 'tier_rate', 'premium', 4200000, '{}'),
  ('curtain', 'Rem cua', 'addon', null, 15000000, '{}'),
  ('island-kitchen', 'Dao bep', 'addon', null, 12000000, '{}'),
  ('glass-partition', 'Vach kinh ngan', 'addon', null, 10000000, '{}')
on conflict (code) do update
set
  label_vi = excluded.label_vi,
  item_type = excluded.item_type,
  package_tier = excluded.package_tier,
  price_value = excluded.price_value,
  metadata = excluded.metadata,
  updated_at = now();
