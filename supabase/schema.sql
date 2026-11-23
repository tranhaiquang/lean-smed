-- =====================================================================
--  SMED ⇄ Supabase — schema QUAN HỆ (chuẩn hoá)
--
--  Ứng dụng vẫn nói chuyện với "document store" qua 4 method của Store,
--  nhưng dữ liệu được lưu trong các bảng quan hệ thật:
--    - config: 1 dòng + users, deletedUsers, config_items (mỗi item 1 dòng)
--    - changeovers: 1 dòng/CO + co_items (checklist/activities/trials/…)
--    - models/sops: 1 dòng + 1 dòng/revision
--    - kaizen: 1 dòng + 1 dòng/history entry
--    - auditlog: 1 dòng/entry (không còn gom theo tháng trong 1 JSON)
--
--  View `smed_docs` tái tạo ĐÚNG document cũ để app/tool không phải đổi;
--  INSTEAD OF trigger + 3 RPC (smed_set/smed_patch/smed_delete) tách document
--  khi ghi. Bảng `smed_events` thay thế realtime trên bảng document cũ.
--
--  Chạy: Supabase Dashboard → SQL Editor → dán toàn bộ → Run.
--  Idempotent: chạy lại nhiều lần vô hại; dữ liệu cũ tự chuyển sang bảng mới.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Nếu bản cũ còn là BẢNG smed_docs, đổi tên để dọn đường cho VIEW.
--    Dữ liệu sẽ được sao chép sang bảng mới ở mục 7.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_class
    where oid = to_regclass('public.smed_docs') and relkind = 'r'
  ) and to_regclass('public.smed_docs_legacy') is null then
    alter table public.smed_docs rename to smed_docs_legacy;
  end if;
end $$;

create table if not exists public.smed_meta (
  key   text primary key,
  value text
);

-- ---------------------------------------------------------------------
-- 1. CONFIG — tách users / deletedUsers / các danh mục dùng chung
--    Cột generated chỉ để lọc/index; `data` là nguồn thật để tái tạo doc.
-- ---------------------------------------------------------------------
create table if not exists public.smed_config (
  id            text primary key check (id = 'config'),
  data          jsonb not null default '{}'::jsonb,
  updated_at    timestamptz not null default now()
);

-- PK gồm ord: config.users là MẢNG, có thể có 2 item cùng id (dữ liệu cũ).
create table if not exists public.smed_users (
  id              text not null,
  data            jsonb not null,
  ord             integer not null default 0,
  updated_at      timestamptz not null default now(),
  code            text generated always as (data ->> 'code') stored,
  name            text generated always as (data ->> 'name') stored,
  role            text generated always as (data ->> 'role') stored,
  pin_hash        text generated always as (data ->> 'pinHash') stored,
  active          boolean generated always as ((data ->> 'active')::boolean) stored,
  must_change_pin boolean generated always as ((data ->> 'mustChangePin')::boolean) stored,
  primary key (id, ord)
);

create table if not exists public.smed_deleted_users (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- lines, shifts, machines, tooling, delayCodes, defectCodes,
-- checklistTemplate, activityLibrary, standards — mỗi item 1 dòng.
-- PK dùng ord vì MẢNG config có thể có item trùng id/code (vd. standards
-- nhiều revision cùng id). Dùng (kind,id) sẽ dỗi 21000 khi migration.
create table if not exists public.smed_config_items (
  kind       text not null,
  id         text not null,
  data       jsonb not null,
  ord        integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (kind, ord)
);

-- DB đã chạy schema trước đó vẫn còn PK cũ → đổi sang PK mới (idempotent).
alter table public.smed_users drop constraint if exists smed_users_pkey;
alter table public.smed_users add constraint smed_users_pkey primary key (id, ord);
alter table public.smed_config_items drop constraint if exists smed_config_items_pkey;
alter table public.smed_config_items add constraint smed_config_items_pkey primary key (kind, ord);

-- ---------------------------------------------------------------------
-- 2. CHANGEOVERS — document cha + 1 dòng/item cho mọi map lặp lại.
-- ---------------------------------------------------------------------
create table if not exists public.smed_changeovers (
  id            text primary key,
  data          jsonb not null,
  updated_at    timestamptz not null default now(),
  line_id       text generated always as (data ->> 'lineId') stored,
  status        text generated always as (data ->> 'status') stored,
  model_a       text generated always as (data ->> 'modelA') stored,
  model_b       text generated always as (data ->> 'modelB') stored,
  planned_start numeric generated always as ((data ->> 'plannedStart')::numeric) stored,
  created_at    numeric generated always as ((data ->> 'createdAt')::numeric) stored
);

-- kind: checklist | activities | trials | rampup | attachments | audit | approvals
create table if not exists public.smed_co_items (
  co_id      text not null references public.smed_changeovers(id) on delete cascade,
  kind       text not null,
  item_id    text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (co_id, kind, item_id)
);

-- ---------------------------------------------------------------------
-- 3. MODELS / SOPS / KAIZEN
-- ---------------------------------------------------------------------
create table if not exists public.smed_models (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  code       text generated always as (data ->> 'code') stored,
  name       text generated always as (data ->> 'name') stored,
  status     text generated always as (data ->> 'status') stored
);

create table if not exists public.smed_model_revisions (
  model_id   text not null references public.smed_models(id) on delete cascade,
  rev_key    text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (model_id, rev_key)
);

create table if not exists public.smed_sops (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  code       text generated always as (data ->> 'code') stored,
  name       text generated always as (data ->> 'name') stored,
  status     text generated always as (data ->> 'status') stored
);

create table if not exists public.smed_sop_revisions (
  sop_id     text not null references public.smed_sops(id) on delete cascade,
  rev_key    text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (sop_id, rev_key)
);

create table if not exists public.smed_kaizen (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  title      text generated always as (data ->> 'title') stored,
  status     text generated always as (data ->> 'status') stored,
  line_id    text generated always as (data ->> 'lineId') stored,
  delay_code text generated always as (data ->> 'delayCode') stored
);

create table if not exists public.smed_kaizen_history (
  kaizen_id  text not null references public.smed_kaizen(id) on delete cascade,
  item_id    text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (kaizen_id, item_id)
);

-- ---------------------------------------------------------------------
-- 4. AUDIT — mỗi hành động 1 dòng (thay vì 1 doc/tháng chứa entries{})
-- ---------------------------------------------------------------------
create table if not exists public.smed_audit_entries (
  id         text primary key,
  month      text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  at         numeric generated always as ((data ->> 'at')::numeric) stored,
  action     text generated always as (data ->> 'action') stored,
  entity     text generated always as (data ->> 'entity') stored
);

-- ---------------------------------------------------------------------
-- 5. REALTIME — 1 dòng/event, adapter đăng ký kênh này.
-- ---------------------------------------------------------------------
create table if not exists public.smed_events (
  id     bigint generated always as identity primary key,
  coll   text not null,
  doc_id text not null,
  at     timestamptz not null default now()
);

create index if not exists smed_config_items_kind_idx on public.smed_config_items (kind, ord);
create index if not exists smed_changeovers_line_status_idx on public.smed_changeovers (line_id, status);
create index if not exists smed_changeovers_planned_idx on public.smed_changeovers (planned_start desc);
create index if not exists smed_co_items_kind_idx on public.smed_co_items (co_id, kind);
create index if not exists smed_co_items_status_idx on public.smed_co_items (kind, (data ->> 'status'));
create index if not exists smed_users_role_idx on public.smed_users (role);
create index if not exists smed_audit_month_idx on public.smed_audit_entries (month);
create index if not exists smed_audit_action_idx on public.smed_audit_entries (action, at desc);
create index if not exists smed_events_at_idx on public.smed_events (at desc);

-- ---------------------------------------------------------------------
-- 6. VIEW — tái tạo đúng document mà Store/UI/tool đang dùng.
--    security_invoker: RLS của bảng con vẫn áp dụng cho người gọi.
-- ---------------------------------------------------------------------
create or replace view public.smed_docs with (security_invoker = true) as
select
  'smed'::text as coll,
  'config'::text as id,
  c.data
    || jsonb_build_object('users', coalesce(u.arr, '[]'::jsonb))
    || case when exists (select 1 from public.smed_deleted_users)
            then jsonb_build_object('deletedUsers', d.obj) else '{}'::jsonb end
    || coalesce(i.obj, '{}'::jsonb) as data,
  c.updated_at
from public.smed_config c
left join lateral (select jsonb_agg(x.data order by x.ord) as arr from public.smed_users x) u on true
left join lateral (select jsonb_object_agg(x.id, x.data) as obj from public.smed_deleted_users x) d on true
left join lateral (
  select jsonb_object_agg(g.kind, g.arr) as obj from (
    select kind, jsonb_agg(data order by ord) as arr from public.smed_config_items group by kind
  ) g
) i on true

union all

select
  'changeovers'::text, c.id,
  c.data || coalesce((
    select jsonb_object_agg(g.kind, g.obj) from (
      select kind, jsonb_object_agg(item_id, data) as obj
      from public.smed_co_items where co_id = c.id group by kind
    ) g
  ), '{}'::jsonb),
  c.updated_at
from public.smed_changeovers c

union all

select
  'models'::text, m.id,
  m.data || jsonb_build_object('revisions', coalesce((
    select jsonb_object_agg(r.rev_key, r.data) from public.smed_model_revisions r where r.model_id = m.id
  ), '{}'::jsonb)),
  m.updated_at
from public.smed_models m

union all

select
  'sops'::text, s.id,
  s.data || jsonb_build_object('revisions', coalesce((
    select jsonb_object_agg(r.rev_key, r.data) from public.smed_sop_revisions r where r.sop_id = s.id
  ), '{}'::jsonb)),
  s.updated_at
from public.smed_sops s

union all

select
  'kaizen'::text, k.id,
  k.data || jsonb_build_object('history', coalesce((
    select jsonb_object_agg(h.item_id, h.data) from public.smed_kaizen_history h where h.kaizen_id = k.id
  ), '{}'::jsonb)),
  k.updated_at
from public.smed_kaizen k

union all

select
  'auditlog'::text, a.month::text,
  jsonb_build_object('month', a.month, 'entries', coalesce((
    select jsonb_object_agg(e.id, e.data) from public.smed_audit_entries e where e.month = a.month
  ), '{}'::jsonb)),
  a.updated_at
from (
  select month, max(updated_at) as updated_at from public.smed_audit_entries group by month
) a;

-- ---------------------------------------------------------------------
-- 7. GHI — tách document vào bảng. Mọi use-case đi qua 3 RPC này.
-- ---------------------------------------------------------------------
create or replace function public.smed_jsonb_merge(base jsonb, patch jsonb)
returns jsonb language plpgsql immutable as $$
declare
  k text;
  v jsonb;
  out jsonb;
begin
  if base is null then return patch; end if;
  if patch is null then return base;  end if;
  if jsonb_typeof(base) <> 'object' or jsonb_typeof(patch) <> 'object' then return patch; end if;

  out := base;
  for k, v in select key, value from jsonb_each(patch) loop
    if jsonb_typeof(out -> k) = 'object' and jsonb_typeof(v) = 'object' then
      out := jsonb_set(out, array[k], public.smed_jsonb_merge(out -> k, v), true);
    else
      out := jsonb_set(out, array[k], v, true);
    end if;
  end loop;
  return out;
end $$;

-- Giữ lại key rỗng ({} / []) trong document cha: view chỉ nối dữ liệu từ
-- bảng con, nên nếu không có placeholder các key này sẽ BIẾN MẤT.
create or replace function public.smed_placeholder_doc(
  p_doc jsonb, p_kinds text[], p_type text, p_empty jsonb
) returns jsonb language plpgsql immutable as $$
declare
  v jsonb := p_doc;
  v_kind text;
begin
  foreach v_kind in array p_kinds loop
    if jsonb_typeof(v -> v_kind) = p_type then
      v := jsonb_set(v, array[v_kind], p_empty, false);
    end if;
  end loop;
  return v;
end $$;

create or replace function public.smed_write_doc(
  p_coll text, p_id text, p_data jsonb, p_at timestamptz default now()
) returns void language plpgsql set search_path = public as $$
declare
  v jsonb := coalesce(p_data, '{}'::jsonb);
  v_parent jsonb;
  v_kind text;
  v_kinds text[] := array['checklist','activities','trials','rampup','attachments','audit','approvals'];
  v_cfg_kinds text[] := array['lines','shifts','machines','tooling','delayCodes','defectCodes',
                              'checklistTemplate','activityLibrary','standards'];
begin
  if p_coll not in ('smed','changeovers','models','sops','kaizen','auditlog') then
    raise exception 'coll không hợp lệ: %', p_coll using errcode = '22023';
  end if;

  if p_coll = 'smed' then
    delete from public.smed_config where id = p_id;
    delete from public.smed_users;
    delete from public.smed_deleted_users;
    delete from public.smed_config_items;

    v_parent := public.smed_placeholder_doc(v, v_cfg_kinds, 'array', '[]'::jsonb);
    if jsonb_typeof(v -> 'users') = 'array' then
      v_parent := jsonb_set(v_parent, '{users}', '[]'::jsonb, false);
    end if;
    if jsonb_typeof(v -> 'deletedUsers') = 'object' then
      v_parent := jsonb_set(v_parent, '{deletedUsers}', '{}'::jsonb, false);
    end if;
    insert into public.smed_config (id, data, updated_at) values (p_id, v_parent, p_at);

    insert into public.smed_users (id, data, ord, updated_at)
    select x ->> 'id', x, (o - 1)::int, p_at
    from jsonb_array_elements(coalesce(v -> 'users', '[]'::jsonb)) with ordinality as t(x, o)
    where x ->> 'id' is not null;

    insert into public.smed_deleted_users (id, data, updated_at)
    select key, value, p_at from jsonb_each(coalesce(v -> 'deletedUsers', '{}'::jsonb))
    on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at;

    foreach v_kind in array v_cfg_kinds loop
      insert into public.smed_config_items (kind, id, data, ord, updated_at)
      select v_kind, coalesce(x ->> 'id', x ->> 'code', x ->> 'name'), x, (o - 1)::int, p_at
      from jsonb_array_elements(coalesce(v -> v_kind, '[]'::jsonb)) with ordinality as t(x, o)
      where coalesce(x ->> 'id', x ->> 'code', x ->> 'name') is not null;
    end loop;

  elsif p_coll = 'changeovers' then
    delete from public.smed_co_items where co_id = p_id;
    delete from public.smed_changeovers where id = p_id;
    v_parent := public.smed_placeholder_doc(v, v_kinds, 'object', '{}'::jsonb);
    insert into public.smed_changeovers (id, data, updated_at) values (p_id, v_parent, p_at);
    foreach v_kind in array v_kinds loop
      if jsonb_typeof(v -> v_kind) = 'object' then
        insert into public.smed_co_items (co_id, kind, item_id, data, updated_at)
        select p_id, v_kind, key, value, p_at from jsonb_each(v -> v_kind);
      end if;
    end loop;

  elsif p_coll = 'models' then
    delete from public.smed_model_revisions where model_id = p_id;
    delete from public.smed_models where id = p_id;
    insert into public.smed_models (id, data, updated_at) values (p_id, v - 'revisions', p_at);
    if jsonb_typeof(v -> 'revisions') = 'object' then
      insert into public.smed_model_revisions (model_id, rev_key, data, updated_at)
      select p_id, key, value, p_at from jsonb_each(v -> 'revisions');
    end if;

  elsif p_coll = 'sops' then
    delete from public.smed_sop_revisions where sop_id = p_id;
    delete from public.smed_sops where id = p_id;
    insert into public.smed_sops (id, data, updated_at) values (p_id, v - 'revisions', p_at);
    if jsonb_typeof(v -> 'revisions') = 'object' then
      insert into public.smed_sop_revisions (sop_id, rev_key, data, updated_at)
      select p_id, key, value, p_at from jsonb_each(v -> 'revisions');
    end if;

  elsif p_coll = 'kaizen' then
    delete from public.smed_kaizen_history where kaizen_id = p_id;
    delete from public.smed_kaizen where id = p_id;
    insert into public.smed_kaizen (id, data, updated_at) values (p_id, v - 'history', p_at);
    if jsonb_typeof(v -> 'history') = 'object' then
      insert into public.smed_kaizen_history (kaizen_id, item_id, data, updated_at)
      select p_id, key, value, p_at from jsonb_each(v -> 'history');
    end if;

  elsif p_coll = 'auditlog' then
    delete from public.smed_audit_entries where month = p_id;
    if jsonb_typeof(v -> 'entries') = 'object' then
      insert into public.smed_audit_entries (id, month, data, updated_at)
      select key, p_id, value, p_at from jsonb_each(v -> 'entries');
    end if;
  end if;
end $$;

-- Ghi đè toàn bộ document (thay cho upsert vào bảng cũ).
create or replace function public.smed_set(p_coll text, p_id text, p_data jsonb)
returns void language plpgsql set search_path = public as $$
begin
  perform public.smed_write_doc(p_coll, p_id, p_data, now());
  insert into public.smed_events (coll, doc_id) values (p_coll, p_id);
end $$;

-- Merge sâu: giữ nguyên ngữ nghĩa Store.update (auditlog.entries, checklist…).
create or replace function public.smed_patch(p_coll text, p_id text, p_patch jsonb)
returns void language plpgsql set search_path = public as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  -- Khoá theo document để 2 người cùng sửa không mất entry của nhau.
  perform pg_advisory_xact_lock(hashtext(p_coll || '/' || p_id)::bigint);
  select data into v_old from public.smed_docs where coll = p_coll and id = p_id;
  v_new := public.smed_jsonb_merge(v_old, p_patch);
  perform public.smed_write_doc(p_coll, p_id, v_new, now());
  insert into public.smed_events (coll, doc_id) values (p_coll, p_id);
end $$;

create or replace function public.smed_delete(p_coll text, p_id text)
returns void language plpgsql set search_path = public as $$
begin
  if p_coll = 'smed' then
    delete from public.smed_config where id = p_id;
    delete from public.smed_users;
    delete from public.smed_deleted_users;
    delete from public.smed_config_items;
  elsif p_coll = 'changeovers' then
    delete from public.smed_changeovers where id = p_id;
  elsif p_coll = 'models' then
    delete from public.smed_models where id = p_id;
  elsif p_coll = 'sops' then
    delete from public.smed_sops where id = p_id;
  elsif p_coll = 'kaizen' then
    delete from public.smed_kaizen where id = p_id;
  elsif p_coll = 'auditlog' then
    delete from public.smed_audit_entries where month = p_id;
  end if;
  insert into public.smed_events (coll, doc_id) values (p_coll, p_id);
end $$;

-- Tool/script cũ vẫn PATCH trực tiếp view smed_docs → vẫn hoạt động.
create or replace function public.smed_view_write() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.smed_delete(old.coll, old.id);
    return old;
  end if;
  if tg_op = 'INSERT' then
    perform public.smed_set(new.coll, new.id, new.data);
    return new;
  end if;
  if old.coll <> new.coll or old.id <> new.id then
    perform public.smed_delete(old.coll, old.id);
  end if;
  perform public.smed_set(new.coll, new.id, new.data);
  return new;
end $$;

drop trigger if exists smed_docs_write on public.smed_docs;
create trigger smed_docs_write
  instead of insert or update or delete on public.smed_docs
  for each row execute function public.smed_view_write();

-- ---------------------------------------------------------------------
-- 8. Chuyển dữ liệu từ smed_docs_legacy (chạy 1 lần, có cờ).
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  if to_regclass('public.smed_docs_legacy') is not null
     and not exists (select 1 from public.smed_meta where key = 'legacy_migrated') then
    for r in select coll, id, data, updated_at from public.smed_docs_legacy loop
      if r.coll in ('smed','changeovers','models','sops','kaizen','auditlog') then
        perform public.smed_write_doc(r.coll, r.id, r.data, r.updated_at);
      end if;
    end loop;
    insert into public.smed_meta (key, value) values ('legacy_migrated', to_char(now(), 'YYYY-MM-DD HH24:MI:SS'));
  end if;
end $$;

-- 8b. Sửa 1 lần: document đã migration trước khi có placeholder bị mất
--     key rỗng ({}/[]). Chỉ đụng document cha, KHÔNG đụng dòng dữ liệu con.
create or replace function public.smed_restore_empty_keys(
  p_coll text, p_id text, p_doc jsonb
) returns void language plpgsql set search_path = public as $$
declare
  v jsonb := p_doc;
begin
  if p_coll = 'changeovers' then
    v := public.smed_placeholder_doc(v,
      array['checklist','activities','trials','rampup','attachments','audit','approvals'],
      'object', '{}'::jsonb);
    update public.smed_changeovers set data = v where id = p_id;
  elsif p_coll = 'smed' then
    v := public.smed_placeholder_doc(v,
      array['lines','shifts','machines','tooling','delayCodes','defectCodes',
            'checklistTemplate','activityLibrary','standards'],
      'array', '[]'::jsonb);
    if jsonb_typeof(v -> 'users') = 'array' then
      v := jsonb_set(v, '{users}', '[]'::jsonb, false);
    end if;
    if jsonb_typeof(v -> 'deletedUsers') = 'object' then
      v := jsonb_set(v, '{deletedUsers}', '{}'::jsonb, false);
    end if;
    update public.smed_config set data = v where id = p_id;
  end if;
end $$;

do $$
declare
  r record;
begin
  if to_regclass('public.smed_docs_legacy') is not null
     and not exists (select 1 from public.smed_meta where key = 'empty_keys_restored_v2') then
    for r in select coll, id, data from public.smed_docs_legacy loop
      if r.coll in ('smed','changeovers') then
        perform public.smed_restore_empty_keys(r.coll, r.id, r.data);
      end if;
    end loop;
    insert into public.smed_meta (key, value) values ('empty_keys_restored_v2', to_char(now(), 'YYYY-MM-DD HH24:MI:SS'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 9. Quyền + realtime + RLS (giữ chế độ pilot: anon đọc/ghi được).
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.smed_meta, public.smed_config, public.smed_users, public.smed_deleted_users,
  public.smed_config_items, public.smed_changeovers, public.smed_co_items,
  public.smed_models, public.smed_model_revisions,
  public.smed_sops, public.smed_sop_revisions,
  public.smed_kaizen, public.smed_kaizen_history,
  public.smed_audit_entries, public.smed_events, public.smed_docs
to anon, authenticated;

grant usage, select on sequence public.smed_events_id_seq to anon, authenticated;
grant execute on function
  public.smed_jsonb_merge(jsonb, jsonb),
  public.smed_placeholder_doc(jsonb, text[], text, jsonb),
  public.smed_restore_empty_keys(text, text, jsonb),
  public.smed_write_doc(text, text, jsonb, timestamptz),
  public.smed_set(text, text, jsonb),
  public.smed_patch(text, text, jsonb),
  public.smed_delete(text, text),
  public.smed_view_write()
to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'smed_meta','smed_config','smed_users','smed_deleted_users','smed_config_items',
    'smed_changeovers','smed_co_items','smed_models','smed_model_revisions',
    'smed_sops','smed_sop_revisions','smed_kaizen','smed_kaizen_history',
    'smed_audit_entries','smed_events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', 'smed_' || t || '_all', t);
    execute format('create policy %I on public.%I for all to anon, authenticated using (true) with check (true)',
                   'smed_' || t || '_all', t);
  end loop;
end $$;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'create publication supabase_realtime';
  end if;
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'smed_docs_legacy'
  ) then
    execute 'alter publication supabase_realtime drop table public.smed_docs_legacy';
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'smed_events'
  ) then
    execute 'alter publication supabase_realtime add table public.smed_events';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 10. Tự kiểm tra (supabase/verify.mjs, setup.mjs).
-- ---------------------------------------------------------------------
create or replace function public.smed_selfcheck()
returns jsonb language sql security invoker set search_path = public as $$
  select jsonb_build_object(
    'table',    to_regclass('public.smed_docs') is not null,
    'view',     (select relkind = 'v' from pg_class where oid = to_regclass('public.smed_docs')),
    'docs',     (select count(*) from public.smed_docs),
    'users',    (select count(*) from public.smed_users),
    'co_items', (select count(*) from public.smed_co_items),
    'audit',    (select count(*) from public.smed_audit_entries),
    'realtime', exists (
                  select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime'
                    and schemaname = 'public' and tablename = 'smed_events'
                ),
    'rls',      (select relrowsecurity from pg_class where oid = to_regclass('public.smed_events')),
    'policies', (select count(*) from pg_policies where schemaname = 'public' and tablename like 'smed_%'),
    'patch',    to_regprocedure('public.smed_patch(text,text,jsonb)') is not null,
    'set',      to_regprocedure('public.smed_set(text,text,jsonb)') is not null,
    'delete',   to_regprocedure('public.smed_delete(text,text)') is not null
  );
$$;

grant execute on function public.smed_selfcheck() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 11. Ví dụ query trên bảng quan hệ (không cần parse JSON trong client).
-- ---------------------------------------------------------------------
-- select line_id, status, count(*) from public.smed_changeovers group by 1,2;
-- select co_id, count(*) from public.smed_co_items where kind='checklist' group by 1;
-- select data->>'code', data->>'reason' from public.smed_config_items where kind='delayCodes';
-- select action, count(*) from public.smed_audit_entries group by 1 order by 2 desc;
-- select public.smed_selfcheck();
