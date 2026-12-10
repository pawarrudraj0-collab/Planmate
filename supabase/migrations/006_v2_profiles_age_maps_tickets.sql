-- PlanMate V2 Sprint 1:
-- 1. Rich profiles (DOB, occupation/college, socials, languages, coordinates, strict username regex)
-- 2. Plan age restrictions (min_age, max_age) & venue coordinates (venue_lat, venue_lng)
-- 3. Digital ticket_code (PM-XXXXXXXX) auto-generated on confirmation
-- 4. Upgraded request_to_join_plan enforcing age criteria & bypassing approval on paid plans
-- 5. Reinforced SELECT RLS on plans for anon + authenticated discovery

-- ============================================================================
-- 1. PROFILES V2 EXTENSIONS & STRICT USERNAME CHECK
-- ============================================================================

alter table public.profiles
  add column if not exists date_of_birth date,
  add column if not exists occupation_or_college text,
  add column if not exists instagram_handle text,
  add column if not exists linkedin_url text,
  add column if not exists languages text[] not null default '{}',
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

-- Normalize any legacy usernames that violate ^[a-zA-Z0-9_]{3,24}$
update public.profiles
set username = null
where username is not null
  and username !~ '^[a-zA-Z0-9_]{3,24}$';

alter table public.profiles
  drop constraint if exists profiles_username_format_check;

alter table public.profiles
  add constraint profiles_username_format_check
  check (username is null or username ~ '^[a-zA-Z0-9_]{3,24}$');

-- ============================================================================
-- 2. PLANS V2 EXTENSIONS (AGE CRITERIA & VENUE COORDINATES)
-- ============================================================================

alter table public.plans
  add column if not exists min_age int,
  add column if not exists max_age int,
  add column if not exists venue_lat double precision,
  add column if not exists venue_lng double precision;

alter table public.plans
  drop constraint if exists plans_min_age_check;

alter table public.plans
  add constraint plans_min_age_check
  check (min_age is null or (min_age >= 13 and min_age <= 99));

alter table public.plans
  drop constraint if exists plans_max_age_range_check;

alter table public.plans
  add constraint plans_max_age_range_check
  check (
    max_age is null
    or (
      max_age >= 13
      and max_age <= 99
      and (min_age is null or max_age >= min_age)
    )
  );

-- Paid plans use instant booking upon payment
update public.plans
set requires_approval = false
where is_paid = true and requires_approval = true;

-- ============================================================================
-- 3. PARTICIPANT TICKET CODES (PM-XXXXXXXX)
-- ============================================================================

alter table public.plan_participants
  add column if not exists ticket_code text;

create unique index if not exists idx_plan_participants_ticket_code_unique
  on public.plan_participants (ticket_code)
  where ticket_code is not null;

create or replace function public.generate_ticket_code()
returns text
language sql
volatile
as $$
  select 'PM-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
$$;

create or replace function public.assign_ticket_code_on_confirm()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'confirmed' and (new.ticket_code is null or new.ticket_code = '') then
    new.ticket_code := public.generate_ticket_code();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assign_ticket_code on public.plan_participants;
create trigger trg_assign_ticket_code
  before insert or update on public.plan_participants
  for each row execute function public.assign_ticket_code_on_confirm();

-- Backfill ticket codes for any existing confirmed participants
update public.plan_participants
set ticket_code = public.generate_ticket_code()
where status = 'confirmed'
  and (ticket_code is null or ticket_code = '');

-- ============================================================================
-- 4. UPGRADED request_to_join_plan (AGE CRITERIA + PAID INSTANT CHECKOUT)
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
  v_dob date;
  v_age int;
  v_active_seats int;
  v_next_status text;
  v_hold_expires_at timestamptz := null;
  v_waiver_at timestamptz := null;
  v_ticket_code text := null;
  v_result public.plan_participants%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required to join a plan';
  end if;

  -- Exclusive row lock on plans serializes concurrent final-seat requests in FIFO order
  select * into v_plan
  from public.plans
  where id = p_plan_id
  for update;

  if not found then
    raise exception 'Plan not found';
  end if;

  -- Release any expired 15-minute payment holds and re-read fresh plan state
  perform public.release_expired_seat_holds(p_plan_id);

  select * into v_plan
  from public.plans
  where id = p_plan_id;

  if v_plan.host_id = v_user_id then
    raise exception 'Host is already a confirmed participant of this plan';
  end if;

  if v_plan.status = 'full' then
    raise exception 'PLAN_FULL: This plan just reached full capacity.';
  end if;

  if v_plan.status <> 'open' then
    raise exception 'Plan is not open for new join requests (status: %)', v_plan.status;
  end if;

  -- Age restriction enforcement when min_age or max_age is set
  if v_plan.min_age is not null or v_plan.max_age is not null then
    select date_of_birth into v_dob
    from public.profiles
    where id = v_user_id;

    if v_dob is null then
      raise exception 'AGE_REQUIRED: Add your date of birth in your profile to join this age-restricted plan.';
    end if;

    v_age := extract(year from age(current_date, v_dob))::int;

    if v_plan.min_age is not null and v_age < v_plan.min_age then
      raise exception 'AGE_RESTRICTED: This plan requires participants to be at least % years old.', v_plan.min_age;
    end if;

    if v_plan.max_age is not null and v_age > v_plan.max_age then
      raise exception 'AGE_RESTRICTED: This plan is restricted to participants aged % or younger.', v_plan.max_age;
    end if;
  end if;

  if v_plan.requires_risk_waiver and not coalesce(p_waiver_accepted, false) then
    raise exception 'You must accept the activity risk waiver before joining';
  end if;

  select * into v_existing
  from public.plan_participants
  where plan_id = p_plan_id and user_id = v_user_id;

  if found and v_existing.status not in ('cancelled', 'declined') then
    raise exception 'You already have an active % record for this plan', v_existing.status;
  end if;

  -- Count active seats: confirmed OR unexpired approved_pending_payment
  select count(*) into v_active_seats
  from public.plan_participants
  where plan_id = p_plan_id
    and role = 'guest'
    and (
      status = 'confirmed'
      or (
        status = 'approved_pending_payment'
        and (payment_hold_expires_at is null or payment_hold_expires_at > now())
      )
    );

  if v_active_seats >= v_plan.capacity then
    update public.plans set status = 'full' where id = p_plan_id;
    raise exception 'PLAN_FULL: This plan just reached full capacity.';
  end if;

  -- Paid plans always bypass host approval and enter 15-minute payment hold immediately
  if v_plan.is_paid then
    v_next_status := 'approved_pending_payment';
    v_hold_expires_at := now() + interval '15 minutes';
  elsif v_plan.requires_approval then
    v_next_status := 'requested';
  else
    v_next_status := 'confirmed';
    v_ticket_code := public.generate_ticket_code();
  end if;

  v_waiver_at := case when v_plan.requires_risk_waiver then now() else null end;

  insert into public.plan_participants (
    plan_id,
    user_id,
    role,
    status,
    waiver_accepted_at,
    payment_hold_expires_at,
    ticket_code
  )
  values (
    p_plan_id,
    v_user_id,
    'guest',
    v_next_status,
    v_waiver_at,
    v_hold_expires_at,
    v_ticket_code
  )
  on conflict (plan_id, user_id) do update
  set
    status = excluded.status,
    waiver_accepted_at = excluded.waiver_accepted_at,
    payment_hold_expires_at = excluded.payment_hold_expires_at,
    ticket_code = coalesce(public.plan_participants.ticket_code, excluded.ticket_code),
    created_at = now()
  returning * into v_result;

  if v_next_status in ('approved_pending_payment', 'confirmed')
     and (v_active_seats + 1) >= v_plan.capacity then
    update public.plans set status = 'full' where id = p_plan_id;
  end if;

  insert into public.notifications (user_id, type, title, body, link)
  values (
    v_plan.host_id,
    'join_request',
    case
      when v_next_status = 'requested' then 'New join request'
      when v_next_status = 'approved_pending_payment' then 'Seat held (awaiting payment)'
      else 'New confirmed participant'
    end,
    case
      when v_next_status = 'confirmed' then 'Someone joined "' || v_plan.title || '" via instant RSVP.'
      when v_next_status = 'approved_pending_payment' then 'Someone reserved a 15-min payment hold for "' || v_plan.title || '".'
      else 'Someone requested to join "' || v_plan.title || '".'
    end,
    '/plans/' || v_plan.id
  );

  return v_result;
end;
$$;

-- ============================================================================
-- 5. REINFORCED NON-RECURSIVE RLS (PLANS & PLAN_PARTICIPANTS)
-- ============================================================================

create or replace function public.is_plan_host(p_plan_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.plans
    where id = p_plan_id and host_id = p_user_id
  );
$$;

create or replace function public.is_confirmed_participant(p_plan_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.plan_participants
    where plan_id = p_plan_id
      and user_id = p_user_id
      and status = 'confirmed'
  );
$$;

drop policy if exists "Public plans are viewable by everyone" on public.plans;
create policy "Public plans are viewable by everyone"
  on public.plans for select
  to anon, authenticated
  using (
    status in ('open', 'full', 'in_progress', 'completed')
    or host_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "Participants and hosts can view plan participant rows" on public.plan_participants;
create policy "Participants and hosts can view plan participant rows"
  on public.plan_participants for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_plan_host(plan_id, auth.uid())
    or (
      status = 'confirmed'
      and public.is_confirmed_participant(plan_id, auth.uid())
    )
    or public.is_admin()
  );
