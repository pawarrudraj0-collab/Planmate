-- PlanMate Demo Seed Script
-- Run after at least one user has signed up (so a host profile exists in public.profiles).
-- Populates sample plans across all 5 approved categories and Mumbai areas.

do $$
declare
  v_host_id uuid;
begin
  select id into v_host_id
  from public.profiles
  order by created_at asc
  limit 1;

  if v_host_id is null then
    raise notice 'No profile found in public.profiles. Sign up at least one user first, then re-run seed.sql.';
    return;
  end if;

  insert into public.plans (
    host_id,
    title,
    category,
    cover_image_url,
    description,
    starts_at,
    ends_at,
    location_name,
    city,
    area,
    map_url,
    capacity,
    requires_approval,
    requires_risk_waiver,
    is_paid,
    base_price_inr,
    platform_fee_inr,
    status
  )
  values
    (
      v_host_id,
      'Carter Road Dawn 8K Pace Run & Filter Coffee',
      'Sports & Fitness',
      'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=1000&q=80',
      'Steady 5:45/km conversational pace along the promenade, followed by filter coffee.',
      now() + interval '2 days',
      now() + interval '2 days 2 hours',
      'Carter Road Promenade South Gate',
      'Mumbai',
      'Bandra',
      'https://maps.google.com/?q=Carter+Road+Bandra+Mumbai',
      12,
      false,
      false,
      false,
      0,
      0,
      'open'
    ),
    (
      v_host_id,
      'Distributed Systems Paper & Espresso Table',
      'Tech & Learning',
      'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1000&q=80',
      'Reading the Raft consensus paper together. Bring annotated notes; includes one pour-over.',
      now() + interval '3 days',
      now() + interval '3 days 2 hours',
      'Blue Tokai Roasters, Hiranandani',
      'Mumbai',
      'Powai',
      'https://maps.google.com/?q=Hiranandani+Powai+Mumbai',
      8,
      true,
      false,
      true,
      350,
      35,
      'open'
    ),
    (
      v_host_id,
      '16mm Short Film & Director Q&A Night',
      'Entertainment',
      'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80',
      'Curated screening of three independent short films followed by an unhurried Q&A.',
      now() + interval '4 days',
      now() + interval '4 days 2 hours 30 minutes',
      'Studio Yard Screening Room',
      'Mumbai',
      'Bandra',
      'https://maps.google.com/?q=Bandra+West+Mumbai',
      20,
      false,
      false,
      true,
      450,
      45,
      'open'
    ),
    (
      v_host_id,
      'Tungareshwar Ridge Sunrise Forest Trek',
      'Outdoor Activities',
      'https://images.unsplash.com/photo-1501555088652-021faa106b9b?auto=format&fit=crop&w=1000&q=80',
      'Moderate 9 km forest trail up to the ridge viewpoint. Trail shoes and 1.5L water required.',
      now() + interval '5 days',
      now() + interval '5 days 4 hours',
      'Tungareshwar Forest Gate',
      'Mumbai',
      'Vasai-Virar',
      'https://maps.google.com/?q=Tungareshwar+Vasai+Maharashtra',
      10,
      true,
      true,
      false,
      0,
      0,
      'open'
    ),
    (
      v_host_id,
      'Late-Afternoon Wheel Throwing & Oolong Tea',
      'Social & Creative',
      'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=1000&q=80',
      'Beginner-friendly pottery wheel session for 10 people. Clay, tools, and firing included.',
      now() + interval '6 days',
      now() + interval '6 days 2 hours 30 minutes',
      'Kiln & Earth Studio, Versova',
      'Mumbai',
      'Andheri',
      'https://maps.google.com/?q=Versova+Andheri+Mumbai',
      10,
      true,
      false,
      true,
      1200,
      120,
      'open'
    );
end $$;
