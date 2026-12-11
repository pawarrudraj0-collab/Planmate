import type { Plan } from '../types/planmate';

type PlanLifecycleLike = Partial<
  Pick<Plan, 'status' | 'starts_at' | 'registration_deadline' | 'created_at'>
>;

/**
 * Returns the effective registration closing timestamp (registration_deadline if set,
 * otherwise starts_at).
 */
export function getPlanCutoffIso(plan: PlanLifecycleLike): string | null {
  return plan.registration_deadline ?? plan.starts_at ?? null;
}

/**
 * Returns true if the plan is closed, completed, cancelled, or has passed its
 * registration_deadline / starts_at timestamp.
 * Safely returns false for static sample plans without an ISO starts_at.
 */
export function isPlanClosed(plan: PlanLifecycleLike, nowMs: number = Date.now()): boolean {
  if (
    plan.status === 'closed' ||
    plan.status === 'completed' ||
    plan.status === 'cancelled'
  ) {
    return true;
  }

  const cutoff = getPlanCutoffIso(plan);
  if (!cutoff) return false;

  const cutoffMs = new Date(cutoff).getTime();
  if (Number.isNaN(cutoffMs)) return false;

  return nowMs >= cutoffMs;
}

/**
 * Returns true specifically when the event start time (starts_at) has passed.
 */
export function hasEventStarted(plan: PlanLifecycleLike, nowMs: number = Date.now()): boolean {
  if (!plan.starts_at) return false;
  const startMs = new Date(plan.starts_at).getTime();
  if (Number.isNaN(startMs)) return false;
  return nowMs >= startMs;
}

/**
 * Formats an event schedule timestamp concisely (e.g., "Sun, 20 Dec · 6:00 PM").
 */
export function formatEventSchedule(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const datePart = date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const timePart = date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

/**
 * Formats a creation/posted date concisely (e.g., "10 Dec" or "Posted 10 Dec").
 */
export function formatPostedDate(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}
