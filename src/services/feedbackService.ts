import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { addPreviewNotification } from './notificationsService';
import { markPreviewPlanCompleted } from './plansService';
import type { PlanFeedback } from '../types/planmate';

export const RECOGNITION_TAGS = [
  'Punctual',
  'Great Host',
  'Well Organized',
  'High Energy',
  'Friendly',
] as const;

export type RecognitionTag = (typeof RECOGNITION_TAGS)[number];

const previewFeedbackStore: PlanFeedback[] = [
  {
    id: 'fb-preview-1',
    plan_id: 'preview-plan-1',
    from_user_id: 'preview-host-4',
    to_user_id: 'preview-user',
    tags: ['Punctual', 'Friendly'],
    note: 'Great pace and showed up right on time.',
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
  },
];

export async function completePlan(
  planId: string,
  planTitle?: string
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured || !supabase) {
    markPreviewPlanCompleted(planId);
    addPreviewNotification({
      type: 'plan_completed',
      title: 'Activity completed — share feedback',
      body: `How did "${planTitle ?? 'this plan'}" go? Leave peer recognition feedback.`,
      link: `/plans/${planId}`,
    });
    return { error: null };
  }

  const { error } = await supabase.rpc('complete_plan', {
    p_plan_id: planId,
  });

  return { error: error?.message ?? null };
}

export async function fetchFeedbackGivenForPlan(
  planId: string,
  fromUserId: string
): Promise<string[]> {
  if (!isSupabaseConfigured || !supabase) {
    return previewFeedbackStore
      .filter((f) => f.plan_id === planId && f.from_user_id === fromUserId)
      .map((f) => f.to_user_id);
  }

  const { data, error } = await supabase
    .from('plan_feedback')
    .select('to_user_id')
    .eq('plan_id', planId)
    .eq('from_user_id', fromUserId);

  if (error || !data) return [];
  return (data as Array<{ to_user_id: string }>).map((row) => row.to_user_id);
}

export async function submitPlanFeedback(input: {
  planId: string;
  fromUserId: string;
  toUserId: string;
  tags: RecognitionTag[];
  note: string;
}): Promise<{ error: string | null }> {
  if (input.tags.length === 0) {
    return { error: 'Please select at least one recognition tag.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    const duplicate = previewFeedbackStore.some(
      (f) =>
        f.plan_id === input.planId &&
        f.from_user_id === input.fromUserId &&
        f.to_user_id === input.toUserId
    );
    if (duplicate) {
      return { error: 'You have already submitted feedback for this participant on this plan.' };
    }

    previewFeedbackStore.push({
      id: `fb-preview-${Date.now()}`,
      plan_id: input.planId,
      from_user_id: input.fromUserId,
      to_user_id: input.toUserId,
      tags: input.tags,
      note: input.note.trim() || null,
      created_at: new Date().toISOString(),
    });
    return { error: null };
  }

  const { error } = await supabase.from('plan_feedback').insert({
    plan_id: input.planId,
    from_user_id: input.fromUserId,
    to_user_id: input.toUserId,
    tags: input.tags,
    note: input.note.trim() || null,
  });

  if (error) {
    if (error.code === '23505') {
      return { error: 'You have already submitted feedback for this person on this plan.' };
    }
    return { error: error.message };
  }

  return { error: null };
}

export async function fetchEarnedRecognitionTags(
  userId: string
): Promise<Array<{ tag: string; count: number }>> {
  const rows: Array<{ tags: string[] }> = !isSupabaseConfigured || !supabase
    ? previewFeedbackStore.filter((f) => f.to_user_id === userId)
    : (((
        await supabase
          .from('plan_feedback')
          .select('tags')
          .eq('to_user_id', userId)
      ).data as Array<{ tags: string[] }> | null) ?? []);

  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const tag of row.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}
