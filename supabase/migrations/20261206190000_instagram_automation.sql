-- Not applied automatically. All access is server-side through the service role.
create table if not exists public.instagram_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  publish_time time not null default '09:00:00',
  timezone text not null default 'America/Argentina/Buenos_Aires',
  connection_status text not null default 'unknown' check (connection_status in ('unknown','valid','invalid','unverified')),
  connection_checked_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.instagram_settings (id) values (true) on conflict do nothing;

create table if not exists public.instagram_connection (
  id boolean primary key default true check (id),
  account_id text not null,
  encrypted_token text not null,
  token_expires_at timestamptz,
  business_id text,
  configuration_id text,
  token_issued_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.instagram_daily_content (
  content_date date primary key,
  status text not null default 'pending' check (status in ('pending','generating','ready','failed')),
  claim_token uuid,
  claimed_at timestamptz,
  horoscope jsonb,
  caption_override text,
  assets_status text not null default 'pending' check (assets_status in ('pending','rendering','ready','failed')),
  assets_claim_token uuid,
  assets_claimed_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

create table if not exists public.instagram_publications (
  content_date date primary key references public.instagram_daily_content(content_date),
  status text not null default 'pending' check (status in ('pending','preparing','publishing','published','retry','uncertain','failed')),
  claim_token uuid,
  claimed_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz,
  container_id text,
  media_id text,
  last_error text,
  updated_at timestamptz not null default now()
);

alter table public.instagram_settings enable row level security;
alter table public.instagram_connection enable row level security;
alter table public.instagram_daily_content enable row level security;
alter table public.instagram_publications enable row level security;
revoke all on public.instagram_settings, public.instagram_connection, public.instagram_daily_content, public.instagram_publications from anon, authenticated;

-- Signed URLs are issued by the server only. Never make this bucket public.
insert into storage.buckets (id, name, public)
values ('instagram-carousel', 'instagram-carousel', false)
on conflict (id) do nothing;
