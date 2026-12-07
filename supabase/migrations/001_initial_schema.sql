-- PlanMate Phase 2: Initial PostgreSQL Schema, RLS, Triggers, and Atomic RPCs
-- Strict state separation:
--   1. Join request ('requested') != Accepted participant ('confirmed')
--   2. Approved pending payment ('approved_pending_payment') != Paid & confirmed ('confirmed')
--   3. Capacity is enforced atomically with row-level locks (FOR UPDATE)

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  username text unique,
  avatar_url text,
  bio text,
  city text,
  area text,
  interests text[] not null default '{}',
  role text not null default 'member' check (role in ('member', 'admin')),
  hosted_count int not null default 0 check (hosted_count >= 0),
  attended_count int not null default 0 check (attended_count >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  category text not null check (
    category in (
      'Sports & Fitness',
      'Tech & Learning',
      'Entertainment',
      'Outdoor Activities',
      'Social & Creative'
    )
  ),
  cover_image_url text,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location_name text not null,
  city text not null,
  area text,
  map_url text,
  capacity int not null check (capacity >= 1),
  requires_approval boolean not null default true,
  requires_risk_waiver boolean not null default false,
  is_paid boolean not null default false,
  base_price_inr int not null default 0 check (base_price_inr >= 0),
  platform_fee_inr int not null default 0 check (platform_fee_inr >= 0),
  status text not null default 'open' check (
    status in ('draft', 'open', 'full', 'in_progress', 'completed', 'cancelled')
  ),
  created_at timestamptz not null default now()
);

create table if not exists public.plan_participants (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('host', 'guest')),
  status text not null check (
    status in ('requested', 'approved_pending_payment', 'confirmed', 'declined', 'cancelled')
  ),
  waiver_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (plan_id, user_id)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  participant_id uuid not null references public.plan_participants(id) on delete cascade,
  razorpay_order_id text,
  razorpay_payment_id text,
  base_amount_inr int not null check (base_amount_inr >= 0),
  platform_fee_inr int not null check (platform_fee_inr >= 0),
  total_amount_inr int not null check (total_amount_inr >= 0),
  status text not null check (
    status in ('created', 'authorized', 'captured', 'failed', 'refunded')
  ),
  idempotency_key text not null unique,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.plan_messages (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  is_host_announcement boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.plan_feedback (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  from_user_id uuid not null references public.profiles(id) on delete cascade,
  to_user_id uuid not null references public.profiles(id) on delete cascade,
  tags text[] not null default '{}',
  note text,
  created_at timestamptz not null default now(),
  unique (plan_id, from_user_id, to_user_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid references public.profiles(id) on delete set null,
  target_plan_id uuid references public.plans(id) on delete set null,
  reason text not null,
  details text,
  status text not null default 'open' check (
    status in ('open', 'reviewing', 'resolved', 'dismissed')
  ),
  created_at timestamptz not null default now()
);

create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index if not exists idx_plans_category_status on public.plans (category, status);
create index if not exists idx_plans_starts_at on public.plans (starts_at);
create index if not exists idx_plans_host_id on public.plans (host_id);
create index if not exists idx_plan_participants_plan_status on public.plan_participants (plan_id, status);
create index if not exists idx_plan_participants_user_id on public.plan_participants (user_id);
create index if not exists idx_payments_user_id on public.payments (user_id);
create index if not exists idx_payments_plan_id on public.payments (plan_id);
create index if not exists idx_plan_messages_plan_created on public.plan_messages (plan_id, created_at);
create index if not exists idx_notifications_user_unread on public.notifications (user_id, is_read, created_at desc);

-- ============================================================================
-- 3. TRIGGERS
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_new_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.plan_participants (plan_id, user_id, role, status)
  values (new.id, new.host_id, 'host', 'confirmed')
  on conflict (plan_id, user_id) do nothing;

  update public.profiles
  set hosted_count = hosted_count + 1
  where id = new.host_id;

  return new;
end;
$$;

drop trigger if exists on_plan_created on public.plans;
create trigger on_plan_created
  after insert on public.plans
  for each row execute function public.handle_new_plan();

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.plan_participants enable row level security;
alter table public.payments enable row level security;
alter table public.plan_messages enable row level security;
alter table public.notifications enable row level security;
alter table public.plan_feedback enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;

-- Helper: check if current user is admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Profiles
create policy "Profiles are viewable by everyone"
  on public.profiles for select
  using (true);

create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()));

-- Plans
create policy "Public plans are viewable by everyone"
  on public.plans for select
  using (
    status in ('open', 'full', 'in_progress', 'completed')
    or host_id = auth.uid()
    or public.is_admin()
  );

create policy "Authenticated users can create plans as host"
  on public.plans for insert
  with check (auth.uid() = host_id);

create policy "Hosts can update their own plans"
  on public.plans for update
  using (auth.uid() = host_id or public.is_admin())
  with check (auth.uid() = host_id or public.is_admin());

create policy "Hosts can delete draft plans"
  on public.plans for delete
  using ((auth.uid() = host_id and status = 'draft') or public.is_admin());

-- Plan Participants
create policy "Participants and hosts can view plan participant rows"
  on public.plan_participants for select
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.plans p
      where p.id = plan_participants.plan_id and p.host_id = auth.uid()
    )
    or (
      status = 'confirmed'
      and exists (
        select 1 from public.plan_participants self_pp
        where self_pp.plan_id = plan_participants.plan_id
          and self_pp.user_id = auth.uid()
          and self_pp.status = 'confirmed'
      )
    )
    or public.is_admin()
  );

create policy "Guests can cancel their own participation"
  on public.plan_participants for update
  using (user_id = auth.uid() and role = 'guest')
  with check (user_id = auth.uid() and role = 'guest' and status = 'cancelled');

-- Payments
create policy "Users can view their own payments and hosts can view plan payments"
  on public.payments for select
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.plans p
      where p.id = payments.plan_id and p.host_id = auth.uid()
    )
    or public.is_admin()
  );

-- Plan Messages: strictly host or confirmed participants only
create policy "Confirmed participants and host can read plan messages"
  on public.plan_messages for select
  using (
    exists (
      select 1 from public.plans p
      where p.id = plan_messages.plan_id and p.host_id = auth.uid()
    )
    or exists (
      select 1 from public.plan_participants pp
      where pp.plan_id = plan_messages.plan_id
        and pp.user_id = auth.uid()
        and pp.status = 'confirmed'
    )
  );

create policy "Confirmed participants and host can send plan messages"
  on public.plan_messages for insert
  with check (
    sender_id = auth.uid()
    and (
      exists (
        select 1 from public.plans p
        where p.id = plan_messages.plan_id and p.host_id = auth.uid()
      )
      or (
        is_host_announcement = false
        and exists (
          select 1 from public.plan_participants pp
          where pp.plan_id = plan_messages.plan_id
            and pp.user_id = auth.uid()
            and pp.status = 'confirmed'
        )
      )
    )
  );

-- Notifications
create policy "Users can view their own notifications"
  on public.notifications for select
  using (user_id = auth.uid());

create policy "Users can mark their own notifications read"
  on public.notifications for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Plan Feedback
create policy "Feedback is viewable by participants and admins"
  on public.plan_feedback for select
  using (
    from_user_id = auth.uid()
    or to_user_id = auth.uid()
    or public.is_admin()
  );

create policy "Confirmed participants can submit feedback"
  on public.plan_feedback for insert
  with check (
    from_user_id = auth.uid()
    and from_user_id <> to_user_id
    and exists (
      select 1 from public.plan_participants pp
      where pp.plan_id = plan_feedback.plan_id
        and pp.user_id = auth.uid()
        and pp.status = 'confirmed'
    )
  );

-- Reports
create policy "Users can create reports"
  on public.reports for insert
  with check (reporter_id = auth.uid());

create policy "Reporters and admins can view reports"
  on public.reports for select
  using (reporter_id = auth.uid() or public.is_admin());

-- Blocks
create policy "Users manage their own blocks"
  on public.blocks for all
  using (blocker_id = auth.uid())
  with check (blocker_id = auth.uid());

-- ============================================================================
-- 5. ATOMIC CAPACITY RPC FUNCTIONS (SECURITY DEFINER)
-- ============================================================================

create or replace function public.request_to_join_plan(
  p_plan_id uuid,
  p_waiver_accepted boolean default false
)
returns public.plan_participants
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_plan public.plans%rowtype;
  v_existing public.plan_participants%rowtype;
  v_occupied_seats int;
  v_next_status text;
  v_result public.plan_participants%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required to join a plan';
  end if;

  -- Lock plan row to prevent concurrent overbooking
  select * into v_plan
  from public.plans
  where id = p_plan_id
  for update;

  if not found then
    raise exception 'Plan not found';
  end if;

  if v_plan.host_id = v_user_id then
    raise exception 'Host is already a confirmed participant of this plan';
  end if;

  if v_plan.status <> 'open' then
    raise exception 'Plan is not open for new join requests (status: %)', v_plan.status;
  end if;

  if v_plan.requires_risk_waiver and not coalesce(p_waiver_accepted, false) then
    raise exception 'You must accept the activity risk waiver before joining';
  end if;

  select * into v_existing
  from public.plan_participants
  where plan_id = p_plan_id and user_id = v_user_id;

  if found and v_existing.status <> 'cancelled' then
    raise exception 'You already have a % record for this plan', v_existing.status;
  end if;

  -- Count seats currently held by guests (approved_pending_payment + confirmed)
  select count(*) into v_occupied_seats
  from public.plan_participants
  where plan_id = p_plan_id
    and role = 'guest'
    and status in ('approved_pending_payment', 'confirmed');

  if v_occupied_seats >= v_plan.capacity then
    update public.plans set status = 'full' where id = p_plan_id;
    raise exception 'This plan is already at full capacity';
  end if;

  if v_plan.requires_approval then
    v_next_status := 'requested';
  elsif v_plan.is_paid then
    v_next_status := 'approved_pending_payment';
  else
    v_next_status := 'confirmed';
  end if;

  if found and v_existing.status = 'cancelled' then
    update public.plan_participants
    set
      status = v_next_status,
      waiver_accepted_at = case when v_plan.requires_risk_waiver then now() else null end,
      created_at = now()
    where id = v_existing.id
    returning * into v_result;
  else
    insert into public.plan_participants (
      plan_id,
      user_id,
      role,
      status,
      waiver_accepted_at
    )
    values (
      p_plan_id,
      v_user_id,
      'guest',
      v_next_status,
      case when v_plan.requires_risk_waiver then now() else null end
    )
    returning * into v_result;
  end if;

  if v_next_status in ('approved_pending_payment', 'confirmed')
     and (v_occupied_seats + 1) >= v_plan.capacity then
    update public.plans set status = 'full' where id = p_plan_id;
  end if;

  insert into public.notifications (user_id, type, title, body, link)
  values (
    v_plan.host_id,
    'join_request',
    case
      when v_next_status = 'requested' then 'New join request'
      when v_next_status = 'approved_pending_payment' then 'Seat reserved (awaiting payment)'
      else 'New confirmed participant'
    end,
    'Someone requested to join "' || v_plan.title || '".',
    '/plans/' || v_plan.id
  );

  return v_result;
end;
$$;

create or replace function public.decide_join_request(
  p_participant_id uuid,
  p_decision text
)
returns public.plan_participants
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_participant public.plan_participants%rowtype;
  v_plan public.plans%rowtype;
  v_occupied_seats int;
  v_next_status text;
  v_result public.plan_participants%rowtype;
begin
  if v_caller_id is null then
    raise exception 'Authentication required';
  end if;

  if p_decision not in ('approve', 'decline') then
    raise exception 'Decision must be approve or decline';
  end if;

  select * into v_participant
  from public.plan_participants
  where id = p_participant_id;

  if not found then
    raise exception 'Join request not found';
  end if;

  -- Lock parent plan row for atomic capacity check
  select * into v_plan
  from public.plans
  where id = v_participant.plan_id
  for update;

  if v_plan.host_id <> v_caller_id then
    raise exception 'Only the plan host can decide join requests';
  end if;

  if v_participant.status <> 'requested' then
    raise exception 'Only pending join requests can be decided (current status: %)', v_participant.status;
  end if;

  if p_decision = 'decline' then
    update public.plan_participants
    set status = 'declined'
    where id = p_participant_id
    returning * into v_result;

    insert into public.notifications (user_id, type, title, body, link)
    values (
      v_participant.user_id,
      'request_declined',
      'Join request update',
      'Your request to join "' || v_plan.title || '" was declined by the host.',
      '/plans/' || v_plan.id
    );

    return v_result;
  end if;

  -- Approve path: atomically verify remaining seat capacity
  select count(*) into v_occupied_seats
  from public.plan_participants
  where plan_id = v_plan.id
    and role = 'guest'
    and status in ('approved_pending_payment', 'confirmed');

  if v_occupied_seats >= v_plan.capacity then
    update public.plans set status = 'full' where id = v_plan.id;
    raise exception 'Cannot approve: plan has reached full capacity';
  end if;

  v_next_status := case
    when v_plan.is_paid then 'approved_pending_payment'
    else 'confirmed'
  end;

  update public.plan_participants
  set status = v_next_status
  where id = p_participant_id
  returning * into v_result;

  if (v_occupied_seats + 1) >= v_plan.capacity then
    update public.plans set status = 'full' where id = v_plan.id;
  end if;

  insert into public.notifications (user_id, type, title, body, link)
  values (
    v_participant.user_id,
    'request_approved',
    case
      when v_next_status = 'approved_pending_payment' then 'Approved — payment required'
      else 'You are confirmed!'
    end,
    case
      when v_next_status = 'approved_pending_payment'
        then 'Your request for "' || v_plan.title || '" was approved. Complete payment to confirm your seat.'
      else 'You are confirmed for "' || v_plan.title || '".'
    end,
    '/plans/' || v_plan.id
  );

  return v_result;
end;
$$;
