-- PlanMate Phase 5: Plan Completion RPC & Admin Moderation Policies

create or replace function public.complete_plan(p_plan_id uuid)
returns public.plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_plan public.plans%rowtype;
  v_updated public.plans%rowtype;
begin
  if v_caller_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_plan
  from public.plans
  where id = p_plan_id
  for update;

  if not found then
    raise exception 'Plan not found';
  end if;

  if v_plan.host_id <> v_caller_id and not public.is_admin() then
    raise exception 'Only the plan host can mark this plan as completed';
  end if;

  if v_plan.status not in ('open', 'full', 'in_progress') then
    raise exception 'Plan cannot be completed from status: %', v_plan.status;
  end if;

  update public.plans
  set status = 'completed'
  where id = p_plan_id
  returning * into v_updated;

  -- Increment attended_count for confirmed guests
  update public.profiles
  set attended_count = attended_count + 1
  where id in (
    select user_id
    from public.plan_participants
    where plan_id = p_plan_id
      and role = 'guest'
      and status = 'confirmed'
  );

  -- Notify confirmed guests to leave post-activity feedback
  insert into public.notifications (user_id, type, title, body, link)
  select
    pp.user_id,
    'plan_completed',
    'Activity completed — share feedback',
    'How did "' || v_plan.title || '" go? Recognize your host and fellow attendees.',
    '/plans/' || v_plan.id
  from public.plan_participants pp
  where pp.plan_id = p_plan_id
    and pp.role = 'guest'
    and pp.status = 'confirmed';

  return v_updated;
end;
$$;

-- Allow admins to update report statuses (resolved / dismissed / reviewing)
drop policy if exists "Admins can update reports" on public.reports;
create policy "Admins can update reports"
  on public.reports for update
  using (public.is_admin())
  with check (public.is_admin());
