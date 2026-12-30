-- Syncing. A device sends its changes to apply_ops and reads what changed with pull_since.

-- Which fields the app may set. Fields in the second list only when a row is new.
create function private.settable(p_table text, p_new boolean) returns text[]
language sql immutable set search_path = '' as $$
  select case p_table
    when 'places' then array['name', 'start_date', 'end_date', 'archived_at', 'position', 'reminders', 'deleted_at']
    when 'sections' then array['name', 'color', 'position', 'reminders', 'deleted_at']
    when 'tasks' then array['place_id', 'section_id', 'title', 'notes', 'due_date', 'due_time', 'due_tz',
                            'completed_at', 'position', 'reminders', 'deleted_at']
    when 'settings' then array['pins', 'opening', 'week_start', 'home_tz', 'reminder_defaults']
  end
  || case when p_new then case p_table
    when 'places' then array['kind', 'created_at']
    when 'sections' then array['place_id', 'created_at']
    when 'tasks' then array['created_at']
  end end
$$;

-- Runs after a batch, with the ops that were applied. 0003 fills this in for reminders.
create function private.after_ops(p_owner uuid, p_ops jsonb) returns void
language sql set search_path = '' as $$ select $$;

create function public.apply_ops(p_device uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_rev bigint;
  v_start bigint;
  v_op jsonb;
  v_id uuid;
  v_table text;
  v_row uuid;
  v_patch jsonb;
  v_keys text[];
  v_cols text;
  v_old jsonb;
  v_exists boolean;
  v_result jsonb;
  v_status text;
  v_message text;
  v_constraint text;
  v_place uuid;
  v_section uuid;
  v_holds boolean;
  v_results jsonb := '[]';
  v_applied jsonb := '[]';
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_array_length(p_ops) > 500 then raise exception 'too many changes at once'; end if;

  -- One batch at a time for each person, so revisions commit in order and no pull skips one.
  select rev into strict v_rev from public.owner_revs where owner = me for update;
  v_start := v_rev;

  for v_op in select * from jsonb_array_elements(p_ops) loop
    v_id := (v_op->>'id')::uuid;
    select result into v_result from public.applied_ops where owner = me and op_id = v_id;
    if found then
      v_results := v_results || v_result;
      continue;
    end if;

    v_table := v_op->>'table';
    v_patch := v_op->'patch';
    v_row := null;
    v_old := null;
    v_exists := false;
    v_result := jsonb_build_object('id', v_id);
    begin
      v_row := (v_op->>'row_id')::uuid;
      if private.settable(v_table, true) is null then raise exception 'unknown_table'; end if;
      execute format('select to_jsonb(t) from public.%I t where id = $1', v_table) into v_old using v_row;
      if v_old is not null and v_old->>'owner' <> me::text then
        v_old := null;
        raise exception 'not_found';
      end if;
      v_exists := v_old is not null;

      select array_agg(k order by k) into v_keys from jsonb_object_keys(v_patch) k;
      if v_keys is null or not v_keys <@ private.settable(v_table, not v_exists) then
        raise exception 'field_not_allowed';
      end if;
      select string_agg(quote_ident(k), ', ') into v_cols from unnest(v_keys) k;

      -- Everything a row points at must belong to the same person.
      if v_patch->>'place_id' is not null
         and not exists (select 1 from public.places where id = (v_patch->>'place_id')::uuid and owner = me) then
        raise exception 'place_not_found';
      end if;

      v_status := 'ok';
      if v_exists and v_patch->>'deleted_at' is not null then
        v_holds := case v_table
          when 'places' then exists (select 1 from public.tasks where place_id = v_row and deleted_at is null)
          when 'sections' then exists (select 1 from public.tasks where section_id = v_row and deleted_at is null)
          else false end;
        if v_holds or exists (
          select 1 from jsonb_each_text(v_old->'seen') s
          where s.key <> p_device::text and s.value::bigint > coalesce((v_op->>'base_rev')::bigint, 0)
        ) then
          v_status := 'kept';
        end if;
      end if;

      v_rev := v_rev + 1;
      if v_status = 'kept' then
        execute format('update public.%I set rev = $2 where id = $1', v_table) using v_row, v_rev;
      elsif v_exists then
        if v_table = 'tasks' then
          insert into public.task_history (owner, task_id, field, old_value, new_value, op_id)
          select me, v_row, k, v_old->k, to_jsonb(n)->k, v_id
          from jsonb_populate_record((select t from public.tasks t where id = v_row), v_patch) n, unnest(v_keys) k
          where v_old->k is distinct from to_jsonb(n)->k;
        end if;
        -- Changing something that another device deleted brings it back. A new order alone does not.
        execute format(
          'update public.%1$I t set (rev, seen, %2$s) = (select $2, t.seen || $3, %2$s from jsonb_populate_record(t, $4)) %3$s where id = $1',
          v_table, v_cols,
          case when 'deleted_at' = any (v_keys) or v_keys = array['position'] or v_table = 'settings'
            then '' else ', deleted_at = null' end
        ) using v_row, v_rev, jsonb_build_object(p_device::text, v_rev), v_patch;
      else
        if v_table = 'settings' then raise exception 'not_found'; end if;
        execute format(
          'insert into public.%1$I (id, owner, rev, seen, %2$s) select $1, $2, $3, $4, %2$s from jsonb_populate_record(null::public.%1$I, $5)',
          v_table, v_cols
        ) using v_row, me, v_rev, jsonb_build_object(p_device::text, v_rev), v_patch;
      end if;

      -- A live task needs a live class and place; a live class needs a live place.
      v_place := null;
      v_section := null;
      if v_table = 'tasks' then
        select place_id, section_id into v_place, v_section from public.tasks where id = v_row and deleted_at is null;
      elsif v_table = 'sections' and v_keys <> array['position'] then
        select place_id into v_place from public.sections where id = v_row and deleted_at is null;
      end if;
      update public.sections set deleted_at = null, rev = v_rev where id = v_section and deleted_at is not null;
      update public.places set deleted_at = null, rev = v_rev where id = v_place and deleted_at is not null;

      v_result := v_result || jsonb_build_object('status', v_status);
      v_applied := v_applied || jsonb_build_array(v_op);
    exception when others then
      get stacked diagnostics v_message = message_text, v_constraint = constraint_name;
      v_result := jsonb_build_object('id', v_id, 'status', 'refused', 'reason', coalesce(nullif(v_constraint, ''), v_message));
      -- A new revision makes the next pull hand the true row back to the device.
      if v_exists then
        v_rev := v_rev + 1;
        execute format('update public.%I set rev = $2 where id = $1', v_table) using v_row, v_rev;
      end if;
    end;

    insert into public.applied_ops (owner, op_id, result) values (me, v_id, v_result);
    v_results := v_results || v_result;
  end loop;

  if v_rev > v_start then update public.owner_revs set rev = v_rev where owner = me; end if;
  perform private.after_ops(me, v_applied);
  return v_results;
end $$;

create function private.iso(p timestamptz) returns text
language sql immutable set search_path = '' as $$
  select to_char(p at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

create function private.for_app(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select p - 'owner' - 'seen' || coalesce((
    select jsonb_object_agg(k, private.iso((p->>k)::timestamptz))
    from unnest(array['created_at', 'deleted_at', 'archived_at', 'completed_at']) k where p ? k), '{}')
$$;

-- One statement, so the revision and the rows come from the same moment.
create function public.pull_since(p_rev bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'rev', r.rev,
    'places', (select coalesce(jsonb_agg(private.for_app(to_jsonb(t))), '[]') from public.places t where t.owner = r.owner and t.rev > p_rev),
    'sections', (select coalesce(jsonb_agg(private.for_app(to_jsonb(t))), '[]') from public.sections t where t.owner = r.owner and t.rev > p_rev),
    'tasks', (select coalesce(jsonb_agg(private.for_app(to_jsonb(t))), '[]') from public.tasks t where t.owner = r.owner and t.rev > p_rev),
    'settings', (select coalesce(jsonb_agg(private.for_app(to_jsonb(t))), '[]') from public.settings t where t.owner = r.owner and t.rev > p_rev)
  )
  from public.owner_revs r where r.owner = auth.uid()
$$;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.apply_ops(uuid, jsonb), public.pull_since(bigint) to authenticated;
