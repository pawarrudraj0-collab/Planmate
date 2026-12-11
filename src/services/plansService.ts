import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { sendPlanStatusEmail } from './emailService';
import { addPreviewNotification } from './notificationsService';
import { isPlanClosed } from '../lib/planLifecycle';
import type {
  ApprovedCategory,
  ParticipantStatus,
  Plan,
  PlanParticipant,
  PlanStatus,
  Profile,
} from '../types/planmate';

export type HostProfileSummary = Pick<
  Profile,
  | 'id'
  | 'full_name'
  | 'username'
  | 'avatar_url'
  | 'city'
  | 'area'
  | 'occupation_or_college'
  | 'instagram_handle'
  | 'linkedin_url'
  | 'languages'
  | 'hosted_count'
  | 'attended_count'
> &
  Partial<
    Pick<
      Profile,
      | 'bio'
      | 'interests'
      | 'banner_url'
      | 'preset_banner'
      | 'date_of_birth'
      | 'twitter_handle'
      | 'website_url'
      | 'prompts'
    >
  >;

export interface PlanWithMeta extends Plan {
  host: HostProfileSummary;
  occupied_seats: number;
  confirmed_count: number;
  is_sample_preview?: boolean;
}

export interface ParticipantWithProfile extends PlanParticipant {
  profile: HostProfileSummary;
}

export interface PlanDetailData {
  plan: PlanWithMeta;
  participants: ParticipantWithProfile[];
  currentUserParticipant: ParticipantWithProfile | null;
}

export type DateWindowFilter = 'all' | 'today' | 'this_week' | 'this_weekend';
export type PricingFilter = 'all' | 'free' | 'paid';
export type AgeDiscoveryFilter = 'all' | 'open_all_ages' | '18+' | '21+';

export interface FetchPlansFilters {
  category?: ApprovedCategory | 'all';
  search?: string;
  cityArea?: string;
  dateWindow?: DateWindowFilter;
  pricing?: PricingFilter;
  ageFilter?: AgeDiscoveryFilter;
  hostId?: string;
  includeClosed?: boolean;
}

export interface FetchPeopleFilters {
  category?: ApprovedCategory | 'all';
  cityArea?: string;
  search?: string;
}

export interface CreatePlanPayload {
  hostId: string;
  title: string;
  category: ApprovedCategory;
  description: string;
  coverImageUrl: string;
  startsAt: string;
  endsAt?: string;
  registrationDeadline?: string | null;
  locationName: string;
  city: string;
  area?: string;
  mapUrl?: string;
  venueLat?: number | null;
  venueLng?: number | null;
  minAge?: number | null;
  maxAge?: number | null;
  capacity: number;
  requiresApproval: boolean;
  requiresRiskWaiver: boolean;
  isPaid: boolean;
  basePriceInr: number;
  status: 'draft' | 'open';
}

export function calculatePlatformFeeInr(isPaid: boolean, basePriceInr: number): number {
  if (!isPaid || basePriceInr <= 0) return 0;
  return Math.max(15, Math.round(basePriceInr * 0.1));
}

export function formatAgeCriteriaLabel(
  minAge?: number | null,
  maxAge?: number | null
): string | null {
  if (minAge == null && maxAge == null) return null;
  if (minAge != null && maxAge != null) return `Ages ${minAge}–${maxAge}`;
  if (minAge != null) return `${minAge}+ only`;
  return `Under ${maxAge}`;
}

export function generatePreviewTicketCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PM-${suffix}`;
}

// ============================================================================
// Curated Cover Image Presets
// ============================================================================

export const COVER_IMAGE_PRESETS: ReadonlyArray<{
  label: string;
  category: ApprovedCategory;
  url: string;
}> = [
  {
    label: 'Coastal Trail Run',
    category: 'Sports & Fitness',
    url: 'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=1000&q=80',
  },
  {
    label: 'Coffee & Systems Table',
    category: 'Tech & Learning',
    url: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1000&q=80',
  },
  {
    label: 'Indie Screening Room',
    category: 'Entertainment',
    url: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80',
  },
  {
    label: 'Mountain Ridge Hike',
    category: 'Outdoor Activities',
    url: 'https://images.unsplash.com/photo-1501555088652-021faa106b9b?auto=format&fit=crop&w=1000&q=80',
  },
  {
    label: 'Ceramics & Tea Studio',
    category: 'Social & Creative',
    url: 'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=1000&q=80',
  },
];

// ============================================================================
// Local Preview Fallback Data (used only when Supabase .env is not set)
// ============================================================================

const PREVIEW_PROFILES: Profile[] = [
  {
    id: 'preview-host-1',
    full_name: 'Nadia Okafor',
    username: 'nadia_runs',
    avatar_url: null,
    bio: 'Long-distance trail runner and weekend pace lead. Organizing early-morning coastal loops.',
    city: 'Mumbai',
    area: 'Bandra',
    interests: ['Sports & Fitness', 'Outdoor Activities'],
    role: 'member',
    hosted_count: 14,
    attended_count: 22,
    created_at: '2026-01-15T08:00:00Z',
  },
  {
    id: 'preview-host-2',
    full_name: 'Arjun Mehta',
    username: 'arjun_systems',
    avatar_url: null,
    bio: 'Staff backend engineer hosting quiet paper-reading tables and architecture critiques.',
    city: 'Mumbai',
    area: 'Powai',
    interests: ['Tech & Learning', 'Entertainment'],
    role: 'member',
    hosted_count: 9,
    attended_count: 17,
    created_at: '2026-02-02T10:00:00Z',
  },
  {
    id: 'preview-host-3',
    full_name: 'Clara Lindqvist',
    username: 'clara_clay',
    avatar_url: null,
    bio: 'Ceramicist & studio host. Small-group wheel throwing, sketchwalks, and oolong tea.',
    city: 'Mumbai',
    area: 'Andheri',
    interests: ['Social & Creative', 'Entertainment'],
    role: 'member',
    hosted_count: 11,
    attended_count: 15,
    created_at: '2026-01-20T12:00:00Z',
  },
  {
    id: 'preview-host-4',
    full_name: 'Rohan Deshmukh',
    username: 'rohan_treks',
    avatar_url: null,
    bio: 'Sahyadri trekker and outdoor safety volunteer. Always carries extra electrolytes.',
    city: 'Mumbai',
    area: 'Vasai-Virar',
    interests: ['Outdoor Activities', 'Sports & Fitness'],
    role: 'member',
    hosted_count: 18,
    attended_count: 29,
    created_at: '2025-12-10T09:00:00Z',
  },
];

function offsetIsoFromNow(daysFromNow: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const previewPlansStore: PlanWithMeta[] = [
  {
    id: 'preview-plan-1',
    host_id: 'preview-host-1',
    title: 'Carter Road Dawn 8K Pace Run & Filter Coffee',
    category: 'Sports & Fitness',
    cover_image_url: COVER_IMAGE_PRESETS[0].url,
    description:
      'Steady 5:45/km conversational pace along the promenade, followed by filter coffee. Bag drop available at the meeting point.',
    starts_at: offsetIsoFromNow(1, 6, 30),
    ends_at: offsetIsoFromNow(1, 8, 15),
    location_name: 'Carter Road Promenade South Gate',
    city: 'Mumbai',
    area: 'Bandra',
    map_url: 'https://maps.google.com/?q=Carter+Road+Bandra+Mumbai',
    capacity: 12,
    requires_approval: false,
    requires_risk_waiver: false,
    is_paid: false,
    base_price_inr: 0,
    platform_fee_inr: 0,
    status: 'open',
    created_at: '2026-12-01T08:00:00Z',
    host: PREVIEW_PROFILES[0],
    occupied_seats: 7,
    confirmed_count: 7,
    is_sample_preview: true,
  },
  {
    id: 'preview-plan-2',
    host_id: 'preview-host-2',
    title: 'Distributed Systems Paper & Espresso Table',
    category: 'Tech & Learning',
    cover_image_url: COVER_IMAGE_PRESETS[1].url,
    description:
      'We are reading the Raft consensus paper together. Bring annotated notes or questions; laptops optional. Includes one specialty pour-over.',
    starts_at: offsetIsoFromNow(2, 18, 30),
    ends_at: offsetIsoFromNow(2, 20, 30),
    location_name: 'Blue Tokai Roasters, Hiranandani',
    city: 'Mumbai',
    area: 'Powai',
    map_url: 'https://maps.google.com/?q=Hiranandani+Powai+Mumbai',
    capacity: 8,
    requires_approval: true,
    requires_risk_waiver: false,
    is_paid: true,
    base_price_inr: 350,
    platform_fee_inr: 35,
    status: 'open',
    created_at: '2026-12-02T09:00:00Z',
    host: PREVIEW_PROFILES[1],
    occupied_seats: 5,
    confirmed_count: 5,
    is_sample_preview: true,
  },
  {
    id: 'preview-plan-3',
    host_id: 'preview-host-3',
    title: 'Late-Afternoon Wheel Throwing & Oolong Tea',
    category: 'Social & Creative',
    cover_image_url: COVER_IMAGE_PRESETS[4].url,
    description:
      'Beginner-friendly pottery wheel session for 10 people. Clay, tools, firing for one piece, and warm oolong tea are included.',
    starts_at: offsetIsoFromNow(4, 16, 0),
    ends_at: offsetIsoFromNow(4, 18, 30),
    location_name: 'Kiln & Earth Studio, Versova',
    city: 'Mumbai',
    area: 'Andheri',
    map_url: 'https://maps.google.com/?q=Versova+Andheri+Mumbai',
    capacity: 10,
    requires_approval: true,
    requires_risk_waiver: false,
    is_paid: true,
    base_price_inr: 1200,
    platform_fee_inr: 120,
    status: 'open',
    created_at: '2026-12-03T11:00:00Z',
    host: PREVIEW_PROFILES[2],
    occupied_seats: 6,
    confirmed_count: 6,
    is_sample_preview: true,
  },
  {
    id: 'preview-plan-4',
    host_id: 'preview-host-4',
    title: 'Tungareshwar Ridge Sunrise Forest Trek',
    category: 'Outdoor Activities',
    cover_image_url: COVER_IMAGE_PRESETS[3].url,
    description:
      'Moderate 9 km forest trail up to the ridge viewpoint. Wear trail shoes and carry at least 1.5L water. Risk waiver required.',
    starts_at: offsetIsoFromNow(5, 6, 0),
    ends_at: offsetIsoFromNow(5, 10, 30),
    location_name: 'Tungareshwar Forest Gate',
    city: 'Mumbai',
    area: 'Vasai-Virar',
    map_url: 'https://maps.google.com/?q=Tungareshwar+Vasai+Maharashtra',
    capacity: 10,
    requires_approval: true,
    requires_risk_waiver: true,
    is_paid: false,
    base_price_inr: 0,
    platform_fee_inr: 0,
    status: 'open',
    created_at: '2026-12-04T07:00:00Z',
    host: PREVIEW_PROFILES[3],
    occupied_seats: 8,
    confirmed_count: 8,
    is_sample_preview: true,
  },
  {
    id: 'preview-plan-5',
    host_id: 'preview-host-2',
    title: '16mm Short Film & Director Q&A Night',
    category: 'Entertainment',
    cover_image_url: COVER_IMAGE_PRESETS[2].url,
    description:
      'Curated screening of three independent short films followed by an unhurried Q&A with the cinematographers.',
    starts_at: offsetIsoFromNow(6, 19, 45),
    ends_at: offsetIsoFromNow(6, 22, 0),
    location_name: 'Studio Yard Screening Room',
    city: 'Mumbai',
    area: 'Bandra',
    map_url: 'https://maps.google.com/?q=Bandra+West+Mumbai',
    capacity: 20,
    requires_approval: false,
    requires_risk_waiver: false,
    is_paid: true,
    base_price_inr: 450,
    platform_fee_inr: 45,
    status: 'open',
    created_at: '2026-12-05T14:00:00Z',
    host: PREVIEW_PROFILES[1],
    occupied_seats: 14,
    confirmed_count: 14,
    is_sample_preview: true,
  },
];

const previewParticipantsStore: Record<string, ParticipantWithProfile[]> = {
  'preview-plan-1': [
    {
      id: 'pp-1',
      plan_id: 'preview-plan-1',
      user_id: 'preview-host-1',
      role: 'host',
      status: 'confirmed',
      waiver_accepted_at: null,
      created_at: '2026-12-01T08:00:00Z',
      profile: PREVIEW_PROFILES[0],
    },
    {
      id: 'pp-2',
      plan_id: 'preview-plan-1',
      user_id: 'preview-host-4',
      role: 'guest',
      status: 'confirmed',
      waiver_accepted_at: null,
      created_at: '2026-12-01T09:00:00Z',
      profile: PREVIEW_PROFILES[3],
    },
  ],
  'preview-plan-2': [
    {
      id: 'pp-3',
      plan_id: 'preview-plan-2',
      user_id: 'preview-host-2',
      role: 'host',
      status: 'confirmed',
      waiver_accepted_at: null,
      created_at: '2026-12-02T09:00:00Z',
      profile: PREVIEW_PROFILES[1],
    },
  ],
};

// ============================================================================
// Helpers
// ============================================================================

function matchesDateWindow(startsAtIso: string, windowFilter: DateWindowFilter): boolean {
  if (windowFilter === 'all') return true;
  const start = new Date(startsAtIso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(startOfToday);
  endOfToday.setDate(endOfToday.getDate() + 1);

  if (windowFilter === 'today') {
    return start >= startOfToday && start < endOfToday;
  }

  if (windowFilter === 'this_week') {
    const endOfWeek = new Date(startOfToday);
    endOfWeek.setDate(endOfWeek.getDate() + 7);
    return start >= startOfToday && start < endOfWeek;
  }

  if (windowFilter === 'this_weekend') {
    const day = start.getDay();
    const diffDays = (start.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= 7 && (day === 0 || day === 6);
  }

  return true;
}

// ============================================================================
// Public Service Functions
// ============================================================================

export async function closeExpiredPlans(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const nowMs = Date.now();
    for (const plan of previewPlansStore) {
      if ((plan.status === 'open' || plan.status === 'full') && isPlanClosed(plan, nowMs)) {
        plan.status = 'closed';
        const participants = previewParticipantsStore[plan.id];
        if (participants) {
          for (const p of participants) {
            if (p.status === 'approved_pending_payment') {
              p.status = 'expired';
              p.payment_hold_expires_at = null;
            }
          }
        }
      }
    }
    return;
  }

  try {
    await supabase.rpc('close_expired_plans');
  } catch {
    // Non-blocking fallback if migration 008 is not applied yet
  }
}

export async function fetchPlans(filters: FetchPlansFilters = {}): Promise<PlanWithMeta[]> {
  await closeExpiredPlans();

  if (!isSupabaseConfigured || !supabase) {
    return previewPlansStore.filter((plan) => {
      if (plan.status === 'draft' || plan.status === 'cancelled') return false;
      if (!filters.includeClosed && isPlanClosed(plan)) return false;
      if (filters.category && filters.category !== 'all' && plan.category !== filters.category) {
        return false;
      }
      if (filters.hostId && plan.host_id !== filters.hostId) return false;
      if (filters.pricing === 'free' && plan.is_paid) return false;
      if (filters.pricing === 'paid' && !plan.is_paid) return false;
      if (filters.ageFilter === 'open_all_ages' && (plan.min_age != null || plan.max_age != null)) {
        return false;
      }
      if (filters.ageFilter === '18+' && (plan.min_age == null || plan.min_age < 18)) {
        return false;
      }
      if (filters.ageFilter === '21+' && (plan.min_age == null || plan.min_age < 21)) {
        return false;
      }
      if (filters.dateWindow && !matchesDateWindow(plan.starts_at, filters.dateWindow)) {
        return false;
      }
      if (filters.cityArea?.trim()) {
        const needle = filters.cityArea.trim().toLowerCase();
        const hay = `${plan.city} ${plan.area ?? ''} ${plan.location_name}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (filters.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        const hay = `${plan.title} ${plan.description ?? ''} ${plan.location_name} ${plan.host.full_name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  const buildPlansQuery = (includeV2ProfileFields: boolean) => {
    const hostSelect = includeV2ProfileFields
      ? 'id, full_name, username, avatar_url, bio, city, area, occupation_or_college, instagram_handle, linkedin_url, languages, interests, hosted_count, attended_count'
      : 'id, full_name, username, avatar_url, bio, city, area, interests, hosted_count, attended_count';

    let q = supabase!
      .from('plans')
      .select(
        `
        *,
        host:profiles!plans_host_id_fkey(${hostSelect})
      `
      )
      .in(
        'status',
        filters.includeClosed
          ? ['open', 'full', 'in_progress', 'closed']
          : ['open', 'full', 'in_progress']
      )
      .order('starts_at', { ascending: true });

    if (filters.category && filters.category !== 'all') {
      q = q.eq('category', filters.category);
    }
    if (filters.hostId) {
      q = q.eq('host_id', filters.hostId);
    }
    if (filters.pricing === 'free') {
      q = q.eq('is_paid', false);
    } else if (filters.pricing === 'paid') {
      q = q.eq('is_paid', true);
    }
    return q;
  };

  let { data, error } = await buildPlansQuery(true);
  if (error) {
    const fallback = await buildPlansQuery(false);
    data = fallback.data;
    error = fallback.error;
  }
  if (error || !data) {
    return [];
  }

  // Separately fetch participant seat counts (non-fatal if RLS/migration is pending)
  const planIds = (data as Array<{ id: string }>).map((r) => r.id);
  const participantsByPlan = new Map<
    string,
    Array<{ role: string; status: ParticipantStatus; payment_hold_expires_at?: string | null }>
  >();

  if (planIds.length > 0) {
    let { data: partRows, error: partErr } = await supabase
      .from('plan_participants')
      .select('plan_id, role, status, payment_hold_expires_at')
      .in('plan_id', planIds);

    if (partErr) {
      const partFallback = await supabase
        .from('plan_participants')
        .select('plan_id, role, status')
        .in('plan_id', planIds);
      partRows = partFallback.data as typeof partRows;
      partErr = partFallback.error;
    }

    if (!partErr && partRows) {
      for (const p of partRows as Array<{
        plan_id: string;
        role: string;
        status: ParticipantStatus;
        payment_hold_expires_at?: string | null;
      }>) {
        const list = participantsByPlan.get(p.plan_id) ?? [];
        list.push(p);
        participantsByPlan.set(p.plan_id, list);
      }
    }
  }

  const nowMs = Date.now();
  const mapped: PlanWithMeta[] = (data as Array<Record<string, unknown>>).map((row) => {
    const participants = participantsByPlan.get(String(row.id)) ?? [];
    const guestHeld = participants.filter(
      (p) =>
        p.role === 'guest' &&
        (p.status === 'confirmed' ||
          (p.status === 'approved_pending_payment' &&
            (!p.payment_hold_expires_at ||
              new Date(p.payment_hold_expires_at).getTime() > nowMs)))
    ).length;
    const confirmedCount = participants.filter(
      (p) => p.role === 'guest' && p.status === 'confirmed'
    ).length;

    const hostRaw = row.host as PlanWithMeta['host'] | null;
    return {
      ...(row as unknown as Plan),
      host: hostRaw ?? {
        id: String(row.host_id),
        full_name: 'PlanMate Host',
        username: null,
        avatar_url: null,
        city: null,
        area: null,
        hosted_count: 0,
        attended_count: 0,
      },
      occupied_seats: guestHeld,
      confirmed_count: confirmedCount,
      is_sample_preview: false,
    };
  });

  return mapped.filter((plan) => {
    if (!filters.includeClosed && isPlanClosed(plan)) {
      return false;
    }
    if (filters.dateWindow && !matchesDateWindow(plan.starts_at, filters.dateWindow)) {
      return false;
    }
    if (filters.ageFilter === 'open_all_ages' && (plan.min_age != null || plan.max_age != null)) {
      return false;
    }
    if (filters.ageFilter === '18+' && (plan.min_age == null || plan.min_age < 18)) {
      return false;
    }
    if (filters.ageFilter === '21+' && (plan.min_age == null || plan.min_age < 21)) {
      return false;
    }
    if (filters.cityArea?.trim()) {
      const needle = filters.cityArea.trim().toLowerCase();
      const hay = `${plan.city} ${plan.area ?? ''} ${plan.location_name}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      const hay = `${plan.title} ${plan.description ?? ''} ${plan.location_name} ${plan.host.full_name ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export async function fetchPeople(filters: FetchPeopleFilters = {}): Promise<Profile[]> {
  if (!isSupabaseConfigured || !supabase) {
    return PREVIEW_PROFILES.filter((person) => {
      if (
        filters.category &&
        filters.category !== 'all' &&
        !person.interests.includes(filters.category)
      ) {
        return false;
      }
      if (filters.cityArea?.trim()) {
        const needle = filters.cityArea.trim().toLowerCase();
        const hay = `${person.city ?? ''} ${person.area ?? ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (filters.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        const hay = `${person.full_name ?? ''} ${person.username ?? ''} ${person.bio ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  let query = supabase
    .from('profiles')
    .select('*')
    .order('hosted_count', { ascending: false })
    .order('attended_count', { ascending: false })
    .limit(48);

  if (filters.category && filters.category !== 'all') {
    query = query.contains('interests', [filters.category]);
  }

  const { data, error } = await query;
  if (error || !data) {
    return [];
  }

  return (data as Profile[]).filter((person) => {
    if (filters.cityArea?.trim()) {
      const needle = filters.cityArea.trim().toLowerCase();
      const hay = `${person.city ?? ''} ${person.area ?? ''}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      const hay = `${person.full_name ?? ''} ${person.username ?? ''} ${person.bio ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

const SAMPLE_ID_ALIAS: Record<string, string> = {
  'sample-trail-run': 'preview-plan-1',
  'sample-systems-reading': 'preview-plan-2',
  'sample-ceramic-wheel': 'preview-plan-3',
  'sample-rooftop-cinema': 'preview-plan-5',
};

function releasePreviewExpiredHolds(planId: string): void {
  const plan = previewPlansStore.find((p) => p.id === planId);
  if (!plan) return;
  const list = previewParticipantsStore[planId] ?? [];
  const nowMs = Date.now();
  let released = 0;

  for (const p of list) {
    if (
      p.role === 'guest' &&
      p.status === 'approved_pending_payment' &&
      p.payment_hold_expires_at &&
      new Date(p.payment_hold_expires_at).getTime() < nowMs
    ) {
      p.status = 'cancelled';
      p.payment_hold_expires_at = null;
      released += 1;
    }
  }

  if (released > 0) {
    plan.occupied_seats = Math.max(0, plan.occupied_seats - released);
    if (plan.status === 'full' && plan.occupied_seats < plan.capacity) {
      plan.status = 'open';
    }
  }
}

export async function fetchPlanById(
  planId: string,
  currentUserId?: string | null
): Promise<PlanDetailData | null> {
  await closeExpiredPlans();

  if (!isSupabaseConfigured || !supabase) {
    const resolvedId = SAMPLE_ID_ALIAS[planId] ?? planId;
    releasePreviewExpiredHolds(resolvedId);
    const found = previewPlansStore.find((p) => p.id === resolvedId);
    if (!found) return null;
    const participants = previewParticipantsStore[resolvedId] ?? [
      {
        id: `pp-host-${resolvedId}`,
        plan_id: resolvedId,
        user_id: found.host_id,
        role: 'host',
        status: 'confirmed',
        waiver_accepted_at: null,
        payment_hold_expires_at: null,
        created_at: found.created_at,
        profile: found.host,
      },
    ];
    const currentUserParticipant = currentUserId
      ? participants.find((p) => p.user_id === currentUserId) ?? null
      : null;

    return {
      plan: { ...found },
      participants: [...participants],
      currentUserParticipant,
    };
  }

  let { data: planRow, error: planError } = await supabase
    .from('plans')
    .select(
      `
      *,
      host:profiles!plans_host_id_fkey(id, full_name, username, avatar_url, banner_url, preset_banner, bio, city, area, date_of_birth, occupation_or_college, instagram_handle, linkedin_url, twitter_handle, website_url, languages, interests, prompts, hosted_count, attended_count)
    `
    )
    .eq('id', planId)
    .maybeSingle();

  if (planError) {
    const fallback = await supabase
      .from('plans')
      .select(
        `
        *,
        host:profiles!plans_host_id_fkey(id, full_name, username, avatar_url, bio, city, area, interests, hosted_count, attended_count)
      `
      )
      .eq('id', planId)
      .maybeSingle();
    planRow = fallback.data;
    planError = fallback.error;
  }

  if (planError || !planRow) {
    return null;
  }

  let { data: participantRows, error: partErr } = await supabase
    .from('plan_participants')
    .select(
      `
      *,
      profile:profiles!plan_participants_user_id_fkey(id, full_name, username, avatar_url, banner_url, preset_banner, bio, city, area, date_of_birth, occupation_or_college, instagram_handle, linkedin_url, twitter_handle, website_url, languages, interests, prompts, hosted_count, attended_count)
    `
    )
    .eq('plan_id', planId)
    .order('created_at', { ascending: true });

  if (partErr) {
    const fallbackPart = await supabase
      .from('plan_participants')
      .select(
        `
        *,
        profile:profiles!plan_participants_user_id_fkey(id, full_name, username, avatar_url, bio, city, area, interests, hosted_count, attended_count)
      `
      )
      .eq('plan_id', planId)
      .order('created_at', { ascending: true });
    participantRows = fallbackPart.data;
  }

  const participants = ((participantRows as ParticipantWithProfile[] | null) ?? []).map((p) => ({
    ...p,
    profile: p.profile ?? {
      id: p.user_id,
      full_name: 'PlanMate Member',
      username: null,
      avatar_url: null,
      city: null,
      area: null,
      hosted_count: 0,
      attended_count: 0,
    },
  }));

  const nowMs = Date.now();
  const guestHeld = participants.filter(
    (p) =>
      p.role === 'guest' &&
      (p.status === 'confirmed' ||
        (p.status === 'approved_pending_payment' &&
          (!p.payment_hold_expires_at ||
            new Date(p.payment_hold_expires_at).getTime() > nowMs)))
  ).length;
  const confirmedCount = participants.filter(
    (p) => p.role === 'guest' && p.status === 'confirmed'
  ).length;

  const raw = planRow as unknown as Plan & { host: PlanWithMeta['host'] | null };
  const resolvedHost: PlanWithMeta['host'] = raw.host ?? {
    id: raw.host_id,
    full_name: 'PlanMate Host',
    username: null,
    avatar_url: null,
    city: null,
    area: null,
    hosted_count: 0,
    attended_count: 0,
  };

  if (!participants.some((p) => p.user_id === raw.host_id)) {
    participants.unshift({
      id: `pp-host-${raw.id}`,
      plan_id: raw.id,
      user_id: raw.host_id,
      role: 'host',
      status: 'confirmed',
      waiver_accepted_at: null,
      payment_hold_expires_at: null,
      ticket_code: `PM-${raw.id.slice(0, 6).toUpperCase()}`,
      created_at: raw.created_at,
      profile: resolvedHost,
    });
  }

  const plan: PlanWithMeta = {
    ...raw,
    host: resolvedHost,
    occupied_seats: guestHeld,
    confirmed_count: confirmedCount,
    is_sample_preview: false,
  };

  const currentUserParticipant = currentUserId
    ? participants.find((p) => p.user_id === currentUserId) ?? null
    : null;

  return {
    plan,
    participants,
    currentUserParticipant,
  };
}

export async function createPlan(
  payload: CreatePlanPayload
): Promise<{ plan: PlanWithMeta | null; error: string | null }> {
  const platformFeeInr = calculatePlatformFeeInr(payload.isPaid, payload.basePriceInr);
  const basePriceInr = payload.isPaid ? Math.max(0, Math.round(payload.basePriceInr)) : 0;
  // Paid events use instant booking upon payment — no host approval required
  const effectiveRequiresApproval = payload.isPaid ? false : payload.requiresApproval;

  if (!isSupabaseConfigured || !supabase) {
    const newId = `preview-plan-${Date.now()}`;
    const newPlan: PlanWithMeta = {
      id: newId,
      host_id: payload.hostId || 'preview-host-1',
      title: payload.title.trim(),
      category: payload.category,
      cover_image_url: payload.coverImageUrl.trim() || COVER_IMAGE_PRESETS[0].url,
      description: payload.description.trim() || null,
      starts_at: payload.startsAt,
      ends_at: payload.endsAt || null,
      registration_deadline: payload.registrationDeadline || null,
      location_name: payload.locationName.trim(),
      city: payload.city.trim(),
      area: payload.area?.trim() || null,
      map_url: payload.mapUrl?.trim() || null,
      venue_lat: payload.venueLat ?? null,
      venue_lng: payload.venueLng ?? null,
      min_age: payload.minAge ?? null,
      max_age: payload.maxAge ?? null,
      capacity: payload.capacity,
      requires_approval: effectiveRequiresApproval,
      requires_risk_waiver: payload.requiresRiskWaiver,
      is_paid: payload.isPaid,
      base_price_inr: basePriceInr,
      platform_fee_inr: platformFeeInr,
      status: payload.status,
      created_at: new Date().toISOString(),
      host: PREVIEW_PROFILES[0],
      occupied_seats: 0,
      confirmed_count: 0,
      is_sample_preview: true,
    };
    previewPlansStore.unshift(newPlan);
    return { plan: newPlan, error: null };
  }

  const coreInsert = {
    host_id: payload.hostId,
    title: payload.title.trim(),
    category: payload.category,
    cover_image_url: payload.coverImageUrl.trim() || null,
    description: payload.description.trim() || null,
    starts_at: payload.startsAt,
    ends_at: payload.endsAt || null,
    location_name: payload.locationName.trim(),
    city: payload.city.trim(),
    area: payload.area?.trim() || null,
    map_url: payload.mapUrl?.trim() || null,
    capacity: payload.capacity,
    requires_approval: effectiveRequiresApproval,
    requires_risk_waiver: payload.requiresRiskWaiver,
    is_paid: payload.isPaid,
    base_price_inr: basePriceInr,
    platform_fee_inr: platformFeeInr,
    status: payload.status,
  };

  let { data, error } = await supabase
    .from('plans')
    .insert({
      ...coreInsert,
      venue_lat: payload.venueLat ?? null,
      venue_lng: payload.venueLng ?? null,
      min_age: payload.minAge ?? null,
      max_age: payload.maxAge ?? null,
      registration_deadline: payload.registrationDeadline || null,
    })
    .select()
    .single();

  // Graceful fallback if 006_v2_profiles_age_maps_tickets.sql hasn't been applied yet
  if (error && error.message.toLowerCase().includes('schema cache')) {
    const retry = await supabase
      .from('plans')
      .insert(coreInsert)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    return { plan: null, error: error?.message ?? 'Failed to create plan.' };
  }

  const full = await fetchPlanById((data as Plan).id, payload.hostId);
  return { plan: full?.plan ?? null, error: null };
}

function isPlanFullErrorMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes('plan_full') || lower.includes('full capacity');
}

export async function requestToJoinPlan(
  planId: string,
  waiverAccepted: boolean,
  previewUser?: { id: string; name: string }
): Promise<{ participant: PlanParticipant | null; error: string | null; isPlanFull?: boolean }> {
  if (!isSupabaseConfigured || !supabase) {
    const resolvedId = SAMPLE_ID_ALIAS[planId] ?? planId;
    releasePreviewExpiredHolds(resolvedId);
    const plan = previewPlansStore.find((p) => p.id === resolvedId);
    if (!plan) {
      return { participant: null, error: 'Plan not found.' };
    }
    if (isPlanClosed(plan)) {
      plan.status = plan.status === 'completed' || plan.status === 'cancelled' ? plan.status : 'closed';
      return {
        participant: null,
        error: 'Registrations are closed — this event has passed its deadline.',
      };
    }
    if (plan.status === 'full' || plan.occupied_seats >= plan.capacity) {
      plan.status = 'full';
      return {
        participant: null,
        error: 'This plan has reached full capacity.',
        isPlanFull: true,
      };
    }
    if (plan.status !== 'open') {
      return { participant: null, error: `Plan is not open (status: ${plan.status}).` };
    }
    if (plan.requires_risk_waiver && !waiverAccepted) {
      return { participant: null, error: 'Please accept the activity risk waiver before joining.' };
    }

    const nextStatus: ParticipantStatus = plan.is_paid
      ? 'approved_pending_payment'
      : plan.requires_approval
        ? 'requested'
        : 'confirmed';

    const holdExpiresAt =
      nextStatus === 'approved_pending_payment'
        ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
        : null;

    const uid = previewUser?.id ?? 'preview-user';
    const uname = previewUser?.name ?? 'Preview Member';
    const list = (previewParticipantsStore[resolvedId] = previewParticipantsStore[resolvedId] ?? []);
    const existing = list.find((p) => p.user_id === uid);

    const record: ParticipantWithProfile = existing ?? {
      id: `pp-preview-${Date.now()}`,
      plan_id: resolvedId,
      user_id: uid,
      role: 'guest',
      status: nextStatus,
      waiver_accepted_at: plan.requires_risk_waiver ? new Date().toISOString() : null,
      payment_hold_expires_at: holdExpiresAt,
      ticket_code: nextStatus === 'confirmed' ? generatePreviewTicketCode() : null,
      created_at: new Date().toISOString(),
      profile: {
        id: uid,
        full_name: uname,
        username: 'preview_member',
        avatar_url: null,
        city: 'Mumbai',
        area: 'Bandra',
        hosted_count: 1,
        attended_count: 3,
      },
    };

    record.status = nextStatus;
    record.payment_hold_expires_at = holdExpiresAt;
    if (nextStatus === 'confirmed' && !record.ticket_code) {
      record.ticket_code = generatePreviewTicketCode();
    }
    if (!existing) {
      list.push(record);
    }

    if (nextStatus === 'approved_pending_payment' || nextStatus === 'confirmed') {
      plan.occupied_seats += 1;
      if (nextStatus === 'confirmed') {
        plan.confirmed_count += 1;
      }
      if (plan.occupied_seats >= plan.capacity) {
        plan.status = 'full';
      }
    }

    if (nextStatus === 'requested') {
      addPreviewNotification({
        type: 'request_pending',
        title: 'Request sent — pending approval',
        body: `Your request for "${plan.title}" has been sent and is pending host approval.`,
        link: `/plans/${plan.id}`,
      });
    }

    return { participant: record, error: null };
  }

  const { data, error } = await supabase.rpc('request_to_join_plan', {
    p_plan_id: planId,
    p_waiver_accepted: waiverAccepted,
  });

  if (error) {
    if (isPlanFullErrorMessage(error.message)) {
      return {
        participant: null,
        error: 'This plan has reached full capacity.',
        isPlanFull: true,
      };
    }
    const cleaned = error.message
      .replace(/^AGE_REQUIRED:\s*/i, '')
      .replace(/^AGE_RESTRICTED:\s*/i, '')
      .replace(/^EVENT_CLOSED:\s*/i, '');
    return { participant: null, error: cleaned };
  }

  const participant = data as PlanParticipant;
  if (participant.status === 'requested') {
    void (async () => {
      const [{ data: planMeta }, { data: applicantProfile }] = await Promise.all([
        supabase.from('plans').select('host_id').eq('id', participant.plan_id).maybeSingle(),
        supabase
          .from('profiles')
          .select('full_name, username')
          .eq('id', participant.user_id)
          .maybeSingle(),
      ]);

      if (planMeta?.host_id) {
        void sendPlanStatusEmail({
          recipientUserId: planMeta.host_id,
          planId: participant.plan_id,
          status: 'host_new_request',
          applicantName: applicantProfile?.full_name ?? null,
          applicantUsername: applicantProfile?.username ?? null,
        });
      }

      void sendPlanStatusEmail({
        recipientUserId: participant.user_id,
        planId: participant.plan_id,
        status: 'request_pending',
      });
    })();
  } else if (
    participant.status === 'confirmed' ||
    participant.status === 'approved_pending_payment'
  ) {
    void sendPlanStatusEmail({
      recipientUserId: participant.user_id,
      planId: participant.plan_id,
      status: participant.status,
      ticketCode: participant.ticket_code,
    });

    if (participant.status === 'confirmed') {
      void (async () => {
        const [{ data: planMeta }, { data: attendeeProfile }] = await Promise.all([
          supabase.from('plans').select('host_id').eq('id', participant.plan_id).maybeSingle(),
          supabase
            .from('profiles')
            .select('full_name, username')
            .eq('id', participant.user_id)
            .maybeSingle(),
        ]);
        if (planMeta?.host_id) {
          void sendPlanStatusEmail({
            recipientUserId: planMeta.host_id,
            planId: participant.plan_id,
            status: 'host_new_attendee',
            applicantName: attendeeProfile?.full_name ?? null,
            applicantUsername: attendeeProfile?.username ?? null,
          });
        }
      })();
    }
  }

  return { participant, error: null };
}

export async function decideJoinRequest(
  participantId: string,
  decision: 'approved' | 'declined'
): Promise<{ participant: PlanParticipant | null; error: string | null; isPlanFull?: boolean }> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      participant: null,
      error: 'Host approval actions require a live Supabase connection.',
    };
  }

  const rpcDecision = decision === 'approved' ? 'approve' : 'decline';
  const { data, error } = await supabase.rpc('decide_join_request', {
    p_participant_id: participantId,
    p_decision: rpcDecision,
  });

  if (error) {
    if (isPlanFullErrorMessage(error.message)) {
      return {
        participant: null,
        error: 'This plan has reached full capacity.',
        isPlanFull: true,
      };
    }
    const cleaned = error.message
      .replace(/^AGE_REQUIRED:\s*/i, '')
      .replace(/^AGE_RESTRICTED:\s*/i, '')
      .replace(/^EVENT_CLOSED:\s*/i, '');
    return { participant: null, error: cleaned };
  }

  const participant = data as PlanParticipant;
  if (participant.status === 'confirmed') {
    void sendPlanStatusEmail({
      recipientUserId: participant.user_id,
      planId: participant.plan_id,
      status: 'request_approved',
      ticketCode: participant.ticket_code,
    });
  } else if (participant.status === 'approved_pending_payment') {
    void sendPlanStatusEmail({
      recipientUserId: participant.user_id,
      planId: participant.plan_id,
      status: 'approved_pending_payment',
      ticketCode: participant.ticket_code,
    });
  } else if (participant.status === 'declined') {
    void sendPlanStatusEmail({
      recipientUserId: participant.user_id,
      planId: participant.plan_id,
      status: 'request_declined',
    });
  }

  return { participant, error: null };
}

export async function cancelOrLeavePlan(
  planId: string,
  options: { asHost?: boolean; nextStatus?: PlanStatus; userId?: string } = {}
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured || !supabase) {
    const target = previewPlansStore.find((p) => p.id === planId);
    if (options.asHost && target) {
      target.status = options.nextStatus ?? 'cancelled';
      return { error: null };
    }
    return { error: 'This action requires a live Supabase connection.' };
  }

  if (options.asHost) {
    const targetStatus = options.nextStatus ?? 'cancelled';
    const { error } = await supabase
      .from('plans')
      .update({ status: targetStatus })
      .eq('id', planId);

    if (!error && targetStatus === 'cancelled') {
      void (async () => {
        const { data: affected } = await supabase
          .from('plan_participants')
          .select('user_id')
          .eq('plan_id', planId)
          .eq('role', 'guest')
          .in('status', ['requested', 'approved_pending_payment', 'confirmed']);
        for (const row of (affected as Array<{ user_id: string }> | null) ?? []) {
          void sendPlanStatusEmail({
            recipientUserId: row.user_id,
            planId,
            status: 'plan_cancelled',
          });
        }
      })();
    }

    return { error: error?.message ?? null };
  }

  if (!options.userId) {
    return { error: 'User ID is required to cancel participation.' };
  }

  const { error } = await supabase
    .from('plan_participants')
    .update({ status: 'cancelled' })
    .eq('plan_id', planId)
    .eq('user_id', options.userId)
    .eq('role', 'guest');

  return { error: error?.message ?? null };
}

export function confirmPreviewParticipantSeat(
  planId: string,
  userId: string,
  userName: string
): void {
  const plan = previewPlansStore.find((p) => p.id === planId);
  const existingList = previewParticipantsStore[planId] ?? [];
  const existing = existingList.find((p) => p.user_id === userId);

  if (existing) {
    existing.status = 'confirmed';
    existing.payment_hold_expires_at = null;
    if (!existing.ticket_code) {
      existing.ticket_code = generatePreviewTicketCode();
    }
  } else {
    previewParticipantsStore[planId] = [
      ...existingList,
      {
        id: `pp-sim-${Date.now()}`,
        plan_id: planId,
        user_id: userId,
        role: 'guest',
        status: 'confirmed',
        waiver_accepted_at: null,
        ticket_code: generatePreviewTicketCode(),
        created_at: new Date().toISOString(),
        profile: {
          id: userId,
          full_name: userName,
          username: 'preview_member',
          avatar_url: null,
          city: 'Mumbai',
          area: 'Powai',
          hosted_count: 1,
          attended_count: 3,
        },
      },
    ];
    if (plan) {
      plan.occupied_seats = Math.min(plan.capacity, plan.occupied_seats + 1);
      plan.confirmed_count = Math.min(plan.capacity, plan.confirmed_count + 1);
    }
  }
}

export function markPreviewPlanCompleted(planId: string): void {
  const plan = previewPlansStore.find((p) => p.id === planId);
  if (plan) {
    plan.status = 'completed';
  }
}

export interface DashboardPlanItem {
  plan: PlanWithMeta;
  userRole: 'host' | 'guest';
  userStatus: ParticipantStatus;
  ticketCode?: string | null;
}

export interface HostPendingRequestItem {
  participantId: string;
  planId: string;
  planTitle: string;
  guest: ParticipantWithProfile['profile'];
  createdAt: string;
}

export interface DashboardData {
  upcomingAndActive: DashboardPlanItem[];
  hostPendingRequests: HostPendingRequestItem[];
  completedPlans: DashboardPlanItem[];
}

export async function fetchDashboardData(userId: string | null): Promise<DashboardData> {
  await closeExpiredPlans();

  if (!isSupabaseConfigured || !supabase || !userId) {
    const upcomingAndActive: DashboardPlanItem[] = (
      [
        {
          plan: previewPlansStore[1],
          userRole: 'guest' as const,
          userStatus: 'approved_pending_payment' as const,
        },
        {
          plan: previewPlansStore[0],
          userRole: 'host' as const,
          userStatus: 'confirmed' as const,
          ticketCode: 'PM-HOST01',
        },
      ] satisfies DashboardPlanItem[]
    ).filter((item) => item.plan && !isPlanClosed(item.plan));

    const completedFromStore = previewPlansStore
      .filter((p) => isPlanClosed(p) && p.status !== 'cancelled')
      .map((plan) => ({
        plan,
        userRole: 'host' as const,
        userStatus: 'confirmed' as ParticipantStatus,
        ticketCode: 'PM-DONE01',
      }));

    const fallbackCompleted: DashboardPlanItem = {
      plan: {
        ...previewPlansStore[3],
        id: 'preview-plan-completed-1',
        title: 'Yeoor Hills Morning Birding & Sketch Walk',
        status: 'completed',
      },
      userRole: 'guest',
      userStatus: 'confirmed',
      ticketCode: 'PM-YEOOR1',
    };

    const hostPendingRequests: HostPendingRequestItem[] = [
      {
        participantId: 'pp-req-preview-1',
        planId: previewPlansStore[0].id,
        planTitle: previewPlansStore[0].title,
        guest: PREVIEW_PROFILES[2],
        createdAt: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
      },
    ];

    return {
      upcomingAndActive,
      hostPendingRequests,
      completedPlans:
        completedFromStore.length > 0 ? completedFromStore : [fallbackCompleted],
    };
  }

  let { data: myRows, error: myRowsErr } = await supabase
    .from('plan_participants')
    .select(
      `
      role,
      status,
      ticket_code,
      plan:plans(
        *,
        host:profiles!plans_host_id_fkey(id, full_name, username, avatar_url, bio, city, area, occupation_or_college, instagram_handle, linkedin_url, languages, interests, hosted_count, attended_count)
      )
    `
    )
    .eq('user_id', userId)
    .in('status', ['requested', 'approved_pending_payment', 'confirmed']);

  if (myRowsErr) {
    const fallbackRows = await supabase
      .from('plan_participants')
      .select(
        `
        role,
        status,
        plan:plans(
          *,
          host:profiles!plans_host_id_fkey(id, full_name, username, avatar_url, bio, city, area, interests, hosted_count, attended_count)
        )
      `
      )
      .eq('user_id', userId)
      .in('status', ['requested', 'approved_pending_payment', 'confirmed']);
    myRows = fallbackRows.data as typeof myRows;
  }

  const upcomingAndActive: DashboardPlanItem[] = [];
  const completedPlans: DashboardPlanItem[] = [];

  for (const row of (myRows as Array<{
    role: 'host' | 'guest';
    status: ParticipantStatus;
    ticket_code?: string | null;
    plan: (Plan & { host: PlanWithMeta['host'] }) | null;
  }> | null) ?? []) {
    if (!row.plan) continue;
    const item: DashboardPlanItem = {
      plan: {
        ...row.plan,
        occupied_seats: 0,
        confirmed_count: 0,
      },
      userRole: row.role,
      userStatus: row.status,
      ticketCode: row.ticket_code ?? null,
    };
    if (isPlanClosed(row.plan) && row.plan.status !== 'cancelled') {
      completedPlans.push(item);
    } else if (row.plan.status !== 'cancelled') {
      upcomingAndActive.push(item);
    }
  }

  let { data: hostedPlans, error: hostedErr } = await supabase
    .from('plans')
    .select(
      `
      *,
      host:profiles!plans_host_id_fkey(id, full_name, username, avatar_url, bio, city, area, occupation_or_college, instagram_handle, linkedin_url, languages, interests, hosted_count, attended_count)
    `
    )
    .eq('host_id', userId)
    .order('starts_at', { ascending: true });

  if (hostedErr) {
    const fallbackHosted = await supabase
      .from('plans')
      .select(
        `
        *,
        host:profiles!plans_host_id_fkey(id, full_name, username, avatar_url, bio, city, area, interests, hosted_count, attended_count)
      `
      )
      .eq('host_id', userId)
      .order('starts_at', { ascending: true });
    hostedPlans = fallbackHosted.data;
  }

  const seenPlanIds = new Set<string>([
    ...upcomingAndActive.map((i) => i.plan.id),
    ...completedPlans.map((i) => i.plan.id),
  ]);

  for (const hp of (hostedPlans as Array<Plan & { host: PlanWithMeta['host'] }> | null) ?? []) {
    if (seenPlanIds.has(hp.id) || hp.status === 'cancelled') continue;
    seenPlanIds.add(hp.id);
    const item: DashboardPlanItem = {
      plan: {
        ...hp,
        occupied_seats: 0,
        confirmed_count: 0,
      },
      userRole: 'host',
      userStatus: 'confirmed',
      ticketCode: `PM-${hp.id.slice(0, 6).toUpperCase()}`,
    };
    if (isPlanClosed(hp)) {
      completedPlans.push(item);
    } else {
      upcomingAndActive.push(item);
    }
  }

  const hostedIds = ((hostedPlans as Array<{ id: string; title: string }> | null) ?? []).map(
    (p) => p.id
  );
  const titleByPlanId = new Map(
    ((hostedPlans as Array<{ id: string; title: string }> | null) ?? []).map((p) => [
      p.id,
      p.title,
    ])
  );

  let hostPendingRequests: HostPendingRequestItem[] = [];
  if (hostedIds.length > 0) {
    let { data: reqRows, error: reqErr } = await supabase
      .from('plan_participants')
      .select(
        `
        id,
        plan_id,
        user_id,
        created_at,
        guest:profiles!plan_participants_user_id_fkey(id, full_name, username, avatar_url, banner_url, preset_banner, bio, city, area, date_of_birth, occupation_or_college, instagram_handle, linkedin_url, twitter_handle, website_url, languages, interests, prompts, hosted_count, attended_count)
      `
      )
      .in('plan_id', hostedIds)
      .eq('role', 'guest')
      .eq('status', 'requested')
      .order('created_at', { ascending: false });

    if (reqErr) {
      const fallbackReq = await supabase
        .from('plan_participants')
        .select(
          `
          id,
          plan_id,
          user_id,
          created_at,
          guest:profiles!plan_participants_user_id_fkey(id, full_name, username, avatar_url, bio, city, area, interests, hosted_count, attended_count)
        `
        )
        .in('plan_id', hostedIds)
        .eq('role', 'guest')
        .eq('status', 'requested')
        .order('created_at', { ascending: false });
      reqRows = fallbackReq.data as typeof reqRows;
    }

    hostPendingRequests = (
      (reqRows as Array<{
        id: string;
        plan_id: string;
        user_id: string;
        created_at: string;
        guest: ParticipantWithProfile['profile'] | null;
      }> | null) ?? []
    ).map((r) => ({
      participantId: r.id,
      planId: r.plan_id,
      planTitle: titleByPlanId.get(r.plan_id) ?? 'Hosted Plan',
      guest: r.guest ?? {
        id: r.user_id,
        full_name: 'PlanMate Member',
        username: null,
        avatar_url: null,
        city: null,
        area: null,
        hosted_count: 0,
        attended_count: 0,
      },
      createdAt: r.created_at,
    }));
  }

  return {
    upcomingAndActive,
    hostPendingRequests,
    completedPlans,
  };
}

export interface UpdatePlanDetailsPayload {
  existingPlan: PlanWithMeta;
  confirmedCount: number;
  title: string;
  description: string;
  category: ApprovedCategory;
  coverImageUrl: string | null;
  startsAt: string;
  endsAt: string | null;
  registrationDeadline: string | null;
  locationName: string;
  area: string | null;
  city: string;
  mapUrl: string | null;
  capacity: number;
  minAge: number | null;
  maxAge: number | null;
  requiresApproval: boolean;
}

export async function updatePlanDetails(
  payload: UpdatePlanDetailsPayload
): Promise<{ plan: PlanWithMeta | null; changes: string[]; error: string | null }> {
  const prev = payload.existingPlan;

  if (payload.capacity < Math.max(2, payload.confirmedCount)) {
    return {
      plan: null,
      changes: [],
      error: `Capacity cannot be lower than confirmed participants (${payload.confirmedCount}).`,
    };
  }

  const changes: string[] = [];
  if (payload.title !== prev.title) {
    changes.push(`Title updated to "${payload.title}"`);
  }
  if (payload.category !== prev.category) {
    changes.push(`Category changed to ${payload.category}`);
  }
  if (new Date(payload.startsAt).getTime() !== new Date(prev.starts_at).getTime()) {
    const formatted = new Date(payload.startsAt).toLocaleString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
    changes.push(`Date/time changed to ${formatted}`);
  }
  if (
    payload.locationName !== prev.location_name ||
    (payload.area ?? null) !== (prev.area ?? null) ||
    payload.city !== prev.city
  ) {
    changes.push(
      `Location updated to ${[payload.locationName, payload.area, payload.city]
        .filter(Boolean)
        .join(', ')}`
    );
  }
  if (payload.capacity !== prev.capacity) {
    changes.push(
      payload.capacity > prev.capacity
        ? `Capacity increased to ${payload.capacity} spots`
        : `Capacity adjusted to ${payload.capacity} spots`
    );
  }
  if (payload.description !== (prev.description ?? '')) {
    changes.push('Description updated');
  }
  if ((payload.registrationDeadline ?? null) !== (prev.registration_deadline ?? null)) {
    changes.push('Registration deadline updated');
  }

  const shouldReopen =
    prev.status === 'full' &&
    payload.capacity > prev.occupied_seats &&
    !isPlanClosed({ ...prev, starts_at: payload.startsAt, registration_deadline: payload.registrationDeadline });

  const nextStatus: PlanStatus = shouldReopen ? 'open' : prev.status;

  if (!isSupabaseConfigured || !supabase) {
    const target = previewPlansStore.find((p) => p.id === prev.id);
    if (target) {
      target.title = payload.title;
      target.description = payload.description || null;
      target.category = payload.category;
      target.cover_image_url = payload.coverImageUrl;
      target.starts_at = payload.startsAt;
      target.ends_at = payload.endsAt;
      target.registration_deadline = payload.registrationDeadline;
      target.location_name = payload.locationName;
      target.area = payload.area;
      target.city = payload.city;
      target.map_url = payload.mapUrl;
      target.capacity = payload.capacity;
      target.min_age = payload.minAge;
      target.max_age = payload.maxAge;
      target.requires_approval = payload.requiresApproval;
      target.status = nextStatus;
    }
    if (changes.length > 0) {
      addPreviewNotification({
        type: 'plan_updated',
        title: `Plan Updated: ${payload.title}`,
        body: changes.join(' · '),
        link: `/plans/${prev.id}?focus=status`,
      });
    }
    return { plan: target ?? prev, changes, error: null };
  }

  const coreUpdate = {
    title: payload.title,
    description: payload.description || null,
    category: payload.category,
    cover_image_url: payload.coverImageUrl,
    starts_at: payload.startsAt,
    ends_at: payload.endsAt,
    location_name: payload.locationName,
    area: payload.area,
    city: payload.city,
    map_url: payload.mapUrl,
    capacity: payload.capacity,
    requires_approval: payload.requiresApproval,
    status: nextStatus,
  };

  let { error } = await supabase
    .from('plans')
    .update({
      ...coreUpdate,
      min_age: payload.minAge,
      max_age: payload.maxAge,
      registration_deadline: payload.registrationDeadline,
    })
    .eq('id', prev.id);

  if (error && error.message.toLowerCase().includes('schema cache')) {
    const retry = await supabase.from('plans').update(coreUpdate).eq('id', prev.id);
    error = retry.error;
  }

  if (error) {
    return { plan: null, changes: [], error: error.message };
  }

  if (changes.length > 0) {
    try {
      await supabase.rpc('notify_plan_updated', {
        p_plan_id: prev.id,
        p_changes_summary: changes.join(' · '),
      });
    } catch {
      // Non-blocking if migration 012 is not applied yet
    }

    void sendPlanStatusEmail({
      planId: prev.id,
      status: 'plan_updated',
      changes,
    });
  }

  const refreshed = await fetchPlanById(prev.id, prev.host_id);
  return { plan: refreshed?.plan ?? null, changes, error: null };
}
