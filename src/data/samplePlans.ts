import type { CategoryMeta, LoopStep, SamplePlan } from '../types/plan';

export const APPROVED_CATEGORIES: CategoryMeta[] = [
  {
    id: 'Sports & Fitness',
    slug: 'sports-fitness',
    shortLabel: 'Sports & Fitness',
    description: 'Morning run clubs, pickup court sessions, bouldering, and cycling.',
  },
  {
    id: 'Tech & Learning',
    slug: 'tech-learning',
    shortLabel: 'Tech & Learning',
    description: 'Systems reading groups, build nights, design critiques, and workshops.',
  },
  {
    id: 'Entertainment',
    slug: 'entertainment',
    shortLabel: 'Entertainment',
    description: 'Indie film screenings, vinyl listening rooms, comedy, and trivia.',
  },
  {
    id: 'Outdoor Activities',
    slug: 'outdoor-activities',
    shortLabel: 'Outdoor Activities',
    description: 'Ridge hikes, sunrise kayaking, botanical walks, and weekend campouts.',
  },
  {
    id: 'Social & Creative',
    slug: 'social-creative',
    shortLabel: 'Social & Creative',
    description: 'Supper clubs, ceramic studios, sketchwalks, and analog photowalks.',
  },
];

export const CORE_LOOP_STEPS: LoopStep[] = [
  {
    number: '01',
    title: 'Intent',
    summary: 'Start with what you actually want to do.',
    detail: 'Pick an activity or share a concrete time, place, and group size.',
  },
  {
    number: '02',
    title: 'People',
    summary: 'Match with compatible attendees.',
    detail: 'Browse Activity-first by default, or switch to People-first discovery anytime.',
  },
  {
    number: '03',
    title: 'Plan',
    summary: 'Clear approvals, capacity & pricing.',
    detail: 'Join requests stay separate from accepted seats and paid bookings—never overbooked.',
  },
  {
    number: '04',
    title: 'Activity',
    summary: 'Show up with the right crew.',
    detail: 'Confirmed participants receive final logistics, venue notes, and check-in details.',
  },
  {
    number: '05',
    title: 'Feedback',
    summary: 'Close the loop after it happens.',
    detail: 'Lightweight post-activity reflections build host trust and better future matches.',
  },
];

export const FEATURED_SAMPLE_PLANS: SamplePlan[] = [
  {
    id: 'sample-trail-run',
    title: 'Marin Headlands Dawn Trail Loop (8 km)',
    category: 'Sports & Fitness',
    dateLabel: 'Sat, May 16',
    timeLabel: '7:00 AM',
    location: 'Rodeo Beach Trailhead',
    neighborhood: 'Marin',
    imageUrl:
      'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=900&q=80',
    imageAlt: 'Trail runners ascending a coastal ridge at sunrise',
    host: {
      name: 'Nadia Okafor',
      role: 'Pace Lead · 5:45/km',
      initials: 'NO',
    },
    pricing: {
      isFree: true,
      currency: 'INR',
      baseTicket: 0,
      platformFee: 0,
    },
    spotsTaken: 9,
    capacity: 12,
    approvalMode: 'Open join',
    isSamplePreview: true,
  },
  {
    id: 'sample-systems-reading',
    title: 'Distributed Systems Paper & Espresso Table',
    category: 'Tech & Learning',
    dateLabel: 'Tue, May 19',
    timeLabel: '6:30 PM',
    location: 'Sightglass Coffee Roasters',
    neighborhood: 'SoMa',
    imageUrl:
      'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=900&q=80',
    imageAlt: 'Small group gathered around a wooden table with notebooks and coffee',
    host: {
      name: 'Arjun Mehta',
      role: 'Staff Engineer',
      initials: 'AM',
    },
    pricing: {
      isFree: false,
      currency: 'INR',
      baseTicket: 350,
      platformFee: 35,
    },
    spotsTaken: 6,
    capacity: 8,
    approvalMode: 'Host approval',
    isSamplePreview: true,
  },
  {
    id: 'sample-ceramic-wheel',
    title: 'Late-Afternoon Wheel Throwing & Tea',
    category: 'Social & Creative',
    dateLabel: 'Sun, May 17',
    timeLabel: '4:00 PM',
    location: 'Clayroom Studio Annex',
    neighborhood: 'Mission',
    imageUrl:
      'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=900&q=80',
    imageAlt: 'Hands shaping wet clay on a pottery wheel in warm studio light',
    host: {
      name: 'Clara Lindqvist',
      role: 'Ceramicist',
      initials: 'CL',
    },
    pricing: {
      isFree: false,
      currency: 'INR',
      baseTicket: 1200,
      platformFee: 120,
    },
    spotsTaken: 7,
    capacity: 10,
    approvalMode: 'Host approval',
    isSamplePreview: true,
  },
  {
    id: 'sample-rooftop-cinema',
    title: '16mm Short Film & Director Q&A Night',
    category: 'Entertainment',
    dateLabel: 'Thu, May 21',
    timeLabel: '7:45 PM',
    location: 'Roxie Annex Courtyard',
    neighborhood: 'Mission',
    imageUrl:
      'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=900&q=80',
    imageAlt: 'Intimate cinema screening room with warm ambient lighting',
    host: {
      name: 'Devon Brooks',
      role: 'Film Programmer',
      initials: 'DB',
    },
    pricing: {
      isFree: false,
      currency: 'INR',
      baseTicket: 450,
      platformFee: 45,
    },
    spotsTaken: 19,
    capacity: 24,
    approvalMode: 'Open join',
    isSamplePreview: true,
  },
];
