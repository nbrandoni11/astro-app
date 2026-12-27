create table public.mp_checkout_plans (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.users(id),
 plan_id text unique,
 subscription_id text unique,
 init_point text,
 state text not null default 'creating' check (state in ('creating','open','bound','retired')),
 created_at timestamptz not null default now()
);
create index mp_checkout_plans_user_idx on public.mp_checkout_plans(user_id);
create unique index mp_checkout_plans_one_open on public.mp_checkout_plans(user_id) where state in ('creating','open');
alter table public.mp_checkout_plans enable row level security;
revoke all on public.mp_checkout_plans from public,anon,authenticated;
grant all on public.mp_checkout_plans to service_role;

create function public.reserve_mp_checkout_plan(p_user_id uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r public.mp_checkout_plans;
begin
 perform 1 from public.users where id=p_user_id for update;
 if not found then raise exception 'Account not found'; end if;
 select * into r from public.mp_checkout_plans where user_id=p_user_id and state in ('creating','open') for update;
 if found and r.state='creating' and r.created_at < now()-interval '5 minutes' then
   update public.mp_checkout_plans set state='retired' where id=r.id;
   r:=null;
 end if;
 if r.id is null then
   insert into public.mp_checkout_plans(user_id) values(p_user_id) returning * into r;
 end if;
 return to_jsonb(r);
end $$;
revoke all on function public.reserve_mp_checkout_plan(uuid) from public,anon,authenticated;
grant execute on function public.reserve_mp_checkout_plan(uuid) to service_role;

create function public.bind_mp_checkout_subscription(p_plan_id text,p_subscription_id text,p_status text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare r public.mp_checkout_plans; u public.users;
begin
 select * into r from public.mp_checkout_plans where plan_id=p_plan_id;
 if not found then return false; end if;
 select * into u from public.users where id=r.user_id for update;
 select * into r from public.mp_checkout_plans where plan_id=p_plan_id for update;
 if r.state='retired' or (r.subscription_id is not null and r.subscription_id<>p_subscription_id) then return false; end if;
 if u.mercadopago_subscription_id is distinct from p_subscription_id then
   if u.mercadopago_subscription_id is not null and coalesce(u.mercadopago_subscription_status,'') not in ('cancelled','canceled') then return false; end if;
   if u.owner_access or (u.subscription_paid_until is not null and u.subscription_paid_until>now()) then return false; end if;
 end if;
 if p_status not in ('authorized','paused','cancelled','canceled') then return false; end if;
 update public.mp_checkout_plans set subscription_id=p_subscription_id,state='bound' where id=r.id;
 update public.users set mercadopago_subscription_id=p_subscription_id,mercadopago_subscription_status=p_status
 where id=u.id;
 return true;
end $$;
revoke all on function public.bind_mp_checkout_subscription(text,text,text) from public,anon,authenticated;
grant execute on function public.bind_mp_checkout_subscription(text,text,text) to service_role;
