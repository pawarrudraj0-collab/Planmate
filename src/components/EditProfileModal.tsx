import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, LocateFixed, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { reverseGeocodeCoordinates, validateUsername } from '../lib/geocoding';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import { APPROVED_CATEGORY_LIST, type ApprovedCategory, type Profile } from '../types/planmate';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialProfile: Profile | null;
  fallbackName: string;
}

export function EditProfileModal({
  isOpen,
  onClose,
  initialProfile,
  fallbackName,
}: EditProfileModalProps) {
  const { updateProfile, isConfigured } = useAuth();

  const [fullName, setFullName] = useState(initialProfile?.full_name || fallbackName || '');
  const [username, setUsername] = useState(initialProfile?.username || '');
  const [bio, setBio] = useState(initialProfile?.bio || '');
  const [dateOfBirth, setDateOfBirth] = useState(initialProfile?.date_of_birth || '');
  const [occupation, setOccupation] = useState(initialProfile?.occupation_or_college || '');
  const [city, setCity] = useState(initialProfile?.city || 'Mumbai');
  const [area, setArea] = useState(initialProfile?.area || '');
  const [instagram, setInstagram] = useState(initialProfile?.instagram_handle || '');
  const [linkedin, setLinkedin] = useState(initialProfile?.linkedin_url || '');
  const [languagesInput, setLanguagesInput] = useState(
    (initialProfile?.languages ?? []).join(', ')
  );
  const [interests, setInterests] = useState<ApprovedCategory[]>(
    initialProfile?.interests && initialProfile.interests.length > 0
      ? initialProfile.interests
      : [APPROVED_CATEGORY_LIST[0]]
  );
  const [latitude, setLatitude] = useState<number | null>(initialProfile?.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(initialProfile?.longitude ?? null);

  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const usernameError = username.trim() ? validateUsername(username) : 'Username is required.';

  const toggleInterest = (cat: ApprovedCategory) => {
    setInterests((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const handleDetectLocation = () => {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not supported in your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
        try {
          const geo = await reverseGeocodeCoordinates(pos.coords.latitude, pos.coords.longitude);
          if (geo.city) setCity(geo.city);
          if (geo.area) setArea(geo.area);
        } catch {
          setError('Location detected, but city/area lookup failed. Enter them manually.');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setError('Location permission denied. Enter city and area manually.');
      },
      { timeout: 8000 }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    if (!fullName.trim()) {
      setError('Display name is required.');
      return;
    }
    const uErr = validateUsername(username);
    if (uErr) {
      setError(uErr);
      return;
    }
    if (interests.length === 0) {
      setError('Select at least one interest category.');
      return;
    }
    if (linkedin.trim() && !sanitizeHttpUrl(linkedin)) {
      setError('LinkedIn URL must start with http:// or https://.');
      return;
    }

    if (!isConfigured) {
      setSavedNotice('Local Preview Mode: form validated! Connect Supabase to persist profile edits.');
      return;
    }

    const languages = languagesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const res = await updateProfile({
        full_name: fullName,
        username,
        bio,
        interests,
        city,
        area,
        date_of_birth: dateOfBirth || null,
        occupation_or_college: occupation || null,
        instagram_handle: instagram || null,
        linkedin_url: linkedin.trim() || null,
        languages,
        latitude,
        longitude,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      setSavedNotice('Profile updated!');
      setTimeout(() => {
        onClose();
      }, 600);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
              Profile Settings
            </p>
            <h2 id="edit-profile-modal-title" className="mt-1 font-serif text-3xl text-ink">
              Edit your PlanMate profile
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit profile modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ep-name" className="block text-xs font-semibold text-ink">
                Full name
              </label>
              <input
                id="ep-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ep-username" className="block text-xs font-semibold text-ink">
                Username
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-ink-muted">
                  @
                </span>
                <input
                  id="ep-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-border bg-canvas py-2 pl-7 pr-3 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
              {usernameError && (
                <p className="mt-1 text-[11px] text-accent">{usernameError}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="ep-bio" className="block text-xs font-semibold text-ink">
              Bio
            </label>
            <textarea
              id="ep-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ep-dob" className="block text-xs font-semibold text-ink">
                Date of birth
              </label>
              <input
                id="ep-dob"
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ep-occupation" className="block text-xs font-semibold text-ink">
                College or Occupation
              </label>
              <input
                id="ep-occupation"
                type="text"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="e.g. Product Designer · Mumbai"
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="ep-city" className="block text-xs font-semibold text-ink">
                  City
                </label>
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleDetectLocation}
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary hover:underline"
                >
                  <LocateFixed className="h-3 w-3" />
                  {locating ? 'Detecting…' : 'Detect GPS'}
                </button>
              </div>
              <input
                id="ep-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ep-area" className="block text-xs font-semibold text-ink">
                Area / Locality
              </label>
              <input
                id="ep-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ep-instagram" className="block text-xs font-semibold text-ink">
                Instagram handle <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="ep-instagram"
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="username"
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ep-linkedin" className="block text-xs font-semibold text-ink">
                LinkedIn URL <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="ep-linkedin"
                type="url"
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 font-mono text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ep-languages" className="block text-xs font-semibold text-ink">
              Languages <span className="font-normal text-ink-muted">(comma-separated)</span>
            </label>
            <input
              id="ep-languages"
              type="text"
              value={languagesInput}
              onChange={(e) => setLanguagesInput(e.target.value)}
              placeholder="English, Hindi, Marathi"
              className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-ink">Interests</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {APPROVED_CATEGORY_LIST.map((cat) => {
                const active = interests.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleInterest(cat)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-primary bg-primary text-primary-ink'
                        : 'border-border bg-canvas text-ink hover:bg-surface'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-accent/40 bg-accent/10 p-3 text-xs text-ink"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>{error}</span>
            </div>
          )}

          {savedNotice && (
            <div className="flex items-start gap-2 rounded-xl border border-primary/40 bg-primary/10 p-3 text-xs text-ink">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
