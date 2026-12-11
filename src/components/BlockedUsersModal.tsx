import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, ShieldOff, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchBlockedUsers, type BlockedUserEntry } from '../services/blockService';

interface BlockedUsersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function BlockedUsersModal({ isOpen, onClose }: BlockedUsersModalProps) {
  const { user, isConfigured, unblockHost } = useAuth();
  const [entries, setEntries] = useState<BlockedUserEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const effectiveUserId = user?.id ?? (!isConfigured ? 'preview-user' : null);

  useEffect(() => {
    if (!isOpen || !effectiveUserId) return;
    let active = true;
    setLoading(true);
    fetchBlockedUsers(effectiveUserId).then((rows) => {
      if (!active) return;
      setEntries(rows);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [isOpen, effectiveUserId]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleUnblock = async (blockedId: string) => {
    setBusyId(blockedId);
    const res = await unblockHost(blockedId);
    if (!res.error) {
      setEntries((prev) => prev.filter((item) => item.blocked_id !== blockedId));
    }
    setBusyId(null);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="blocked-users-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[9990] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[12px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[8px_8px_0px_#111111] sm:rounded-[8px]"
      >
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] bg-[#FFE58F] p-5 sm:p-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
              <ShieldOff className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
              Privacy &amp; Safety
            </span>
            <h2
              id="blocked-users-modal-title"
              className="mt-2 text-2xl font-extrabold tracking-tight text-[#111111]"
            >
              Blocked Hosts
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#111111]">
              Blocked hosts&apos; events, messages, and profiles are hidden from you.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close blocked hosts modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-xs font-bold text-[#111111]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#D9452B]" />
              Loading blocked accounts...
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-[6px] border-2 border-dashed border-[#111111] bg-[#FAF7EE] p-8 text-center">
              <p className="text-sm font-extrabold text-[#111111]">No blocked hosts</p>
              <p className="mt-1 text-xs font-medium text-[#3F3B37]">
                If you block a host from an event or profile card, they will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-[#111111]">
                      {entry.full_name || 'PlanMate Member'}
                    </p>
                    <p className="truncate font-mono text-[11px] font-semibold text-[#3F3B37]">
                      {entry.username ? `@${entry.username} · ` : ''}
                      Blocked{' '}
                      {new Date(entry.created_at).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === entry.blocked_id}
                    onClick={() => handleUnblock(entry.blocked_id)}
                    className="brutal-btn inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111] disabled:opacity-50 sm:min-h-0"
                  >
                    {busyId === entry.blocked_id && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t-2 border-[#111111] bg-[#FAF7EE] px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
          <button
            type="button"
            onClick={onClose}
            className="brutal-btn min-h-[44px] rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111] sm:min-h-0"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
