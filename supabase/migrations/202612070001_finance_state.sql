-- MYFINANCE cloud v1: one isolated JSON document per authenticated user.
create table public.finance_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision between 0 and 9007199254740991),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.finance_state enable row level security;
create policy "finance state owner read"
  on public.finance_state for select to authenticated
  using ((select auth.uid()) = user_id);

-- Clients may read their own document, but only the RPC can write it.
revoke all on table public.finance_state from public, anon, authenticated;
grant select on table public.finance_state to authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.valid_iso_date(p_value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_value is null or p_value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
  return pg_catalog.to_char(p_value::date, 'YYYY-MM-DD') = p_value;
exception when others then
  return false;
end;
$$;
revoke all on function private.valid_iso_date(text) from public, anon, authenticated;

create or replace function private.valid_finance_payload(p_payload jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  item jsonb;
  field_name text;
  required_arrays text[] := array['accounts','transactions','plans','debts','funds','recurringPayments','recurringOccurrences'];
  amount_fields text[] := array['emergencyGoal','emergencyBalance','budget','investmentValue','investmentPaid'];
begin
  if p_payload is null or jsonb_typeof(p_payload) IS DISTINCT FROM 'object' then return false; end if;
  if octet_length(p_payload::text) > 5242880 then return false; end if;
  if p_payload ?| array['user_id','owner_id','userId','ownerId'] then return false; end if;
  if jsonb_typeof(p_payload->'settings') IS DISTINCT FROM 'object'
     or jsonb_typeof(p_payload->'categoryBudgets') IS DISTINCT FROM 'object' then return false; end if;
  foreach field_name in array required_arrays loop
    if jsonb_typeof(p_payload->field_name) IS DISTINCT FROM 'array' then return false; end if;
    if jsonb_array_length(p_payload->field_name) > 100000 then return false; end if;
  end loop;
  foreach field_name in array amount_fields loop
    if jsonb_typeof(p_payload->field_name) IS DISTINCT FROM 'number' then return false; end if;
    if (p_payload->>field_name)::numeric < 0 then return false; end if;
  end loop;
  if jsonb_typeof(p_payload->'warningPercent') IS DISTINCT FROM 'number'
     or jsonb_typeof(p_payload->'financialYearStartMonth') IS DISTINCT FROM 'number'
     or jsonb_typeof(p_payload->'settings'->'payDay') IS DISTINCT FROM 'number'
     or jsonb_typeof(p_payload->'settings'->'advanceWeekends') IS DISTINCT FROM 'boolean'
     or jsonb_typeof(p_payload->'settings'->'advanceHolidays') IS DISTINCT FROM 'boolean'
     or jsonb_typeof(p_payload->'settings'->'holidays') IS DISTINCT FROM 'array'
     or jsonb_typeof(p_payload->'settings'->'overrides') IS DISTINCT FROM 'object' then return false; end if;
  if (p_payload->>'warningPercent')::numeric < 1 or (p_payload->>'warningPercent')::numeric > 100
     or trunc((p_payload->>'warningPercent')::numeric) <> (p_payload->>'warningPercent')::numeric
     or (p_payload->>'financialYearStartMonth')::numeric < 0 or (p_payload->>'financialYearStartMonth')::numeric > 11
     or trunc((p_payload->>'financialYearStartMonth')::numeric) <> (p_payload->>'financialYearStartMonth')::numeric
     or (p_payload->'settings'->>'payDay')::numeric < 1 or (p_payload->'settings'->>'payDay')::numeric > 31
     or trunc((p_payload->'settings'->>'payDay')::numeric) <> (p_payload->'settings'->>'payDay')::numeric then return false; end if;

  for item in select value from jsonb_array_elements(p_payload->'accounts') loop
    if jsonb_typeof(item) IS DISTINCT FROM 'object'
       or not (item ?& array['id','name','type','openingBalance','balance','updatedAt'])
       or jsonb_typeof(item->'id') IS DISTINCT FROM 'string' or jsonb_typeof(item->'name') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'type') IS DISTINCT FROM 'string' or jsonb_typeof(item->'updatedAt') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'openingBalance') IS DISTINCT FROM 'number' or jsonb_typeof(item->'balance') IS DISTINCT FROM 'number' then return false; end if;
    if not private.valid_iso_date(item->>'updatedAt') then return false; end if;
  end loop;
  for item in select value from jsonb_array_elements(p_payload->'transactions') loop
    if jsonb_typeof(item) IS DISTINCT FROM 'object'
       or not (item ?& array['id','description','amount','date','type','category','account','note','shared','personalShare'])
       or jsonb_typeof(item->'id') IS DISTINCT FROM 'string' or jsonb_typeof(item->'description') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'date') IS DISTINCT FROM 'string' or jsonb_typeof(item->'type') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'category') IS DISTINCT FROM 'string' or jsonb_typeof(item->'account') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'note') IS DISTINCT FROM 'string' or jsonb_typeof(item->'shared') IS DISTINCT FROM 'boolean'
       or jsonb_typeof(item->'amount') IS DISTINCT FROM 'number' or jsonb_typeof(item->'personalShare') IS DISTINCT FROM 'number' then return false; end if;
    if item->>'type' not in ('income','expense','transfer','investment','saving','debt')
       or not private.valid_iso_date(item->>'date') then return false; end if;
    if (item->>'amount')::numeric < 0 or (item->>'personalShare')::numeric < 0
       or (item->>'personalShare')::numeric > (item->>'amount')::numeric then return false; end if;
    if item ? 'toAccount' and jsonb_typeof(item->'toAccount') IS DISTINCT FROM 'string' then return false; end if;
    if item ? 'periodKey' and jsonb_typeof(item->'periodKey') IS DISTINCT FROM 'string' then return false; end if;
    if item ? 'recurring' and jsonb_typeof(item->'recurring') IS DISTINCT FROM 'string' then return false; end if;
    if item ? 'recurringPaymentId' and jsonb_typeof(item->'recurringPaymentId') IS DISTINCT FROM 'string' then return false; end if;
    if item ? 'recurringDueDate' and (jsonb_typeof(item->'recurringDueDate') IS DISTINCT FROM 'string' or not private.valid_iso_date(item->>'recurringDueDate')) then return false; end if;
    if item ? 'expectedAmount' and (jsonb_typeof(item->'expectedAmount') IS DISTINCT FROM 'number' or (item->>'expectedAmount')::numeric < 0) then return false; end if;
    if item ? 'principal' and (jsonb_typeof(item->'principal') IS DISTINCT FROM 'number' or (item->>'principal')::numeric < 0) then return false; end if;
    if item ? 'interest' and (jsonb_typeof(item->'interest') IS DISTINCT FROM 'number' or (item->>'interest')::numeric < 0) then return false; end if;
  end loop;
  for item in select value from jsonb_array_elements(p_payload->'plans') loop
    if jsonb_typeof(item) IS DISTINCT FROM 'object' or not (item ?& array['id','name','amount','frequency','nextDate','status','paid'])
       or jsonb_typeof(item->'id') IS DISTINCT FROM 'string' or jsonb_typeof(item->'name') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'amount') IS DISTINCT FROM 'number' or jsonb_typeof(item->'frequency') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'nextDate') IS DISTINCT FROM 'string' or jsonb_typeof(item->'status') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'paid') IS DISTINCT FROM 'number' then return false; end if;
    if (item->>'amount')::numeric < 0 or (item->>'paid')::numeric < 0
       or (item->>'nextDate') <> '' and not private.valid_iso_date(item->>'nextDate') then return false; end if;
  end loop;
  for item in select value from jsonb_array_elements(p_payload->'debts') loop
    if jsonb_typeof(item) IS DISTINCT FROM 'object' or not (item ?& array['id','name','initial','remaining','installment','tan','taeg','months','start'])
       or jsonb_typeof(item->'id') IS DISTINCT FROM 'string' or jsonb_typeof(item->'name') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'initial') IS DISTINCT FROM 'number' or jsonb_typeof(item->'remaining') IS DISTINCT FROM 'number'
       or jsonb_typeof(item->'installment') IS DISTINCT FROM 'number' or jsonb_typeof(item->'tan') IS DISTINCT FROM 'number'
       or jsonb_typeof(item->'taeg') IS DISTINCT FROM 'number' or jsonb_typeof(item->'months') IS DISTINCT FROM 'number'
       or jsonb_typeof(item->'start') IS DISTINCT FROM 'string' then return false; end if;
    if (item->>'initial')::numeric < 0 or (item->>'remaining')::numeric < 0
       or (item->>'installment')::numeric < 0 or (item->>'tan')::numeric < 0
       or (item->>'taeg')::numeric < 0 or (item->>'months')::numeric < 0
       or trunc((item->>'months')::numeric) <> (item->>'months')::numeric
       or (item->>'start') <> '' and not private.valid_iso_date(item->>'start') then return false; end if;
  end loop;
  for item in select value from jsonb_array_elements(p_payload->'funds') loop
    if jsonb_typeof(item) IS DISTINCT FROM 'object' or not (item ?& array['id','name','goal','balance','due'])
       or jsonb_typeof(item->'id') IS DISTINCT FROM 'string' or jsonb_typeof(item->'name') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'goal') IS DISTINCT FROM 'number' or jsonb_typeof(item->'balance') IS DISTINCT FROM 'number'
       or jsonb_typeof(item->'due') IS DISTINCT FROM 'string' then return false; end if;
    if (item->>'goal')::numeric < 0 or (item->>'balance')::numeric < 0
       or (item->>'due') <> '' and not private.valid_iso_date(item->>'due') then return false; end if;
  end loop;
  for item in select value from jsonb_array_elements(p_payload->'recurringPayments') loop
    if jsonb_typeof(item) IS DISTINCT FROM 'object' or not (item ?& array['id','description','expectedAmount','frequency','nextDue','accountId','category','reminderDaysBefore','active'])
       or jsonb_typeof(item->'id') IS DISTINCT FROM 'string' or jsonb_typeof(item->'description') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'expectedAmount') IS DISTINCT FROM 'number' or jsonb_typeof(item->'frequency') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'nextDue') IS DISTINCT FROM 'string' or jsonb_typeof(item->'accountId') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'category') IS DISTINCT FROM 'string' or jsonb_typeof(item->'reminderDaysBefore') IS DISTINCT FROM 'number'
       or jsonb_typeof(item->'active') IS DISTINCT FROM 'boolean' then return false; end if;
    if (item->>'expectedAmount')::numeric <= 0 or (item->>'frequency') not in ('weekly','monthly','quarterly','annual')
       or not private.valid_iso_date(item->>'nextDue')
       or (item->>'reminderDaysBefore')::numeric < 0 or (item->>'reminderDaysBefore')::numeric > 60
       or trunc((item->>'reminderDaysBefore')::numeric) <> (item->>'reminderDaysBefore')::numeric then return false; end if;
  end loop;
  for item in select value from jsonb_array_elements(p_payload->'recurringOccurrences') loop
    if jsonb_typeof(item) IS DISTINCT FROM 'object' or not (item ?& array['id','paymentId','dueDate','expectedAmount','status','confirmedAt'])
       or jsonb_typeof(item->'id') IS DISTINCT FROM 'string' or jsonb_typeof(item->'paymentId') IS DISTINCT FROM 'string'
       or jsonb_typeof(item->'dueDate') IS DISTINCT FROM 'string' or jsonb_typeof(item->'expectedAmount') IS DISTINCT FROM 'number'
       or jsonb_typeof(item->'status') IS DISTINCT FROM 'string' or jsonb_typeof(item->'confirmedAt') IS DISTINCT FROM 'string' then return false; end if;
    if item ? 'transactionId' and jsonb_typeof(item->'transactionId') IS DISTINCT FROM 'string' then return false; end if;
    if (item->>'expectedAmount')::numeric <= 0 or not private.valid_iso_date(item->>'dueDate')
       or not private.valid_iso_date(item->>'confirmedAt')
       or (item->>'status'='confirmed' and (jsonb_typeof(item->'actualAmount') IS DISTINCT FROM 'number' or (item->>'actualAmount')::numeric <= 0))
       or (item->>'status'='skipped' and item ? 'actualAmount')
       or (item->>'status' not in ('confirmed','skipped')) then return false; end if;
  end loop;
  for item in select value from jsonb_array_elements(p_payload->'settings'->'holidays') loop
    if jsonb_typeof(item) IS DISTINCT FROM 'string' or not private.valid_iso_date(item #>> '{}') then return false; end if;
  end loop;
  for field_name in select key from jsonb_each(p_payload->'settings'->'overrides') loop
    if not private.valid_iso_date(field_name)
       or jsonb_typeof((p_payload->'settings'->'overrides')->field_name) <> 'string'
       or not private.valid_iso_date((p_payload->'settings'->'overrides')->>field_name) then return false; end if;
  end loop;
  for field_name in select key from jsonb_each(p_payload->'categoryBudgets') loop
    if jsonb_typeof((p_payload->'categoryBudgets')->field_name) <> 'number'
       or ((p_payload->'categoryBudgets')->>field_name)::numeric < 0 then return false; end if;
  end loop;
  return true;
exception when others then
  return false;
end;
$$;
revoke all on function private.valid_finance_payload(jsonb) from public, anon, authenticated;

create or replace function public.save_finance_state(p_expected_revision bigint, p_payload jsonb)
returns table(revision bigint, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_revision bigint;
  saved_updated_at timestamptz;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;
  if p_expected_revision is null or p_expected_revision < 0
     or not private.valid_finance_payload(p_payload) then
    raise exception 'invalid_finance_state' using errcode = '22023';
  end if;

  if p_expected_revision = 0 then
    insert into public.finance_state(user_id, revision, payload, updated_at)
    values (current_user_id, 1, p_payload, pg_catalog.now())
    on conflict (user_id) do nothing
    returning public.finance_state.revision, public.finance_state.updated_at
      into saved_revision, saved_updated_at;
  else
    update public.finance_state as state
       set payload = p_payload,
           revision = state.revision + 1,
           updated_at = pg_catalog.now()
     where state.user_id = current_user_id
       and state.revision = p_expected_revision
       and state.revision < 9007199254740991
    returning state.revision, state.updated_at into saved_revision, saved_updated_at;
  end if;

  if saved_revision is null then
    raise exception 'finance_state_conflict' using errcode = '40001';
  end if;
  return query select saved_revision, saved_updated_at;
end;
$$;
revoke all on function public.save_finance_state(bigint, jsonb) from public, anon;
grant execute on function public.save_finance_state(bigint, jsonb) to authenticated;

create or replace function public.delete_my_account(p_confirmation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  auth_time bigint;
begin
  if current_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;
  if p_confirmation is distinct from 'ELIMINA MYFINANCE' then
    raise exception 'explicit_confirmation_required' using errcode = '22023';
  end if;
  if coalesce((auth.jwt()->>'auth_time') !~ '^[0-9]+$', true) then
    raise exception 'recent_authentication_required' using errcode = '42501';
  end if;
  auth_time := (auth.jwt()->>'auth_time')::bigint;
  if auth_time < floor(extract(epoch from pg_catalog.now()))::bigint - 300 then
    raise exception 'recent_authentication_required' using errcode = '42501';
  end if;

  delete from public.finance_state where user_id = current_user_id;
  delete from auth.users where id = current_user_id;
  if not found then raise exception 'account_not_found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
