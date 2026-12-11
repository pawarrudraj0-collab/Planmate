import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface BlockedUserEntry {
  id: string;
  blocked_id: string;
  full_name: string | null;
  username: string | null;
  created_at: string;
}

const previewBlockedUsersStore: BlockedUserEntry[] = [];

export async function fetchBlockedUsers(blockerId: string | null): Promise<BlockedUserEntry[]> {
  if (!isSupabaseConfigured || !supabase || !blockerId) {
    return [...previewBlockedUsersStore];
  }

  let { data, error } = await supabase
    .from('user_blocks')
    .select(
      `
      id,
      blocked_id,
      created_at,
      blocked:profiles!user_blocks_blocked_id_fkey(full_name, username)
    `
    )
    .eq('blocker_id', blockerId)
    .order('created_at', { ascending: false });

  // Graceful fallback to legacy public.blocks if 012 hasn't been applied yet
  if (error) {
    const legacy = await supabase
      .from('blocks')
      .select(
        `
        id,
        blocked_id,
        created_at,
        blocked:profiles!blocks_blocked_id_fkey(full_name, username)
      `
      )
      .eq('blocker_id', blockerId)
      .order('created_at', { ascending: false });
    data = legacy.data as typeof data;
    error = legacy.error;
  }

  if (error || !data) return [];

  return (
    data as Array<{
      id: string;
      blocked_id: string;
      created_at: string;
      blocked?: { full_name?: string | null; username?: string | null } | null;
    }>
  ).map((row) => ({
    id: row.id,
    blocked_id: row.blocked_id,
    full_name: row.blocked?.full_name ?? 'PlanMate Member',
    username: row.blocked?.username ?? null,
    created_at: row.created_at,
  }));
}

export async function blockUserAccount(
  blockerId: string,
  blockedId: string
): Promise<{ error: string | null }> {
  if (!blockerId || !blockedId) {
    return { error: 'Missing user identifier.' };
  }
  if (blockerId === blockedId) {
    return { error: 'You cannot block yourself.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    if (!previewBlockedUsersStore.some((b) => b.blocked_id === blockedId)) {
      previewBlockedUsersStore.unshift({
        id: `blk-preview-${Date.now()}`,
        blocked_id: blockedId,
        full_name: 'Blocked Host',
        username: null,
        created_at: new Date().toISOString(),
      });
    }
    return { error: null };
  }

  let { error } = await supabase.from('user_blocks').insert({
    blocker_id: blockerId,
    blocked_id: blockedId,
  });

  if (error && error.message.toLowerCase().includes('schema cache')) {
    const legacy = await supabase.from('blocks').insert({
      blocker_id: blockerId,
      blocked_id: blockedId,
    });
    error = legacy.error;
  }

  if (error && error.code !== '23505') {
    return { error: error.message };
  }

  return { error: null };
}

export async function unblockUserAccount(
  blockerId: string,
  blockedId: string
): Promise<{ error: string | null }> {
  if (!blockerId || !blockedId) {
    return { error: 'Missing user identifier.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    const idx = previewBlockedUsersStore.findIndex((b) => b.blocked_id === blockedId);
    if (idx !== -1) previewBlockedUsersStore.splice(idx, 1);
    return { error: null };
  }

  const [{ error: err1 }, { error: err2 }] = await Promise.all([
    supabase
      .from('user_blocks')
      .delete()
      .eq('blocker_id', blockerId)
      .eq('blocked_id', blockedId),
    supabase
      .from('blocks')
      .delete()
      .eq('blocker_id', blockerId)
      .eq('blocked_id', blockedId),
  ]);

  if (err1 && !err1.message.toLowerCase().includes('schema cache')) {
    return { error: err1.message };
  }
  if (err2 && err1) {
    return { error: err2.message };
  }

  return { error: null };
}
