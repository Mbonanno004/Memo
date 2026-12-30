-- Tables, and who may see them. People read only their own rows and write nothing
-- directly: every change goes through apply_ops in 0002.

create schema private;

create function private.is_time_zone(p_tz text) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  perform now() at time zone p_tz;
  return p_tz !~ '^[+-]?\d';
exception when others then
  return false;
end $$;

-- Mirrors ReminderRule in src/domain/types.ts.
create function private.valid_rules(p_rules jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare r jsonb;
begin
  if p_rules is null then return true; end if;
  if jsonb_typeof(p_rules) <> 'array' or jsonb_array_length(p_rules) > 10 then return false; end if;
  for r in select * from jsonb_array_elements(p_rules) loop
    if not coalesce(case r->>'type'
      when 'evening_before' then r->>'at' ~ '^([01]\d|2[0-3]):[0-5]\d$'
      when 'before' then jsonb_typeof(r->'minutes') = 'number' and (r->>'minutes')::numeric between 0 and 40320
        and (r->>'minutes')::numeric = trunc((r->>'minutes')::numeric)
      when 'at' then r->>'at' ~ '^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$' and (r->>'at')::timestamp is not null
    end, false) then return false; end if;
  end loop;
  return true;
exception when others then
  return false;
end $$;

create table public.owner_revs (
  owner uuid primary key references auth.users on delete cascade,
  rev bigint not null default 0
);

create table public.places (
  id uuid primary key,
  owner uuid not null references auth.users on delete cascade,
  rev bigint not null,
  seen jsonb not null default '{}',
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  kind text not null constraint known_kind check (kind in ('semester', 'board', 'list')),
  is_inbox boolean not null default false,
  name text not null constraint name_length check (length(btrim(name)) between 1 and 200),
  start_date date,
  end_date date,
  archived_at timestamptz,
  position double precision not null default 0,
  reminders jsonb constraint valid_reminders check (private.valid_rules(reminders)),
  constraint dates_in_order check (end_date >= start_date),
  constraint inbox_stays check (not is_inbox or (deleted_at is null and archived_at is null))
);
create unique index one_inbox on public.places (owner) where is_inbox;
create index on public.places (owner, rev);

create table public.sections (
  id uuid primary key,
  owner uuid not null references auth.users on delete cascade,
  rev bigint not null,
  seen jsonb not null default '{}',
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  place_id uuid not null references public.places on delete cascade,
  name text not null constraint name_length check (length(btrim(name)) between 1 and 200),
  color text not null constraint known_color check (color in ('blue', 'teal', 'orange', 'purple', 'gold')),
  position double precision not null default 0,
  reminders jsonb constraint valid_reminders check (private.valid_rules(reminders))
);
create index on public.sections (owner, rev);
create index on public.sections (place_id);

create table public.tasks (
  id uuid primary key,
  owner uuid not null references auth.users on delete cascade,
  rev bigint not null,
  seen jsonb not null default '{}',
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  place_id uuid not null references public.places on delete cascade,
  section_id uuid references public.sections on delete cascade,
  title text not null constraint title_length check (length(btrim(title)) between 1 and 500),
  notes text not null default '' constraint notes_length check (length(notes) <= 50000),
  due_date date,
  due_time text constraint valid_time check (due_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  due_tz text constraint valid_time_zone check (private.is_time_zone(due_tz)),
  completed_at timestamptz,
  position double precision not null default 0,
  reminders jsonb constraint valid_reminders check (private.valid_rules(reminders)),
  constraint time_needs_date check (due_time is null or (due_date is not null and due_tz is not null))
);
create index on public.tasks (owner, rev);
create index on public.tasks (place_id);
create index on public.tasks (section_id);

create table public.settings (
  id uuid primary key references auth.users on delete cascade,
  owner uuid not null references auth.users on delete cascade constraint own_settings check (owner = id),
  rev bigint not null,
  seen jsonb not null default '{}',
  created_at timestamptz not null default now(),
  deleted_at timestamptz constraint settings_stay check (deleted_at is null),
  pins jsonb not null constraint one_to_five_pins
    check (jsonb_typeof(pins) = 'array' and jsonb_array_length(pins) between 1 and 5),
  opening jsonb,
  week_start smallint not null default 1 constraint known_week_start check (week_start in (0, 1)),
  home_tz text constraint valid_time_zone check (private.is_time_zone(home_tz)),
  reminder_defaults jsonb not null
    default '{"semester":[{"type":"evening_before","at":"18:00"},{"type":"before","minutes":60}],"other":[]}'
    constraint valid_defaults check (
      reminder_defaults ? 'semester' and reminder_defaults ? 'other'
      and jsonb_typeof(reminder_defaults->'semester') = 'array' and jsonb_typeof(reminder_defaults->'other') = 'array'
      and private.valid_rules(reminder_defaults->'semester') and private.valid_rules(reminder_defaults->'other')
    )
);

-- Replaced values, so an edit lost to a newer one can be brought back.
create table public.task_history (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users on delete cascade,
  task_id uuid not null references public.tasks on delete cascade,
  field text not null,
  old_value jsonb,
  new_value jsonb,
  op_id uuid not null,
  at timestamptz not null default now()
);
create index on public.task_history (task_id, at);

create table public.applied_ops (
  owner uuid not null references auth.users on delete cascade,
  op_id uuid not null,
  result jsonb not null,
  at timestamptz not null default now(),
  primary key (owner, op_id)
);

create function private.check_section() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.section_id is not null and not exists (
    select 1 from public.sections s where s.id = new.section_id and s.place_id = new.place_id
  ) then
    raise exception 'class_not_in_place';
  end if;
  return new;
end $$;
create trigger check_section before insert or update of place_id, section_id on public.tasks
  for each row execute function private.check_section();

create function private.new_account() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_inbox uuid := gen_random_uuid();
declare v_pin jsonb := jsonb_build_object('type', 'place', 'id', v_inbox);
begin
  insert into public.owner_revs (owner, rev) values (new.id, 1);
  insert into public.places (id, owner, rev, kind, is_inbox, name) values (v_inbox, new.id, 1, 'list', true, 'Inbox');
  insert into public.settings (id, owner, rev, pins, opening) values (new.id, new.id, 1, jsonb_build_array(v_pin), v_pin);
  return new;
end $$;
create trigger new_account after insert on auth.users
  for each row execute function private.new_account();

-- Supabase grants everything to these roles by default, so start from nothing.
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;
grant all on all tables in schema public to service_role;

alter table public.owner_revs enable row level security;
alter table public.places enable row level security;
alter table public.sections enable row level security;
alter table public.tasks enable row level security;
alter table public.settings enable row level security;
alter table public.task_history enable row level security;
alter table public.applied_ops enable row level security;

create policy own_rows on public.owner_revs for select to authenticated using (owner = (select auth.uid()));
create policy own_rows on public.places for select to authenticated using (owner = (select auth.uid()));
create policy own_rows on public.sections for select to authenticated using (owner = (select auth.uid()));
create policy own_rows on public.tasks for select to authenticated using (owner = (select auth.uid()));
create policy own_rows on public.settings for select to authenticated using (owner = (select auth.uid()));
create policy own_rows on public.task_history for select to authenticated using (owner = (select auth.uid()));

grant select on public.owner_revs, public.places, public.sections, public.tasks, public.settings, public.task_history
  to authenticated;
