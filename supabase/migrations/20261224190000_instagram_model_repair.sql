alter table public.instagram_daily_content
  add column if not exists model_repair jsonb;
