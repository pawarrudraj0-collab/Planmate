export type ApprovedCategory =
  | 'Sports & Fitness'
  | 'Tech & Learning'
  | 'Entertainment'
  | 'Outdoor Activities'
  | 'Social & Creative';

export const APPROVED_CATEGORY_LIST: readonly ApprovedCategory[] = [
  'Sports & Fitness',
  'Tech & Learning',
  'Entertainment',
  'Outdoor Activities',
  'Social & Creative',
] as const;

export type PlanStatus =
  | 'draft'
  | 'open'
  | 'full'
  | 'in_progress'
  | 'closed'
  | 'completed'
  | 'cancelled';

export type ParticipantRole = 'host' | 'guest';

export type ParticipantStatus =
  | 'requested'
  | 'approved_pending_payment'
  | 'confirmed'
  | 'declined'
  | 'cancelled'
  | 'expired';

export type PaymentStatus =
  | 'created'
  | 'authorized'
  | 'captured'
  | 'failed'
  | 'refunded';

export type UserRole = 'member' | 'admin';

export type PresetBannerKey = 'grid' | 'botanical' | 'stripes' | 'dots';

export interface ProfilePrompt {
  question: string;
  answer: string;
}

export interface Profile {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  banner_url?: string | null;
  preset_banner?: PresetBannerKey | string | null;
  bio: string | null;
  city: string | null;
  area: string | null;
  date_of_birth?: string | null;
  occupation_or_college?: string | null;
  instagram_handle?: string | null;
  linkedin_url?: string | null;
  twitter_handle?: string | null;
  website_url?: string | null;
  languages?: string[];
  prompts?: ProfilePrompt[];
  latitude?: number | null;
  longitude?: number | null;
  interests: ApprovedCategory[];
  role: UserRole;
  hosted_count: number;
  attended_count: number;
  created_at: string;
}

export interface Plan {
  id: string;
  host_id: string;
  title: string;
  category: ApprovedCategory;
  cover_image_url: string | null;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  registration_deadline?: string | null;
  location_name: string;
  city: string;
  area: string | null;
  map_url: string | null;
  venue_lat?: number | null;
  venue_lng?: number | null;
  min_age?: number | null;
  max_age?: number | null;
  capacity: number;
  requires_approval: boolean;
  requires_risk_waiver: boolean;
  is_paid: boolean;
  base_price_inr: number;
  platform_fee_inr: number;
  status: PlanStatus;
  created_at: string;
}

export interface PlanParticipant {
  id: string;
  plan_id: string;
  user_id: string;
  role: ParticipantRole;
  status: ParticipantStatus;
  waiver_accepted_at: string | null;
  payment_hold_expires_at?: string | null;
  ticket_code?: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  plan_id: string;
  user_id: string;
  participant_id: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  base_amount_inr: number;
  platform_fee_inr: number;
  total_amount_inr: number;
  status: PaymentStatus;
  idempotency_key: string;
  verified_at: string | null;
  created_at: string;
}

export interface PlanMessage {
  id: string;
  plan_id: string;
  sender_id: string;
  content: string;
  is_host_announcement: boolean;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  plan_id?: string | null;
  type: string;
  title: string;
  body: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface PlanFeedback {
  id: string;
  plan_id: string;
  from_user_id: string;
  to_user_id: string;
  tags: string[];
  note: string | null;
  created_at: string;
}

export interface Report {
  id: string;
  reporter_id: string;
  target_user_id: string | null;
  target_plan_id: string | null;
  reason: string;
  details: string | null;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface Block {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}
