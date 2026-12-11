-- ============================================================================
-- PlanMate Migration 011: Razorpay Route Split Payments & Host Payout Ledger
-- ============================================================================

-- 1. Private Host Payout Accounts (never exposed on public profiles)
create table if not exists public.host_payout_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  payout_method text not null default 'upi' check (
    payout_method in ('upi', 'bank', 'razorpay_route')
  ),
  account_holder_name text not null,
  upi_id text,
  bank_account_number text,
  bank_ifsc text,
  razorpay_account_id text,
  verified boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.host_payout_accounts enable row level security;

drop policy if exists "Host payout accounts viewable by owner or admin" on public.host_payout_accounts;
create policy "Host payout accounts viewable by owner or admin"
  on public.host_payout_accounts for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Host payout accounts insertable by owner" on public.host_payout_accounts;
create policy "Host payout accounts insertable by owner"
  on public.host_payout_accounts for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Host payout accounts updatable by owner or admin" on public.host_payout_accounts;
create policy "Host payout accounts updatable by owner or admin"
  on public.host_payout_accounts for update
  to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

-- 2. Host Payout Ledger (100% of Ticket Price -> Host; Convenience Fee ONLY -> PlanMate)
create table if not exists public.host_payouts (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  participant_id uuid references public.plan_participants(id) on delete set null,
  payment_id uuid references public.payments(id) on delete set null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  attendee_id uuid references public.profiles(id) on delete set null,
  gross_amount_inr numeric(10,2) not null,
  host_payout_inr numeric(10,2) not null,
  platform_fee_inr numeric(10,2) not null,
  payout_mode text not null default 'manual_settlement' check (
    payout_mode in ('razorpay_route_auto', 'manual_settlement')
  ),
  razorpay_transfer_id text,
  settlement_status text not null default 'pending_event' check (
    settlement_status in ('pending_event', 'ready_for_payout', 'auto_routed', 'settled', 'refunded')
  ),
  settlement_reference text,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_host_payouts_host_status
  on public.host_payouts (host_id, settlement_status, created_at desc);
create index if not exists idx_host_payouts_plan_id
  on public.host_payouts (plan_id);
create unique index if not exists idx_host_payouts_payment_unique
  on public.host_payouts (payment_id)
  where payment_id is not null;

alter table public.host_payouts enable row level security;

drop policy if exists "Host payouts viewable by host or admin" on public.host_payouts;
create policy "Host payouts viewable by host or admin"
  on public.host_payouts for select
  to authenticated
  using (host_id = auth.uid() or public.is_admin());

drop policy if exists "Admins can update host payouts" on public.host_payouts;
create policy "Admins can update host payouts"
  on public.host_payouts for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Track payout mode on payments for transparent order reconciliation
alter table public.payments
  add column if not exists payout_mode text not null default 'manual_settlement';

-- 3. Helper RPC to check if host has saved payout details without exposing sensitive fields
create or replace function public.has_host_payout_account(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.host_payout_accounts
    where user_id = p_user_id
      and nullif(trim(account_holder_name), '') is not null
      and (
        nullif(trim(upi_id), '') is not null
        or (nullif(trim(bank_account_number), '') is not null and nullif(trim(bank_ifsc), '') is not null)
        or nullif(trim(razorpay_account_id), '') is not null
      )
  );
$$;

grant execute on function public.has_host_payout_account(uuid) to authenticated;
