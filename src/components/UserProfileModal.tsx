import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AtSign,
  Briefcase,
  Check,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  ShieldOff,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import type { HostProfileSummary } from '../services/plansService';
import { fetchPublicProfileById } from '../services/profileService';
import type { Profile } from '../types/planmate';

export interface PendingDecisionAction {
  planTitle: string;
  participantId: string;
  onApprove: () => Promise<void> | void;
  onDecline: () => Promise<void> | void;
  deciding?: boolean;
}

interface UserProfileModalProps {
  profile?: HostProfileSummary | Profile | null;
  userId?: string | null;
  onClose: () => void;
  onViewHostedPlans?: (userId: string) => void;
  pendingDecision?: PendingDecisionAction | null;
  onBlocked?: (blockedUserId: string) => void;
}

function getInitials(name: string | null | undefined): string {
  const safe = name?.trim() || 'PM';
  return safe
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function computeAge(dob?: string | null): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age >= 13 && age <= 110 ? age : null;
}

function getBannerClass(preset?: string | null): string {
  switch (preset) {
    case 'botanical':
      return 'banner-pattern-botanical';
    case 'stripes':
      return 'banner-pattern-stripes';
    case 'dots':
      return 'banner-pattern-dots';
    default:
      return 'banner-pattern-grid';
  }
}

export function UserProfileModal({
  profile,
  userId,
  onClose,
  onViewHostedPlans,
  pendingDecision,
  onBlocked,
}: UserProfileModalProps) {
  const { user, isUserBlocked, blockHost, unblockHost } = useAuth();
  const targetUserId = userId || profile?.id || null;
  const isOpen = Boolean(profile || userId);

  const [hydratedProfile, setHydratedProfile] = useState<Profile | null>(null);
  const [hydrating, setHydrating] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  useEffect(() => {
    setConfirmBlock(false);
    setBlockError(null);
    if (!isOpen || !targetUserId || targetUserId === 'unknown' || isUserBlocked(targetUserId)) {
      setHydratedProfile(null);
      setHydrating(false);
      return;
    }

    let active = true;
    setHydrating(true);
    fetchPublicProfileById(targetUserId).then((full) => {
      if (!active) return;
      if (full) {
        setHydratedProfile(full);
      }
      setHydrating(false);
    });

    return () => {
      active = false;
    };
  }, [isOpen, targetUserId, isUserBlocked]);

  if (!isOpen) return null;

  const isTargetBlocked = Boolean(targetUserId && isUserBlocked(targetUserId));
  const canBlockTarget = Boolean(
    targetUserId && targetUserId !== 'unknown' && targetUserId !== user?.id
  );

  if (isTargetBlocked && targetUserId) {
    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-profile-blocked-title"
        onClick={onClose}
        className="fixed inset-0 z-[9990] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-t-[12px] border-2 border-[#111111] bg-[#FFFFFF] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-[8px_8px_0px_#111111] sm:rounded-[8px] sm:pb-6"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#111111]">
              <ShieldOff className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
              Host Blocked
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close blocked profile modal"
              className="flex h-11 w-11 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] sm:h-9 sm:w-9"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>
          <h2
            id="user-profile-blocked-title"
            className="mt-4 text-2xl font-extrabold text-[#111111]"
          >
            Host Blocked
          </h2>
          <p className="mt-2 text-sm font-medium leading-relaxed text-[#3F3B37]">
            You have blocked this host, so their profile, bio, and hosted events are hidden from
            you.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={blockBusy}
              onClick={async () => {
                setBlockBusy(true);
                await unblockHost(targetUserId);
                setBlockBusy(false);
              }}
              className="brutal-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#153E35] px-4 py-2 text-xs font-bold text-[#FAF7EE] disabled:opacity-50 sm:min-h-0"
            >
              {blockBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Unblock Host
            </button>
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

  const merged: HostProfileSummary | Profile | null = hydratedProfile
    ? { ...(profile ?? {}), ...hydratedProfile }
    : profile ?? null;

  const displayName = merged?.full_name?.trim() || 'PlanMate Member';
  const age = computeAge(merged?.date_of_birth);
  const safeAvatar = sanitizeHttpUrl(merged?.avatar_url);
  const safeBanner = sanitizeHttpUrl(merged?.banner_url);
  const safeLinkedIn = sanitizeHttpUrl(merged?.linkedin_url);
  const safeWebsite = sanitizeHttpUrl(merged?.website_url);
  const instagramHandle = merged?.instagram_handle?.trim().replace(/^@/, '');
  const safeInstagramUrl = instagramHandle
    ? sanitizeHttpUrl(`https://instagram.com/${instagramHandle}`)
    : null;
  const twitterHandle = merged?.twitter_handle?.trim().replace(/^@/, '');
  const safeTwitterUrl = twitterHandle
    ? sanitizeHttpUrl(`https://x.com/${twitterHandle}`)
    : null;
  const prompts = Array.isArray(merged?.prompts)
    ? merged.prompts.filter((p) => p?.question && p?.answer)
    : [];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[9990] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[12px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[8px_8px_0px_#111111] sm:rounded-[8px]"
      >
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {/* Cover Banner */}
          <div
            className={`relative h-28 w-full border-b-2 border-[#111111] ${
              safeBanner ? 'bg-[#111111]' : getBannerClass(merged?.preset_banner)
            }`}
          >
            {safeBanner && (
              <img
                src={safeBanner}
                alt={`${displayName} cover`}
                className="h-full w-full object-cover"
              />
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile modal"
              className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:h-9 sm:w-9"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>

          <div className="px-6 pb-6">
            {/* Overlapping Avatar + Identity */}
            <div className="-mt-9 flex items-end justify-between gap-3">
              <div className="h-18 w-18 shrink-0 overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] shadow-[4px_4px_0px_#111111]">
                {safeAvatar ? (
                  <img
                    src={safeAvatar}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center font-mono text-lg font-extrabold text-[#111111]">
                    {getInitials(displayName)}
                  </span>
                )}
              </div>

              {hydrating && (
                <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#3F3B37]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#D9452B]" />
                  Syncing profile
                </span>
              )}
            </div>

            <div className="mt-3">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2
                  id="user-profile-modal-title"
                  className="text-2xl font-extrabold leading-tight tracking-tight text-[#111111]"
                >
                  {displayName}
                </h2>
                {age !== null && (
                  <span className="rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2 py-0.5 font-mono text-xs font-extrabold text-[#111111]">
                    {age} yrs
                  </span>
                )}
              </div>
              {merged?.username && (
                <p className="font-mono text-xs font-bold text-[#3F3B37]">@{merged.username}</p>
              )}
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#111111]">
                {(merged?.area || merged?.city) && (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1">
                    <MapPin className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                    {[merged.area, merged.city].filter(Boolean).join(', ')}
                  </span>
                )}
                {merged?.occupation_or_college && (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1">
                    <Briefcase className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
                    {merged.occupation_or_college}
                  </span>
                )}
              </div>

              <p className="text-sm leading-relaxed text-[#3F3B37]">
                {merged?.bio?.trim() || 'Active PlanMate community member.'}
              </p>

              {/* Reliability Badge */}
              <div className="inline-block rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] px-4 py-2 font-mono text-xs font-extrabold text-[#111111] shadow-[3px_3px_0px_#111111]">
                <span>{merged?.hosted_count ?? 0} Hosted</span>
                <span className="mx-2">•</span>
                <span>{merged?.attended_count ?? 0} Attended</span>
              </div>

              {/* Icebreaker Prompts */}
              {prompts.length > 0 && (
                <div className="space-y-2.5">
                  <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
                    <Sparkles className="h-3.5 w-3.5 text-[#D9452B]" />
                    Icebreakers
                  </p>
                  <div className="space-y-2">
                    {prompts.map((prompt, idx) => (
                      <div
                        key={idx}
                        className="rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3"
                      >
                        <p className="font-mono text-[11px] font-bold text-[#3F3B37]">
                          {prompt.question}
                        </p>
                        <p className="mt-1 text-sm font-bold text-[#111111]">{prompt.answer}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {merged?.languages && merged.languages.length > 0 && (
                <div>
                  <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
                    <Globe className="h-3.5 w-3.5 text-[#153E35]" />
                    Languages
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {merged.languages.map((lang) => (
                      <span
                        key={lang}
                        className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1 font-mono text-xs font-bold text-[#111111]"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {merged?.interests && merged.interests.length > 0 && (
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
                    Interests
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {merged.interests.map((interest) => (
                      <span
                        key={interest}
                        className="rounded-[4px] border border-[#111111] bg-[#153E35] px-2.5 py-1 font-mono text-xs font-bold text-[#FAF7EE]"
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(safeInstagramUrl || safeTwitterUrl || safeLinkedIn || safeWebsite) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {safeInstagramUrl && (
                    <a
                      href={safeInstagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FAF7EE] px-3.5 py-1.5 text-xs font-bold text-[#111111]"
                    >
                      <AtSign className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                      Instagram @{instagramHandle}
                    </a>
                  )}
                  {safeTwitterUrl && (
                    <a
                      href={safeTwitterUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FAF7EE] px-3.5 py-1.5 text-xs font-bold text-[#111111]"
                    >
                      <AtSign className="h-3.5 w-3.5 text-[#111111]" strokeWidth={2.25} />
                      X @{twitterHandle}
                    </a>
                  )}
                  {safeLinkedIn && (
                    <a
                      href={safeLinkedIn}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FAF7EE] px-3.5 py-1.5 text-xs font-bold text-[#111111]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
                      LinkedIn
                    </a>
                  )}
                  {safeWebsite && (
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FAF7EE] px-3.5 py-1.5 text-xs font-bold text-[#111111]"
                    >
                      <Globe className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
                      Website / GitHub
                    </a>
                  )}
                </div>
              )}

              {/* Block Host Control */}
              {canBlockTarget && (
                <div className="border-t-2 border-dashed border-[#111111] pt-4">
                  {!confirmBlock ? (
                    <button
                      type="button"
                      onClick={() => setConfirmBlock(true)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3 py-1.5 text-xs font-bold text-[#D9452B] hover:bg-[#FFE58F]"
                    >
                      <ShieldOff className="h-3.5 w-3.5" strokeWidth={2.25} />
                      Block Host
                    </button>
                  ) : (
                    <div className="space-y-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3.5">
                      <p className="text-xs font-bold leading-relaxed text-[#111111]">
                        Block this host? You won&apos;t see their hosted events or profile. You can
                        unblock anytime from your Dashboard.
                      </p>
                      {blockError && (
                        <p className="font-mono text-[11px] font-bold text-[#D9452B]">
                          {blockError}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={blockBusy}
                          onClick={async () => {
                            if (!targetUserId) return;
                            setBlockBusy(true);
                            const res = await blockHost(targetUserId);
                            setBlockBusy(false);
                            if (res.error) {
                              setBlockError(res.error);
                              return;
                            }
                            onBlocked?.(targetUserId);
                          }}
                          className="brutal-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#D9452B] px-3.5 py-1.5 text-xs font-bold text-[#FFFFFF] sm:min-h-0"
                        >
                          {blockBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Confirm Block
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBlock(false)}
                          className="brutal-btn min-h-[44px] rounded-[6px] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#111111] sm:min-h-0"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Footer: Host Pending Decision OR Close / View Hosted Plans */}
        {pendingDecision ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t-2 border-[#111111] bg-[#FFE58F] px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
                Pending Request For
              </p>
              <p className="truncate text-xs font-extrabold text-[#111111]">
                {pendingDecision.planTitle}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pendingDecision.deciding}
                onClick={async () => {
                  await pendingDecision.onDecline();
                  onClose();
                }}
                className="brutal-btn inline-flex min-h-[44px] items-center gap-1 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111] disabled:opacity-50 sm:min-h-0"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2.25} />
                Decline
              </button>
              <button
                type="button"
                disabled={pendingDecision.deciding}
                onClick={async () => {
                  await pendingDecision.onApprove();
                  onClose();
                }}
                className="brutal-btn inline-flex min-h-[44px] items-center gap-1 rounded-[6px] bg-[#153E35] px-4 py-2 text-xs font-bold text-[#FAF7EE] disabled:opacity-50 sm:min-h-0"
              >
                {pendingDecision.deciding ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                )}
                Approve Request
              </button>
            </div>
          </div>
        ) : (
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t-2 border-[#111111] bg-[#FAF7EE] px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
            {onViewHostedPlans && merged?.id && (
              <button
                type="button"
                onClick={() => {
                  onViewHostedPlans(merged.id);
                  onClose();
                }}
                className="brutal-btn min-h-[44px] rounded-[6px] bg-[#153E35] px-5 py-2 text-xs font-bold text-[#FAF7EE] sm:min-h-0"
              >
                View hosted plans
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="brutal-btn min-h-[44px] rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111] sm:min-h-0"
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
