-- ============================================================================
-- PlanMate Migration 008: Event Schedule Separation & Auto-Close Lifecycle
-- ============================================================================

-- 1. Optional registration deadline (defaults to NULL -> closes at starts_at)
alter table public.plans
  add column if not exists registration_deadline timestamptz;

-- 2. Expand allowed status values on plans ('closed') and plan_participants ('expired')
do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.plans'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.plans drop constraint if exists %I', v_con.conname);
  end loop;

  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.plan_participants'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.plan_participants drop constraint if exists %I', v_con.conname);
  end loop;
end;
$$;

alter table public.plans
  add constraint plans_status_check
  check (status in ('draft', 'open', 'full', 'in_progress', 'closed', 'completed', 'cancelled'));

alter table public.plan_participants
  add constraint plan_participants_status_check
  check (status in ('requested', 'approved_pending_payment', 'confirmed', 'declined', 'cancelled', 'expired'));

-- 3. Separate created_at vs starts_at / ends_at / registration_deadline integrity
update public.plans
set created_at = starts_at - interval '1 minute'
where starts_at <= created_at;

update public.plans
set ends_at = null
where ends_at is not null and ends_at <= starts_at;

update public.plans
set registration_deadline = starts_at
where registration_deadline is not null and registration_deadline > starts_at;

alter table public.plans
  drop constraint if exists plans_schedule_dates_check;

alter table public.plans
  add constraint plans_schedule_dates_check
  check (
    starts_at > created_at
    and (ends_at is null or ends_at > starts_at)
    and (registration_deadline is null or registration_deadline <= starts_at)
  );

create or replace function public.validate_plan_schedule()
returns trigger
language plpgsql
as $$
begin
  if new.created_at is null then
    new.created_at := now();
  end if;

  if new.starts_at <= new.created_at then
    raise exception 'INVALID_SCHEDULE: Event start time must be in the future (after creation time).';
  end if;

  if new.ends_at is not null and new.ends_at <= new.starts_at then
    raise exception 'INVALID_SCHEDULE: Event end time must be after start time.';
  end if;

  if new.registration_deadline is not null and new.registration_deadline > new.starts_at then
    raise exception 'INVALID_SCHEDULE: Registration deadline must be on or before event start time.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_plan_schedule on public.plans;
create trigger trg_validate_plan_schedule
  before insert or update of starts_at, ends_at, registration_deadline
  on public.plans
  for each row
  execute function public.validate_plan_schedule();

-- 4. Auto-close expired plans RPC (callable safely by anon & authenticated)
create or replace function public.close_expired_plans()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_closed_ids uuid[];
  v_closed_count integer := 0;
begin
  with closed as (
    update public.plans
    set status = 'closed'
    where status in ('open', 'full')
      and now() >= coalesce(registration_deadline, starts_at)
    returning id
  )
  select array_agg(id) into v_closed_ids from closed;

  v_closed_count := coalesce(array_length(v_closed_ids, 1), 0);

  if v_closed_count > 0 then
    update public.plan_participants
    set
      status = 'expired',
      payment_hold_expires_at = null
    where plan_id = any(v_closed_ids)
      and status = 'approved_pending_payment';
  end if;

  return v_closed_count;
end;
$$;

grant execute on function public.close_expired_plans() to anon, authenticated;

-- 5. Update public SELECT RLS policy on plans to include 'closed'
drop policy if exists "Public plans are viewable by everyone" on public.plans;
create policy "Public plans are viewable by everyone"
  on public.plans for select
  to anon, authenticated
  using (
    status in ('open', 'full', 'in_progress', 'closed', 'completed')
    or host_id = auth.uid()
    or public.is_admin()
  );

-- 6. Upgrade request_to_join_plan with auto-close & age + paid instant-booking rules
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
  v_profile public.profiles%rowtype;
  v_user_age integer;
  v_existing public.plan_participants%rowtype;
  v_active_seats integer;
  v_next_status text;
  v_waiver_at timestamptz := null;
  v_hold_expires_at timestamptz := null;
  v_ticket_code text := null;
  v_result public.plan_participants%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required to join a plan.';
  end if;

  select * into v_plan
  from public.plans
  where id = p_plan_id
  for update;

  if not found then
    raise exception 'Plan not found.';
  end if;

  perform public.release_expired_seat_holds(p_plan_id);

  select * into v_plan
  from public.plans
  where id = p_plan_id;

  if v_plan.status in ('open', 'full')
     and now() >= coalesce(v_plan.registration_deadline, v_plan.starts_at) then
    update public.plans set status = 'closed' where id = p_plan_id;
    update public.plan_participants
    set status = 'expired', payment_hold_expires_at = null
    where plan_id = p_plan_id and status = 'approved_pending_payment';
    raise exception 'EVENT_CLOSED: This event has passed its deadline and is now closed.';
  end if;

  if v_plan.status = 'closed' then
    raise exception 'EVENT_CLOSED: This event has passed its deadline and is now closed.';
  end if;

  if v_plan.host_id = v_user_id then
    raise exception 'Hosts cannot join their own plan as a guest.';
  end if;

  if v_plan.status = 'full' then
    raise exception 'PLAN_FULL: This plan just reached full capacity.';
  end if;

  if v_plan.status <> 'open' then
    raise exception 'This plan is currently % and not accepting new requests.', v_plan.status;
  end if;

  if v_plan.min_age is not null or v_plan.max_age is not null then
    select * into v_profile from public.profiles where id = v_user_id;
    if v_profile.date_of_birth is null then
      raise exception 'AGE_REQUIRED: Add your date of birth in your profile to join this age-restricted plan.';
    end if;

    v_user_age := extract(year from age(current_date, v_profile.date_of_birth));

    if v_plan.min_age is not null and v_user_age < v_plan.min_age then
      raise exception 'AGE_RESTRICTED: This plan requires participants to be at least % years old.', v_plan.min_age;
    end if;

    if v_plan.max_age is not null and v_user_age > v_plan.max_age then
      raise exception 'AGE_RESTRICTED: This plan is restricted to participants aged % or younger.', v_plan.max_age;
    end if;
  end if;

  if v_plan.requires_risk_waiver then
    if not coalesce(p_waiver_accepted, false) then
      raise exception 'You must accept the activity risk acknowledgement waiver before joining.';
    end if;
    v_waiver_at := now();
  end if;

  select * into v_existing
  from public.plan_participants
  where plan_id = p_plan_id and user_id = v_user_id;

  if found and v_existing.status not in ('cancelled', 'declined', 'expired') then
    raise exception 'You already have an active % record for this plan.', v_existing.status;
  end if;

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

  if v_plan.is_paid then
    v_next_status := 'approved_pending_payment';
    v_hold_expires_at := now() + interval '15 minutes';
  elsif v_plan.requires_approval then
    v_next_status := 'requested';
  else
    v_next_status := 'confirmed';
    v_ticket_code := 'PM-' || upper(substr(md5(random()::text || clock_timestamp()::text || v_user_id::text), 1, 8));
  end if;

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

grant execute on function public.request_to_join_plan(uuid, boolean) to authenticated;

-- 7. Upgrade decide_join_request with auto-close & ticket_code generation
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
  v_active_seats integer;
  v_next_status text;
  v_hold_expires_at timestamptz := null;
  v_ticket_code text := null;
  v_result public.plan_participants%rowtype;
begin
  if v_caller_id is null then
    raise exception 'Authentication required.';
  end if;

  if p_decision not in ('approve', 'decline') then
    raise exception 'Decision must be approve or decline.';
  end if;

  select * into v_participant
  from public.plan_participants
  where id = p_participant_id;

  if not found then
    raise exception 'Join request not found.';
  end if;

  select * into v_plan
  from public.plans
  where id = v_participant.plan_id
  for update;

  if not found then
    raise exception 'Plan not found.';
  end if;

  if v_plan.host_id <> v_caller_id then
    raise exception 'Only the plan host can approve or decline join requests.';
  end if;

  perform public.release_expired_seat_holds(v_plan.id);

  select * into v_plan
  from public.plans
  where id = v_participant.plan_id;

  if v_plan.status in ('open', 'full')
     and now() >= coalesce(v_plan.registration_deadline, v_plan.starts_at) then
    update public.plans set status = 'closed' where id = v_plan.id;
    update public.plan_participants
    set status = 'expired', payment_hold_expires_at = null
    where plan_id = v_plan.id and status = 'approved_pending_payment';
    raise exception 'EVENT_CLOSED: This event has passed its deadline and is now closed.';
  end if;

  if v_plan.status = 'closed' then
    raise exception 'EVENT_CLOSED: This event has passed its deadline and is now closed.';
  end if;

  if v_participant.status <> 'requested' then
    raise exception 'Only pending requests can be decided (current status: %).', v_participant.status;
  end if;

  if p_decision = 'decline' then
    update public.plan_participants
    set
      status = 'declined',
      payment_hold_expires_at = null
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

  select count(*) into v_active_seats
  from public.plan_participants
  where plan_id = v_plan.id
    and role = 'guest'
    and (
      status = 'confirmed'
      or (
        status = 'approved_pending_payment'
        and (payment_hold_expires_at is null or payment_hold_expires_at > now())
      )
    );

  if v_active_seats >= v_plan.capacity then
    update public.plans set status = 'full' where id = v_plan.id;
    raise exception 'PLAN_FULL: Cannot approve — plan has reached full capacity.';
  end if;

  if v_plan.is_paid then
    v_next_status := 'approved_pending_payment';
    v_hold_expires_at := now() + interval '15 minutes';
  else
    v_next_status := 'confirmed';
    v_ticket_code := coalesce(
      v_participant.ticket_code,
      'PM-' || upper(substr(md5(random()::text || clock_timestamp()::text || v_participant.user_id::text), 1, 8))
    );
  end if;

  update public.plan_participants
  set
    status = v_next_status,
    payment_hold_expires_at = v_hold_expires_at,
    ticket_code = coalesce(v_ticket_code, ticket_code)
  where id = p_participant_id
  returning * into v_result;

  if (v_active_seats + 1) >= v_plan.capacity then
    update public.plans set status = 'full' where id = v_plan.id;
  end if;

  insert into public.notifications (user_id, type, title, body, link)
  values (
    v_participant.user_id,
    'request_approved',
    case
      when v_next_status = 'approved_pending_payment' then 'Approved — 15-min payment hold'
      else 'You are confirmed!'
    end,
    case
      when v_next_status = 'approved_pending_payment'
        then 'Your request for "' || v_plan.title || '" was approved. Complete payment within 15 minutes to confirm your seat.'
      else 'You are confirmed for "' || v_plan.title || '".'
    end,
    '/plans/' || v_plan.id
  );

  return v_result;
end;
$$;

grant execute on function public.decide_join_request(uuid, text) to authenticated;
