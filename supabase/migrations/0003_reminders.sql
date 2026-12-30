-- When to remind, and which devices to tell. Sending happens in functions/send-reminders.

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users on delete cascade,
  -- Only the push services browsers use, so nobody can point Memo's server at another address.
  endpoint text not null unique constraint known_push_service check (
    length(endpoint) <= 2000 and
    endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'
  ),
  p256dh text not null check (length(p256dh) <= 500),
  auth text not null check (length(auth) <= 500),
  user_agent text not null default '',
  created_at timestamptz not null default now()
);
create index on public.devices (owner);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users on delete cascade,
  -- Null for the test reminder from Settings.
  task_id uuid references public.tasks on delete cascade,
  fire_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'skipped', 'failed')),
  attempts int not null default 0,
  next_try timestamptz,
  created_at timestamptz not null,
  unique (task_id, fire_at)
);
create index on public.reminders (fire_at) where status = 'pending';
create index on public.reminders (owner);

create table public.deliveries (
  reminder_id uuid not null references public.reminders on delete cascade,
  device_id uuid not null references public.devices on delete cascade,
  owner uuid not null references auth.users on delete cascade,
  sent_at timestamptz not null,
  primary key (reminder_id, device_id)
);

alter table public.devices enable row level security;
alter table public.reminders enable row level security;
alter table public.deliveries enable row level security;
revoke all on public.devices, public.reminders, public.deliveries from anon, authenticated;
grant all on public.devices, public.reminders, public.deliveries to service_role;

-- Tests replace this to set the clock.
create function private.memo_now() returns timestamptz
language sql stable set search_path = '' as $$ select now() $$;

-- Lines up a task's reminders again from its current state. A time counts only if it comes
-- after p_since, the moment the person made the change.
create function private.refresh_reminders(p_task uuid, p_since timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  t record;
  v_wanted timestamptz[] := '{}';
  v_due timestamptz;
begin
  select k.*, p.owner as place_owner,
         coalesce(k.reminders, s.reminders, p.reminders,
                  c.reminder_defaults->(case p.kind when 'semester' then 'semester' else 'other' end)) as rules,
         coalesce(c.home_tz, 'UTC') as home_tz,
         k.completed_at is null and k.deleted_at is null and p.deleted_at is null and p.archived_at is null
           and s.deleted_at is null as live
    into t
    from public.tasks k
    join public.places p on p.id = k.place_id
    left join public.sections s on s.id = k.section_id
    join public.settings c on c.id = k.owner
   where k.id = p_task;
  if not found then return; end if;

  if t.live then
    -- An untimed task is due until its day ends.
    v_due := case when t.due_time is not null then (t.due_date + t.due_time::time) at time zone t.due_tz
                  else (t.due_date + 1)::timestamp at time zone t.home_tz end;
    select coalesce(array_agg(distinct w.fire_at), '{}') into v_wanted
    from (
      select case r->>'type'
        when 'evening_before' then (t.due_date - 1 + (r->>'at')::time) at time zone t.home_tz
        when 'before' then case when t.due_time is not null then v_due - make_interval(mins => (r->>'minutes')::int) end
        when 'at' then (r->>'at')::timestamp at time zone t.home_tz
      end as fire_at
      from jsonb_array_elements(t.rules) r
    ) w
    where w.fire_at is not null;
  end if;

  delete from public.reminders where task_id = p_task and status = 'pending' and fire_at <> all (v_wanted);
  insert into public.reminders (owner, task_id, fire_at, created_at)
  select t.owner, p_task, w, private.memo_now()
  from unnest(v_wanted) w
  where w > p_since and (w > private.memo_now() or v_due is null or v_due > private.memo_now())
  on conflict (task_id, fire_at) do nothing;
end $$;

create or replace function private.after_ops(p_owner uuid, p_ops jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  v_now timestamptz := private.memo_now();
  v_all boolean;
  r record;
begin
  -- A new default or home zone reaches every open task.
  v_all := exists (
    select 1 from jsonb_array_elements(p_ops) o
    where o->>'table' = 'settings' and (o->'patch' ? 'reminder_defaults' or o->'patch' ? 'home_tz')
  );
  for r in
    select k.id, min(x.since) as since
    from (
      -- Tasks that changed. The device's clock is trusted only within the last week.
      select (o->>'row_id')::uuid as task, null::uuid as place, null::uuid as section,
             greatest(v_now - interval '7 days', least(v_now, (o->>'at')::timestamptz)) as since
      from jsonb_array_elements(p_ops) o where o->>'table' = 'tasks'
      union all
      select null, (o->>'row_id')::uuid, null, v_now from jsonb_array_elements(p_ops) o
      where o->>'table' = 'places' and o->'patch' ?| array['reminders', 'archived_at', 'deleted_at']
      union all
      select null, null, (o->>'row_id')::uuid, v_now from jsonb_array_elements(p_ops) o
      where o->>'table' = 'sections' and o->'patch' ?| array['reminders', 'deleted_at']
      union all
      select null, null, null, v_now where v_all
    ) x
    join public.tasks k on k.owner = p_owner and (
      k.id = x.task
      or (x.task is null and k.completed_at is null and k.deleted_at is null
          and (k.place_id = x.place or k.section_id = x.section or (x.place is null and x.section is null)))
    )
    group by k.id
  loop
    perform private.refresh_reminders(r.id, r.since);
  end loop;
end $$;

create function public.register_device(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  -- A shared computer now belongs to whoever signed in last.
  delete from public.devices where endpoint = p_endpoint and owner <> auth.uid();
  insert into public.devices (owner, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent
  returning id into v_id;
  return v_id;
end $$;

create function public.remove_device(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.devices where endpoint = p_endpoint and owner = auth.uid()
$$;

revoke all on all functions in schema public from public, anon;
grant execute on function public.register_device(text, text, text, text), public.remove_device(text) to authenticated;
