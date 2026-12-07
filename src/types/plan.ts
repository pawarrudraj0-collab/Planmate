export type ApprovedCategory =
  | 'Sports & Fitness'
  | 'Tech & Learning'
  | 'Entertainment'
  | 'Outdoor Activities'
  | 'Social & Creative';

export type DiscoveryMode = 'activity-first' | 'people-first';

export interface CategoryMeta {
  id: ApprovedCategory;
  slug: string;
  shortLabel: string;
  description: string;
}

export interface LoopStep {
  number: string;
  title: 'Intent' | 'People' | 'Plan' | 'Activity' | 'Feedback';
  summary: string;
  detail: string;
}

export interface PlanPricing {
  isFree: boolean;
  currency: string;
  baseTicket: number;
  platformFee: number;
}

export interface SamplePlan {
  id: string;
  title: string;
  category: ApprovedCategory;
  dateLabel: string;
  timeLabel: string;
  location: string;
  neighborhood: string;
  imageUrl: string;
  imageAlt: string;
  host: {
    name: string;
    role: string;
    initials: string;
  };
  pricing: PlanPricing;
  spotsTaken: number;
  capacity: number;
  approvalMode: 'Host approval' | 'Open join';
  isSamplePreview: true;
}
