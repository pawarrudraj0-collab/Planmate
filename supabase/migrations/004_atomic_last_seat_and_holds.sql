-- PlanMate Concurrency Hardening:
-- 1. 15-minute paid seat holds (payment_hold_expires_at)
-- 2. Automatic release of expired seat holds + plan re-opening
-- 3. Exclusive FOR UPDATE row locking on plans for atomic last-seat FIFO serialization
-- 4. Clean instant-join (requires_approval = false) and re-join after cancelled/declined

alter table public.plan_participants
  add column if not exists payment_hold_expires_at timestamptz;

create index if not exists idx_plan_participants_hold_expires
  on public.plan_participants (plan_id, status, payment_hold_expires_at);

create or replace function public.release_expired_seat_holds(p_plan_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_released int := 0;
  v_capacity int;
  v_status text;
  v_active_seats int;
begin
  update public.plan_participants
  set
    status = 'cancelled',
    payment_hold_expires_at = null
  where plan_id = p_plan_id
    and role = 'guest'
    and status = 'approved_pending_payment'
    and payment_hold_expires_at is not null
    and payment_hold_expires_at < now();

  get diagnostics v_released = row_count;

  select capacity, status into v_capacity, v_status
  from public.plans
  where id = p_plan_id;

  if found and v_status = 'full' then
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

    if v_active_seats < v_capacity then
      update public.plans
      set status = 'open'
      where id = p_plan_id;
    end if;
  end if;

  return v_released;
end;
$$;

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
  v_active_seats int;
  v_next_status text;
  v_hold_expires_at timestamptz := null;
  v_waiver_at timestamptz := null;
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

  if v_plan.requires_approval then
    v_next_status := 'requested';
  elsif v_plan.is_paid then
    v_next_status := 'approved_pending_payment';
    v_hold_expires_at := now() + interval '15 minutes';
  else
    v_next_status := 'confirmed';
  end if;

  v_waiver_at := case when v_plan.requires_risk_waiver then now() else null end;

  insert into public.plan_participants (
    plan_id,
    user_id,
    role,
    status,
    waiver_accepted_at,
    payment_hold_expires_at
  )
  values (
    p_plan_id,
    v_user_id,
    'guest',
    v_next_status,
    v_waiver_at,
    v_hold_expires_at
  )
  on conflict (plan_id, user_id) do update
  set
    status = excluded.status,
    waiver_accepted_at = excluded.waiver_accepted_at,
    payment_hold_expires_at = excluded.payment_hold_expires_at,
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
  v_active_seats int;
  v_next_status text;
  v_hold_expires_at timestamptz := null;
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

  perform public.release_expired_seat_holds(v_plan.id);

  select * into v_plan
  from public.plans
  where id = v_participant.plan_id;

  if v_plan.host_id <> v_caller_id then
    raise exception 'Only the plan host can decide join requests';
  end if;

  if v_participant.status <> 'requested' then
    raise exception 'Only pending join requests can be decided (current status: %)', v_participant.status;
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
  end if;

  update public.plan_participants
  set
    status = v_next_status,
    payment_hold_expires_at = v_hold_expires_at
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
