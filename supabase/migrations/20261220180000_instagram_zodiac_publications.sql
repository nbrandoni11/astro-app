-- Draft only. Apply after explicit production approval.
create table if not exists public.instagram_zodiac_publications (
  content_date date primary key references public.instagram_daily_content(content_date),
  status text not null default 'pending' check (status in ('pending','preparing','publishing','published','retry','uncertain','failed')),
  assets_status text not null default 'pending' check (assets_status in ('pending','rendering','ready','failed')),
  assets_claim_token uuid,
  assets_claimed_at timestamptz,
  claim_token uuid,
  claimed_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz,
  container_id text,
  media_id text,
  last_error text,
  updated_at timestamptz not null default now()
);
alter table public.instagram_zodiac_publications enable row level security;
revoke all on public.instagram_zodiac_publications from anon, authenticated;
