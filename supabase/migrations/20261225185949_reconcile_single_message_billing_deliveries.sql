create or replace function public.expire_subscription_access() returns void language sql security invoker set search_path=pg_catalog,public as $$
 update public.users set subscription_status='paused',subscription_paused_at=coalesce(subscription_paused_at,now())
 where subscription_status='active' and (subscription_grace_until is null or subscription_grace_until<=now());
 update public.billing_delivery_jobs set status='error',last_error='Worker interrupted; reconcile before retry'
 where status='processing' and claimed_at<now()-interval '15 minutes';
 -- The authenticated delivery callback knows whether this reading needs one or two receipts.
 update public.billing_delivery_jobs j set status='delivered' from public.daily_horoscopes h
 where j.horoscope_id=h.id and j.status='submitted' and h.send_status='delivered';
 update public.billing_delivery_jobs j set status='error',last_error='WhatsApp delivery failed' from public.daily_horoscopes h
 where j.horoscope_id=h.id and j.status='submitted' and (h.twilio_status_1 in ('failed','undelivered') or h.twilio_status_2 in ('failed','undelivered'));
$$;
revoke all on function public.expire_subscription_access() from public,anon,authenticated;
grant execute on function public.expire_subscription_access() to service_role;