-- ============================================================================
-- PlanMate Migration 012: Host Block/Unblock, Flag Alerts & Plan Edit Broadcasts
-- ============================================================================

-- 1. Optional plan_id column on notifications for direct deep-linking
alter table public.notifications
  add column if not exists plan_id uuid references public.plans(id) on delete cascade;

-- 2. User Blocks table (separate from legacy blocks if present, strict owner RLS)
create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists idx_user_blocks_blocker_id on public.user_blocks (blocker_id);
create index if not exists idx_user_blocks_blocked_id on public.user_blocks (blocked_id);

alter table public.user_blocks enable row level security;

drop policy if exists "Users can view their own blocks" on public.user_blocks;
create policy "Users can view their own blocks"
  on public.user_blocks for select
  to authenticated
  using (auth.uid() = blocker_id);

drop policy if exists "Users can insert their own blocks" on public.user_blocks;
create policy "Users can insert their own blocks"
  on public.user_blocks for insert
  to authenticated
  with check (auth.uid() = blocker_id and blocker_id <> blocked_id);

drop policy if exists "Users can delete their own blocks" on public.user_blocks;
create policy "Users can delete their own blocks"
  on public.user_blocks for delete
  to authenticated
  using (auth.uid() = blocker_id);

-- 3. Safe cross-user notification RPC when a plan is flagged (never exposes reporter)
create or replace function public.notify_plan_flagged(
  p_plan_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_plan public.plans%rowtype;
  v_clean_reason text := coalesce(nullif(trim(p_reason), ''), 'Community guideline review');
begin
  if v_caller_id is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_plan
  from public.plans
  where id = p_plan_id;

  if not found then
    raise exception 'Plan not found.';
  end if;

  if v_plan.host_id = v_caller_id then
    raise exception 'Hosts cannot flag their own plan.';
  end if;

  insert into public.notifications (user_id, plan_id, type, title, body, link)
  values (
    v_plan.host_id,
    p_plan_id,
    'plan_flagged',
    'Your plan was flagged for review',
    'Your plan "' || v_plan.title || '" was flagged by a community member (Reason: ' || v_clean_reason || '). Please review your event details to ensure they follow community guidelines.',
    '/plans/' || p_plan_id || '?focus=status'
  );
end;
$$;

grant execute on function public.notify_plan_flagged(uuid, text) to authenticated;

-- 4. Safe cross-user notification RPC when a host edits event details
create or replace function public.notify_plan_updated(
  p_plan_id uuid,
  p_changes_summary text
)
returns table (notified_user_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_plan public.plans%rowtype;
  v_summary text := coalesce(nullif(trim(p_changes_summary), ''), 'Event details were updated by the host.');
begin
  if v_caller_id is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_plan
  from public.plans
  where id = p_plan_id;

  if not found then
    raise exception 'Plan not found.';
  end if;

  if v_plan.host_id <> v_caller_id then
    raise exception 'Only the plan host can broadcast plan updates.';
  end if;

  return query
  with targets as (
    select distinct pp.user_id
    from public.plan_participants pp
    where pp.plan_id = p_plan_id
      and pp.status in ('confirmed', 'requested', 'approved_pending_payment')
      and pp.user_id <> v_caller_id
  ),
  inserted as (
    insert into public.notifications (user_id, plan_id, type, title, body, link)
    select
      t.user_id,
      p_plan_id,
      'plan_updated',
      'Plan Updated: ' || v_plan.title,
      v_summary,
      '/plans/' || p_plan_id || '?focus=status'
    from targets t
    returning user_id
  )
  select user_id as notified_user_id from inserted;
end;
$$;

grant execute on function public.notify_plan_updated(uuid, text) to authenticated;
