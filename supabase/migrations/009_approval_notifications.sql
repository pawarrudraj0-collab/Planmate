-- ============================================================================
-- PlanMate Migration 009: Dual In-App Approval & Pending Notifications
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
  v_profile public.profiles%rowtype;
  v_user_age integer;
  v_existing public.plan_participants%rowtype;
  v_active_seats integer;
  v_next_status text;
  v_waiver_at timestamptz := null;
  v_hold_expires_at timestamptz := null;
  v_ticket_code text := null;
  v_requester_name text;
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

  select * into v_profile from public.profiles where id = v_user_id;
  v_requester_name := coalesce(nullif(trim(v_profile.full_name), ''), 'A PlanMate member');

  if v_plan.min_age is not null or v_plan.max_age is not null then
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

  -- Host in-app notification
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
      when v_next_status = 'confirmed' then v_requester_name || ' joined "' || v_plan.title || '" via instant RSVP.'
      when v_next_status = 'approved_pending_payment' then v_requester_name || ' reserved a 15-min payment hold for "' || v_plan.title || '".'
      else v_requester_name || ' requested to join "' || v_plan.title || '".'
    end,
    case
      when v_next_status = 'requested' then '/dashboard'
      else '/plans/' || v_plan.id
    end
  );

  -- Applicant in-app confirmation when entering pending approval
  if v_next_status = 'requested' then
    insert into public.notifications (user_id, type, title, body, link)
    values (
      v_user_id,
      'request_pending',
      'Request sent — pending approval',
      'Your request for "' || v_plan.title || '" has been sent and is pending host approval.',
      '/plans/' || v_plan.id
    );
  end if;

  return v_result;
end;
$$;

grant execute on function public.request_to_join_plan(uuid, boolean) to authenticated;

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
      else 'You''re approved!'
    end,
    case
      when v_next_status = 'approved_pending_payment'
        then 'Your request for "' || v_plan.title || '" was approved. Complete payment within 15 minutes to confirm your seat.'
      else 'You''re approved! Your seat for "' || v_plan.title || '" is confirmed.'
    end,
    '/plans/' || v_plan.id
  );

  return v_result;
end;
$$;

grant execute on function public.decide_join_request(uuid, text) to authenticated;
