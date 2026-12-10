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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-lg rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[8px_8px_0px_#111111]">
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] font-mono text-sm font-bold text-[#111111] shadow-[3px_3px_0px_#111111]">
              {getInitials(displayName)}
            </span>
            <div>
              <h2
                id="user-profile-modal-title"
                className="text-2xl font-extrabold leading-tight tracking-tight text-[#111111]"
              >
                {displayName}
              </h2>
              {profile.username && (
                <p className="font-mono text-xs font-bold text-[#3F3B37]">@{profile.username}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="flex h-8 w-8 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#111111]">
            {(profile.area || profile.city) && (
              <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1">
                <MapPin className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                {[profile.area, profile.city].filter(Boolean).join(', ')}
              </span>
            )}
            {profile.occupation_or_college && (
              <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1">
                <Briefcase className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
                {profile.occupation_or_college}
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-[#3F3B37]">
            {profile.bio?.trim() || 'Active PlanMate community member.'}
          </p>

          <div className="inline-block rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] px-4 py-2.5 font-mono text-xs font-extrabold text-[#111111] shadow-[3px_3px_0px_#111111]">
            <span>{profile.hosted_count} Hosted</span>
            <span className="mx-2">•</span>
            <span>{profile.attended_count} Attended</span>
          </div>

          {profile.languages && profile.languages.length > 0 && (
            <div>
              <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
                <Globe className="h-3.5 w-3.5 text-[#153E35]" />
                Languages
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.languages.map((lang) => (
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

          {profile.interests && profile.interests.length > 0 && (
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
                Interests
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.interests.map((interest) => (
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

          {(safeInstagramUrl || safeLinkedIn) && (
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
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t-2 border-[#111111] pt-4">
          {onViewHostedPlans && (
            <button
              type="button"
              onClick={() => {
                onViewHostedPlans(profile.id);
                onClose();
              }}
              className="brutal-btn rounded-[6px] bg-[#153E35] px-5 py-2 text-xs font-bold text-[#FAF7EE]"
            >
              View hosted plans
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="brutal-btn rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
