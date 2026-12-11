import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Lock, Megaphone, MessageSquare, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PlanMessage } from '../types/planmate';

export interface DiscussionMessage extends PlanMessage {
  sender_name: string;
  sender_initials: string;
}

interface PlanDiscussionProps {
  planId: string;
  hostId: string;
  hostName: string;
  currentUserId: string | null;
  currentUserName: string;
  isUnlocked: boolean;
  isHost: boolean;
}

function toInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const PREVIEW_MESSAGES_BY_PLAN: Record<string, DiscussionMessage[]> = {
  'preview-plan-2': [
    {
      id: 'msg-preview-1',
      plan_id: 'preview-plan-2',
      sender_id: 'preview-host-2',
      sender_name: 'Arjun Mehta',
      sender_initials: 'AM',
      content:
        'We have the long wooden table reserved near the roaster window. Feel free to bring Sections 1–5 of the Raft paper.',
      is_host_announcement: true,
      created_at: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
    },
    {
      id: 'msg-preview-2',
      plan_id: 'preview-plan-2',
      sender_id: 'preview-host-1',
      sender_name: 'Nadia Okafor',
      sender_initials: 'NO',
      content: 'Looking forward to this! Will bring printed copies of the leader election diagram.',
      is_host_announcement: false,
      created_at: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    },
  ],
};

function mergeUniqueMessage(
  prev: DiscussionMessage[],
  incoming: DiscussionMessage
): DiscussionMessage[] {
  if (prev.some((m) => m.id === incoming.id)) {
    return prev;
  }
  return [...prev, incoming].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

export function PlanDiscussion({
  planId,
  hostId,
  hostName,
  currentUserId,
  currentUserName,
  isUnlocked,
  isHost,
}: PlanDiscussionProps) {
  const { isUserBlocked } = useAuth();
  const [messages, setMessages] = useState<DiscussionMessage[]>(() => {
    if (!isSupabaseConfigured) {
      return (
        PREVIEW_MESSAGES_BY_PLAN[planId] ?? [
          {
            id: `msg-seed-${planId}`,
            plan_id: planId,
            sender_id: hostId,
            sender_name: hostName,
            sender_initials: toInitials(hostName),
            content: 'Welcome! Confirmed participants will see meeting point updates and notes here.',
            is_host_announcement: true,
            created_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
          },
        ]
      );
    }
    return [];
  });

  const [draft, setDraft] = useState('');
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isUnlocked || !isSupabaseConfigured || !supabase) return;

    let active = true;
    const client = supabase;

    client
      .from('plan_messages')
      .select(
        `
        *,
        sender:profiles!plan_messages_sender_id_fkey(full_name)
      `
      )
      .eq('plan_id', planId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (!active || !data) return;
        const mapped = (data as Array<PlanMessage & { sender?: { full_name?: string | null } }>).map(
          (row) => {
            const name = row.sender?.full_name?.trim() || 'Member';
            return {
              ...row,
              sender_name: name,
              sender_initials: toInitials(name),
            };
          }
        );
        setMessages(mapped);
      });

    const channel = client
      .channel(`plan-discussion-${planId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'plan_messages',
          filter: `plan_id=eq.${planId}`,
        },
        async (payload) => {
          const row = payload.new as PlanMessage;
          let senderName = row.sender_id === hostId ? hostName : 'Confirmed Member';
          const { data: senderProfile } = await client
            .from('profiles')
            .select('full_name')
            .eq('id', row.sender_id)
            .maybeSingle();

          if (senderProfile?.full_name) {
            senderName = senderProfile.full_name;
          }

          if (!active) return;
          setMessages((prev) =>
            mergeUniqueMessage(prev, {
              ...row,
              sender_name: senderName,
              sender_initials: toInitials(senderName),
            })
          );
        }
      )
      .subscribe();

    return () => {
      active = false;
      client.removeChannel(channel);
    };
  }, [planId, hostId, hostName, isUnlocked]);

  const visibleMessages = useMemo(
    () => messages.filter((m) => !isUserBlocked(m.sender_id)),
    [messages, isUserBlocked]
  );

  const latestAnnouncement = useMemo(
    () => [...visibleMessages].reverse().find((m) => m.is_host_announcement) ?? null,
    [visibleMessages]
  );

  const regularMessages = useMemo(
    () => visibleMessages.filter((m) => !m.is_host_announcement || m.id !== latestAnnouncement?.id),
    [visibleMessages, latestAnnouncement]
  );

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const content = draft.trim();
    if (!content) return;

    const announceFlag = isHost && isAnnouncement;
    const optimisticId = `local-${Date.now()}`;
    const optimisticMsg: DiscussionMessage = {
      id: optimisticId,
      plan_id: planId,
      sender_id: currentUserId ?? 'preview-user',
      sender_name: currentUserName,
      sender_initials: toInitials(currentUserName),
      content,
      is_host_announcement: announceFlag,
      created_at: new Date().toISOString(),
    };

    if (!isSupabaseConfigured || !supabase || !currentUserId) {
      setMessages((prev) => mergeUniqueMessage(prev, optimisticMsg));
      setDraft('');
      setIsAnnouncement(false);
      return;
    }

    setSending(true);
    setMessages((prev) => mergeUniqueMessage(prev, optimisticMsg));
    setDraft('');

    const { data, error: insertErr } = await supabase
      .from('plan_messages')
      .insert({
        plan_id: planId,
        sender_id: currentUserId,
        content,
        is_host_announcement: announceFlag,
      })
      .select()
      .single();

    setSending(false);

    if (insertErr || !data) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setDraft(content);
      setError(insertErr?.message ?? 'Could not send message.');
      return;
    }

    const saved = data as PlanMessage;
    setMessages((prev) => {
      const withoutOptimistic = prev.filter((m) => m.id !== optimisticId);
      return mergeUniqueMessage(withoutOptimistic, {
        ...saved,
        sender_name: currentUserName,
        sender_initials: toInitials(currentUserName),
      });
    });
    setIsAnnouncement(false);
  };

  return (
    <section
      aria-labelledby="plan-discussion-heading"
      className="mt-10 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[6px_6px_0px_#111111] sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#111111] pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] shadow-[2px_2px_0px_#111111]">
            <MessageSquare className="h-4 w-4 text-[#111111]" strokeWidth={2.25} />
          </span>
          <div>
            <h2
              id="plan-discussion-heading"
              className="text-xl font-extrabold tracking-[-0.02em] text-[#111111] sm:text-2xl"
            >
              Plan Discussion &amp; Host Announcements
            </h2>
            <p className="text-xs font-medium text-[#3F3B37]">
              Private thread for the host and confirmed participants only.
            </p>
          </div>
        </div>
        <span
          className={`rounded-[4px] border-2 border-[#111111] px-3 py-1 font-mono text-[11px] font-bold uppercase ${
            isUnlocked ? 'bg-[#153E35] text-[#FAF7EE]' : 'bg-[#FAF7EE] text-[#3F3B37]'
          }`}
        >
          {isUnlocked ? 'Unlocked · Confirmed access' : 'Locked · Confirmed only'}
        </span>
      </div>

      {!isUnlocked ? (
        <div className="mt-6 flex items-start gap-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
          <div>
            <p className="text-sm font-extrabold text-[#111111]">
              Discussion unlocks once your seat is confirmed
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#3F3B37]">
              Pending join requests and unpaid approvals cannot read or post in the plan thread.
              Complete host approval (and ticket payment, if paid) to join the conversation.
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {/* Pinned Dayzi-Style "Quick Vibes & Host Announcements" #FFE58F Banner */}
          <div className="rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-4 shadow-[3px_3px_0px_#111111]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#111111]">
                <Sparkles className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                Quick Vibes &amp; Host Announcements
              </span>
              {latestAnnouncement && (
                <span className="font-mono text-[11px] font-bold text-[#3F3B37]">
                  {new Date(latestAnnouncement.created_at).toLocaleTimeString('en-IN', {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2 font-mono text-[11px] font-bold text-[#111111]">
              <span className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2 py-0.5">
                Be respectful
              </span>
              <span className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2 py-0.5">
                No ghosting — show up
              </span>
              <span className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2 py-0.5">
                Check exact venue pin
              </span>
            </div>

            {latestAnnouncement && (
              <div className="mt-3 rounded-[4px] border-2 border-[#111111] bg-[#FFFFFF] p-3">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#D9452B]">
                  <Megaphone className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Pinned by {latestAnnouncement.sender_name}
                </p>
                <p className="mt-1 text-sm font-medium leading-relaxed text-[#111111]">
                  {latestAnnouncement.content}
                </p>
              </div>
            )}
          </div>

          {/* Message Thread */}
          <div className="space-y-3">
            {regularMessages.length === 0 ? (
              <p className="py-4 text-center text-xs font-medium text-[#3F3B37]">
                No messages yet. Say hello to the group or share logistics.
              </p>
            ) : (
              regularMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="flex items-start gap-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3.5 shadow-[3px_3px_0px_#111111]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] font-mono text-xs font-bold text-[#111111]">
                    {msg.sender_initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-[#111111]">
                        {msg.sender_name}
                        {msg.sender_id === hostId && (
                          <span className="ml-2 rounded-[3px] border border-[#111111] bg-[#153E35] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FAF7EE]">
                            HOST
                          </span>
                        )}
                        {msg.is_host_announcement && (
                          <span className="ml-2 rounded-[3px] border border-[#111111] bg-[#FFE58F] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#111111]">
                            ANNOUNCEMENT
                          </span>
                        )}
                      </p>
                      <span className="font-mono text-[11px] font-semibold text-[#3F3B37]">
                        {new Date(msg.created_at).toLocaleTimeString('en-IN', {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-sm leading-relaxed text-[#111111]">
                      {msg.content}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {error && (
            <p role="alert" className="font-mono text-xs font-bold text-[#D9452B]">
              {error}
            </p>
          )}

          {/* Composer */}
          <form onSubmit={handleSend} className="space-y-3 border-t-2 border-[#111111] pt-4">
            {isHost && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#111111]">
                <input
                  type="checkbox"
                  checked={isAnnouncement}
                  onChange={(e) => setIsAnnouncement(e.target.checked)}
                  className="h-4 w-4 accent-[#D9452B]"
                />
                <Megaphone className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                <span>Post as pinned Host Announcement</span>
              </label>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  isHost && isAnnouncement
                    ? 'Write an announcement for all confirmed participants...'
                    : 'Write a message to the group...'
                }
                aria-label="Plan discussion message"
                className="min-h-[44px] flex-1 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="brutal-btn inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#D9452B] px-5 py-2.5 text-xs font-bold text-[#FFFFFF] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={2.25} />
                Send
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
