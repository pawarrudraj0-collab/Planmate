-- PlanMate V2 Sprint 2: Admin User Activity Directory RPC

create or replace function public.get_admin_user_stats()
returns table (
  id uuid,
  full_name text,
  username text,
  email text,
  city text,
  area text,
  role text,
  created_at timestamptz,
  events_hosted_count bigint,
  events_participated_count bigint,
  pending_requests_count bigint
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'ADMIN_REQUIRED: Only administrators can view the user activity directory.';
  end if;

  return query
  select
    p.id,
    p.full_name,
    p.username,
    u.email::text,
    p.city,
    p.area,
    p.role,
    p.created_at,
    coalesce(h.hosted_cnt, 0)::bigint as events_hosted_count,
    coalesce(part.confirmed_cnt, 0)::bigint as events_participated_count,
    coalesce(part.pending_cnt, 0)::bigint as pending_requests_count
  from public.profiles p
  left join auth.users u on u.id = p.id
  left join (
    select pl.host_id, count(*)::bigint as hosted_cnt
    from public.plans pl
    where pl.status <> 'cancelled'
    group by pl.host_id
  ) h on h.host_id = p.id
  left join (
    select
      pp.user_id,
      count(*) filter (where pp.role = 'guest' and pp.status = 'confirmed')::bigint as confirmed_cnt,
      count(*) filter (where pp.role = 'guest' and pp.status = 'requested')::bigint as pending_cnt
    from public.plan_participants pp
    group by pp.user_id
  ) part on part.user_id = p.id
  order by p.created_at desc;
end;
$$;

revoke all on function public.get_admin_user_stats() from public;
grant execute on function public.get_admin_user_stats() to authenticated;
