-- Finance data is written only through the user's authenticated Supabase session.
create table if not exists public.finance_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.finance_state enable row level security;
create policy "finance state owner" on public.finance_state
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
revoke all on public.finance_state from anon, public;
grant select, insert, update, delete on public.finance_state to authenticated;

create table if not exists public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  expected_amount numeric(18,2) not null check (expected_amount > 0),
  frequency text not null check (frequency in ('weekly','monthly','quarterly','annual')),
  next_due date not null,
  account_id uuid not null references public.accounts(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  reminder_days_before smallint not null default 3 check (reminder_days_before between 0 and 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id,id)
);
create table if not exists public.recurring_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recurring_payment_id uuid not null,
  due_date date not null,
  expected_amount numeric(18,2) not null check (expected_amount > 0),
  actual_amount numeric(18,2) check (actual_amount > 0),
  transaction_id uuid references public.transactions(id) on delete set null,
  status text not null check (status in ('confirmed','skipped')),
  confirmed_at timestamptz not null default now(),
  unique (user_id, recurring_payment_id, due_date),
  foreign key (user_id, recurring_payment_id) references public.recurring_payments(user_id,id) on delete cascade,
  check ((status = 'confirmed' and actual_amount is not null) or (status = 'skipped' and actual_amount is null))
);
alter table public.recurring_payments enable row level security;
alter table public.recurring_occurrences enable row level security;
create policy "recurring payments owner" on public.recurring_payments
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "recurring occurrences owner" on public.recurring_occurrences
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.recurring_payments, public.recurring_occurrences from anon, public;
grant select, insert, update, delete on public.recurring_payments, public.recurring_occurrences to authenticated;
create index if not exists recurring_payments_user_due_idx on public.recurring_payments(user_id,next_due) where active;
create index if not exists recurring_occurrences_user_due_idx on public.recurring_occurrences(user_id,due_date desc);

-- Optimistic revision checks prevent silent last-write-wins data loss across devices.
create or replace function public.save_finance_state(p_expected_revision bigint, p_payload jsonb)
returns table(revision bigint, updated_at timestamptz)
language plpgsql
set search_path = ''
as $$
declare saved_revision bigint; saved_updated_at timestamptz; current_user_id uuid := auth.uid();
begin
  if current_user_id is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_finance_payload' using errcode = '22023'; end if;
  if p_expected_revision = 0 then
    insert into public.finance_state(user_id,revision,payload,updated_at)
    values(current_user_id,1,p_payload,now())
    on conflict(user_id) do nothing
    returning public.finance_state.revision,public.finance_state.updated_at into saved_revision,saved_updated_at;
  else
    update public.finance_state as state
    set payload=p_payload,revision=state.revision+1,updated_at=now()
    where state.user_id=current_user_id and state.revision=p_expected_revision
    returning state.revision,state.updated_at into saved_revision,saved_updated_at;
  end if;
  if saved_revision is null then raise exception 'finance_state_conflict' using errcode = '40001'; end if;
  return query select saved_revision,saved_updated_at;
end;
$$;
revoke all on function public.save_finance_state(bigint,jsonb) from public, anon;
grant execute on function public.save_finance_state(bigint,jsonb) to authenticated;

-- Self-service deletion: the caller can delete only the account authenticated by auth.uid().
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare current_user_id uuid := auth.uid();
begin
  if current_user_id is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  delete from auth.users where id = current_user_id;
  if not found then raise exception 'account_not_found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Protect relational references against cross-user IDs even when a client forges a UUID.
create or replace function public.assert_finance_reference_ownership()
returns trigger language plpgsql set search_path = '' as $$
declare owner_id uuid;
begin
  if tg_table_name = 'transactions' then
    if new.account_id is not null then select user_id into owner_id from public.accounts where id=new.account_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_account_reference' using errcode='23503'; end if; end if;
    if new.destination_account_id is not null then select user_id into owner_id from public.accounts where id=new.destination_account_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_destination_reference' using errcode='23503'; end if; end if;
    if new.category_id is not null then select user_id into owner_id from public.categories where id=new.category_id; if not found or (owner_id is not null and owner_id is distinct from new.user_id) then raise exception 'cross_user_category_reference' using errcode='23503'; end if; end if;
    if new.salary_period_id is not null then select user_id into owner_id from public.salary_periods where id=new.salary_period_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_period_reference' using errcode='23503'; end if; end if;
  elsif tg_table_name = 'budgets' then
    if new.category_id is not null then select user_id into owner_id from public.categories where id=new.category_id; if not found or (owner_id is not null and owner_id is distinct from new.user_id) then raise exception 'cross_user_category_reference' using errcode='23503'; end if; end if;
    if new.salary_period_id is not null then select user_id into owner_id from public.salary_periods where id=new.salary_period_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_period_reference' using errcode='23503'; end if; end if;
  elsif tg_table_name = 'savings_movements' then
    select user_id into owner_id from public.savings_goals where id=new.goal_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_goal_reference' using errcode='23503'; end if;
    if new.transaction_id is not null then select user_id into owner_id from public.transactions where id=new.transaction_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_transaction_reference' using errcode='23503'; end if; end if;
  elsif tg_table_name = 'debt_payments' then
    select user_id into owner_id from public.debts where id=new.debt_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_debt_reference' using errcode='23503'; end if;
    if new.transaction_id is not null then select user_id into owner_id from public.transactions where id=new.transaction_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_transaction_reference' using errcode='23503'; end if; end if;
  elsif tg_table_name = 'investment_transactions' then
    select user_id into owner_id from public.investment_assets where id=new.asset_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_asset_reference' using errcode='23503'; end if;
    if new.transaction_id is not null then select user_id into owner_id from public.transactions where id=new.transaction_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_transaction_reference' using errcode='23503'; end if; end if;
  elsif tg_table_name = 'investment_plans' and new.asset_id is not null then
    select user_id into owner_id from public.investment_assets where id=new.asset_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_asset_reference' using errcode='23503'; end if;
  elsif tg_table_name = 'recurring_payments' then
    select user_id into owner_id from public.accounts where id=new.account_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_account_reference' using errcode='23503'; end if;
    if new.category_id is not null then select user_id into owner_id from public.categories where id=new.category_id; if not found or (owner_id is not null and owner_id is distinct from new.user_id) then raise exception 'cross_user_category_reference' using errcode='23503'; end if; end if;
  elsif tg_table_name = 'recurring_occurrences' then
    select user_id into owner_id from public.recurring_payments where id=new.recurring_payment_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_recurring_reference' using errcode='23503'; end if;
    if new.transaction_id is not null then select user_id into owner_id from public.transactions where id=new.transaction_id; if owner_id is distinct from new.user_id then raise exception 'cross_user_transaction_reference' using errcode='23503'; end if; end if;
  end if;
  return new;
end;
$$;
create trigger transactions_owner_refs before insert or update on public.transactions for each row execute function public.assert_finance_reference_ownership();
create trigger budgets_owner_refs before insert or update on public.budgets for each row execute function public.assert_finance_reference_ownership();
create trigger savings_movements_owner_refs before insert or update on public.savings_movements for each row execute function public.assert_finance_reference_ownership();
create trigger debt_payments_owner_refs before insert or update on public.debt_payments for each row execute function public.assert_finance_reference_ownership();
create trigger investment_transactions_owner_refs before insert or update on public.investment_transactions for each row execute function public.assert_finance_reference_ownership();
create trigger investment_plans_owner_refs before insert or update on public.investment_plans for each row execute function public.assert_finance_reference_ownership();
create trigger recurring_payments_owner_refs before insert or update on public.recurring_payments for each row execute function public.assert_finance_reference_ownership();
create trigger recurring_occurrences_owner_refs before insert or update on public.recurring_occurrences for each row execute function public.assert_finance_reference_ownership();

-- Do not allow unauthenticated access to any personal-finance relations.
revoke all on public.profiles,public.accounts,public.categories,public.salary_settings,public.salary_periods,public.transactions,public.budgets,public.savings_goals,public.savings_movements,public.debts,public.debt_payments,public.investment_assets,public.investment_transactions,public.investment_plans,public.monthly_snapshots from anon,public;
grant select,insert,update,delete on public.profiles,public.accounts,public.categories,public.salary_settings,public.salary_periods,public.transactions,public.budgets,public.savings_goals,public.savings_movements,public.debts,public.debt_payments,public.investment_assets,public.investment_transactions,public.investment_plans,public.monthly_snapshots to authenticated;
