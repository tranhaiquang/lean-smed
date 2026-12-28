-- Chạy một lần trong SQL Editor sau schema.sql. Chỉ máy chủ được đọc thiết bị.
begin;
create table if not exists public.smed_push_devices (
  id uuid primary key default gen_random_uuid(),
  endpoint text unique not null,
  keys jsonb not null,
  user_id text not null
);
create table if not exists public.smed_push_jobs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid references public.smed_push_devices on delete cascade not null,
  co_id text not null,
  planned_start bigint not null,
  retry_at timestamptz not null,
  unique(device_id, co_id, planned_start)
);
alter table public.smed_push_devices enable row level security;
alter table public.smed_push_jobs enable row level security;
revoke all on public.smed_push_devices, public.smed_push_jobs from public, anon, authenticated;
grant select,insert,update,delete on public.smed_push_devices, public.smed_push_jobs to service_role;
grant select on public.smed_users, public.smed_config, public.smed_changeovers, public.smed_co_items to service_role;

-- Giới hạn riêng cho đăng ký thiết bị; không khóa đăng nhập vào ứng dụng.
create table if not exists public.smed_push_attempts (
  user_id text primary key,
  started_at timestamptz not null,
  attempts integer not null
);
alter table public.smed_push_attempts enable row level security;
revoke all on public.smed_push_attempts from public, anon, authenticated;
grant select,insert,update on public.smed_push_attempts to service_role;
create or replace function public.smed_push_enrollment(p_user text)
returns text language sql set search_path = public, pg_temp as $$
  with allowed as (
    insert into smed_push_attempts as a(user_id,started_at,attempts)
    select p_user,now(),1 where exists(select from smed_users where id=p_user and active is not false)
    on conflict (user_id) do update set
      started_at=case when a.started_at<=now()-interval '10 minutes' then now() else a.started_at end,
      attempts=case when a.started_at<=now()-interval '10 minutes' then 1 else a.attempts+1 end
    where a.attempts<5 or a.started_at<=now()-interval '10 minutes'
    returning user_id
  )
  select u.pin_hash from smed_users u join allowed on u.id=allowed.user_id
  where u.active is not false order by u.ord limit 1;
$$;
revoke all on function public.smed_push_enrollment(text) from public, anon, authenticated;
grant execute on function public.smed_push_enrollment(text) to service_role;

-- Tính lại người nhận và lịch cả khi điện thoại vừa có mạng trở lại.
create or replace view public.smed_push_due with (security_invoker=true) as
select distinct d.id device_id, c.id co_id, c.planned_start::bigint planned_start, c.line_id
from public.smed_changeovers c
join public.smed_config cfg on cfg.id='config'
join public.smed_users u on u.active is not false
join public.smed_push_devices d on d.user_id=u.id
where c.status in ('Planned','Preparing','Ready')
  and (cfg.data #>> array['coNotifications',u.id]) is distinct from 'false'
  and c.planned_start > extract(epoch from now())*1000
  and c.planned_start <= extract(epoch from now())*1000 + 60000 * coalesce(
    (cfg.data #>> array['alerts','byLine',c.line_id,'prepWarnMin'])::numeric,
    (cfg.data #>> array['alerts',c.line_id,'prepWarnMin'])::numeric,
    (cfg.data #>> '{alerts,default,prepWarnMin}')::numeric,
    (cfg.data #>> '{alerts,prepWarnMin}')::numeric,30)
  and (u.role='admin' or u.data->'lines' is null or u.data->'lines' ?| array['*',c.line_id])
  and (c.data->>'owner'=u.id
    or exists (select from jsonb_each_text(nullif(c.data->'assigned','null')) a where a.value=u.id)
    or exists (select from public.smed_co_items i where i.co_id=c.id and i.kind='checklist'
      and i.data->>'ownerUser'=u.id and i.data->>'deleted' is distinct from 'true'));
revoke all on public.smed_push_due from public, anon, authenticated;
grant select on public.smed_push_due to service_role;

create or replace function public.smed_claim_push()
returns table(job uuid, device uuid, endpoint text, keys jsonb, planned_start bigint)
language plpgsql set search_path = public, pg_temp as $$
begin
  delete from smed_push_jobs j where j.planned_start <= extract(epoch from now())*1000;
  return query
  with claimed as (
    insert into smed_push_jobs as j(device_id,co_id,planned_start,retry_at)
    select v.device_id,v.co_id,v.planned_start,now()+interval '2 minutes'
    from smed_push_due v
    left join smed_push_jobs old using(device_id,co_id,planned_start)
    where old.id is null or old.retry_at<=now()
    order by v.planned_start,v.device_id,v.co_id limit 100
    on conflict on constraint smed_push_jobs_device_id_co_id_planned_start_key
    do update set retry_at=excluded.retry_at where j.retry_at<=now()
    returning j.*
  )
  select c.id,d.id,d.endpoint,d.keys,c.planned_start
  from claimed c join smed_push_devices d on d.id=c.device_id;
end $$;
revoke all on function public.smed_claim_push() from public, anon, authenticated;
grant execute on function public.smed_claim_push() to service_role;
commit;
