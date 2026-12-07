import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Notification } from '../types/planmate';

const previewNotificationsStore: Notification[] = [
  {
    id: 'notif-preview-1',
    user_id: 'preview-user',
    type: 'request_approved',
    title: 'Approved — payment required',
    body: 'Your request for "Distributed Systems Paper & Espresso Table" was approved. Complete payment to confirm your seat.',
    link: '/plans/preview-plan-2',
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
  },
  {
    id: 'notif-preview-2',
    user_id: 'preview-user',
    type: 'host_announcement',
    title: 'Host announcement',
    body: 'Arjun Mehta posted a note for "Distributed Systems Paper & Espresso Table".',
    link: '/plans/preview-plan-2',
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 65).toISOString(),
  },
];

type PreviewListener = (items: Notification[]) => void;
const previewListeners = new Set<PreviewListener>();

export function addPreviewNotification(input: {
  type: string;
  title: string;
  body: string;
  link?: string;
}): void {
  const next: Notification = {
    id: `notif-preview-${Date.now()}`,
    user_id: 'preview-user',
    type: input.type,
    title: input.title,
    body: input.body,
    link: input.link ?? null,
    is_read: false,
    created_at: new Date().toISOString(),
  };
  previewNotificationsStore.unshift(next);
  previewListeners.forEach((cb) => cb([...previewNotificationsStore]));
}

export async function fetchNotifications(userId: string | null): Promise<Notification[]> {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return [...previewNotificationsStore];
  }

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(25);

  if (error || !data) return [];
  return data as Notification[];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const target = previewNotificationsStore.find((n) => n.id === notificationId);
    if (target) target.is_read = true;
    previewListeners.forEach((cb) => cb([...previewNotificationsStore]));
    return;
  }

  await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);
}

export async function markAllNotificationsRead(userId: string | null): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !userId) {
    previewNotificationsStore.forEach((n) => {
      n.is_read = true;
    });
    previewListeners.forEach((cb) => cb([...previewNotificationsStore]));
    return;
  }

  await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);
}

export function subscribeToNotifications(
  userId: string | null,
  onSync: (items: Notification[]) => void
): () => void {
  if (!isSupabaseConfigured || !supabase || !userId) {
    previewListeners.add(onSync);
    return () => {
      previewListeners.delete(onSync);
    };
  }

  const client = supabase;
  const uniqueChannelName = `notifications-${userId}-${crypto.randomUUID()}`;
  const channel = client
    .channel(uniqueChannelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      async () => {
        const latest = await fetchNotifications(userId);
        onSync(latest);
      }
    )
    .subscribe();

  return () => {
    client.removeChannel(channel);
  };
}

/**
 * Checks hosted or confirmed plans starting within the next 24 hours and
 * inserts at most one 'starting_soon' notification per (user_id, plan_id).
 */
export async function syncUpcomingPlanReminders(userId: string | null): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !userId) return;

  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const { data: participations, error } = await supabase
    .from('plan_participants')
    .select(
      `
      plan_id,
      plan:plans!plan_participants_plan_id_fkey(id, title, starts_at, status)
    `
    )
    .eq('user_id', userId)
    .eq('status', 'confirmed');

  if (error || !participations) return;

  const upcoming = (
    participations as unknown as Array<{
      plan_id: string;
      plan: { id: string; title: string; starts_at: string; status: string } | null;
    }>
  ).filter((row) => {
    if (!row.plan) return false;
    if (row.plan.status !== 'open' && row.plan.status !== 'full') return false;
    const startsAt = new Date(row.plan.starts_at);
    return startsAt > now && startsAt <= in24h;
  });

  if (upcoming.length === 0) return;

  const { data: existingReminders } = await supabase
    .from('notifications')
    .select('link')
    .eq('user_id', userId)
    .eq('type', 'starting_soon');

  const existingLinks = new Set(
    ((existingReminders as Array<{ link: string | null }> | null) ?? [])
      .map((r) => r.link)
      .filter((v): v is string => Boolean(v))
  );

  for (const row of upcoming) {
    if (!row.plan) continue;
    const link = `/plans/${row.plan.id}`;
    const cacheKey = `pm_reminded_${userId}_${row.plan.id}`;
    if (existingLinks.has(link) || window.localStorage.getItem(cacheKey) === '1') {
      continue;
    }

    const startTimeLabel = new Date(row.plan.starts_at).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    });

    const { error: insertErr } = await supabase.from('notifications').insert({
      user_id: userId,
      type: 'starting_soon',
      title: 'Starting within 24 hours',
      body: `"${row.plan.title}" begins at ${startTimeLabel}.`,
      link,
    });

    if (!insertErr) {
      window.localStorage.setItem(cacheKey, '1');
    }
  }
}
