-- PlanMate Phase 5 Hardening: Chat Notifications, Self-Reminders & Security RLS

-- 1. Notify host and confirmed participants on new plan_messages
create or replace function public.notify_new_plan_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.plans%rowtype;
  v_sender_name text;
  v_notif_type text;
  v_notif_title text;
begin
  select * into v_plan
  from public.plans
  where id = new.plan_id;

  if not found then
    return new;
  end if;

  select coalesce(nullif(trim(full_name), ''), 'A member')
  into v_sender_name
  from public.profiles
  where id = new.sender_id;

  v_notif_type := case
    when new.is_host_announcement then 'host_announcement'
    else 'plan_message'
  end;

  v_notif_title := case
    when new.is_host_announcement then 'Host announcement'
    else 'New plan message'
  end;

  insert into public.notifications (user_id, type, title, body, link)
  select
    pp.user_id,
    v_notif_type,
    v_notif_title,
    v_sender_name || ' in "' || v_plan.title || '": ' || left(new.content, 100),
    '/plans/' || v_plan.id
  from public.plan_participants pp
  where pp.plan_id = new.plan_id
    and pp.status = 'confirmed'
    and pp.user_id <> new.sender_id;

  return new;
end;
$$;

drop trigger if exists on_plan_message_created on public.plan_messages;
create trigger on_plan_message_created
  after insert on public.plan_messages
  for each row execute function public.notify_new_plan_message();

-- 2. Allow authenticated users to insert deduplicated 'starting_soon' reminders for themselves
drop policy if exists "Users can insert their own starting_soon reminders" on public.notifications;
create policy "Users can insert their own starting_soon reminders"
  on public.notifications for insert
  with check (
    auth.uid() = user_id
    and type = 'starting_soon'
  );

-- 3. Reinforce admin moderation & plan update RLS
drop policy if exists "Admins can update reports" on public.reports;
create policy "Admins can update reports"
  on public.reports for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Hosts can update their own plans" on public.plans;
create policy "Hosts can update their own plans"
  on public.plans for update
  using (auth.uid() = host_id or public.is_admin())
  with check (auth.uid() = host_id or public.is_admin());
