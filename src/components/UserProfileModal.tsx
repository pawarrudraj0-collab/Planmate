import {
  AtSign,
  Briefcase,
  ExternalLink,
  Globe,
  MapPin,
  X,
} from 'lucide-react';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import type { HostProfileSummary } from '../services/plansService';

interface UserProfileModalProps {
  profile: HostProfileSummary | null;
  onClose: () => void;
  onViewHostedPlans?: (userId: string) => void;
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

export function UserProfileModal({
  profile,
  onClose,
  onViewHostedPlans,
}: UserProfileModalProps) {
  if (!profile) return null;

  const displayName = profile.full_name?.trim() || 'PlanMate Member';
  const safeLinkedIn = sanitizeHttpUrl(profile.linkedin_url);
  const instagramHandle = profile.instagram_handle?.trim().replace(/^@/, '');
  const safeInstagramUrl = instagramHandle
    ? sanitizeHttpUrl(`https://instagram.com/${instagramHandle}`)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-surface font-mono text-sm font-semibold text-ink">
              {getInitials(displayName)}
            </span>
            <div>
              <h2
                id="user-profile-modal-title"
                className="font-serif text-3xl leading-tight text-ink"
              >
                {displayName}
              </h2>
              {profile.username && (
                <p className="font-mono text-xs text-ink-muted">@{profile.username}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
            {(profile.area || profile.city) && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                {[profile.area, profile.city].filter(Boolean).join(', ')}
              </span>
            )}
            {profile.occupation_or_college && (
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
                {profile.occupation_or_college}
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-ink">
            {profile.bio?.trim() || 'Active PlanMate community member.'}
          </p>

          <div className="rounded-xl border border-border bg-surface/65 px-4 py-3 font-mono text-xs text-ink">
            <span className="font-semibold">{profile.hosted_count} Hosted</span>
            <span className="mx-2 text-ink-muted">•</span>
            <span className="font-semibold">{profile.attended_count} Attended</span>
          </div>

          {profile.languages && profile.languages.length > 0 && (
            <div>
              <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                <Globe className="h-3.5 w-3.5" />
                Languages
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.languages.map((lang) => (
                  <span
                    key={lang}
                    className="rounded-full border border-border bg-canvas px-3 py-1 text-xs text-ink"
                  >
                    {lang}
                  </span>
                ))}
              </div>
            </div>
          )}

          {profile.interests && profile.interests.length > 0 && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                Interests
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.interests.map((interest) => (
                  <span
                    key={interest}
                    className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            </div>
          )}

          {(safeInstagramUrl || safeLinkedIn) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {safeInstagramUrl && (
                <a
                  href={safeInstagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface"
                >
                  <AtSign className="h-3.5 w-3.5 text-accent" />
                  Instagram @{instagramHandle}
                </a>
              )}
              {safeLinkedIn && (
                <a
                  href={safeLinkedIn}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-primary" />
                  LinkedIn
                </a>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-border pt-4">
          {onViewHostedPlans && (
            <button
              type="button"
              onClick={() => {
                onViewHostedPlans(profile.id);
                onClose();
              }}
              className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90"
            >
              View hosted plans
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
