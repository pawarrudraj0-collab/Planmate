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
      setSavedNotice(
        'Local Preview Mode: form validated! Connect Supabase to persist profile edits.'
      );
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

  const inputClassName =
    'w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:outline-none';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[8px_8px_0px_#111111]">
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-4">
          <div>
            <span className="inline-block rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
              Profile Settings
            </span>
            <h2
              id="edit-profile-modal-title"
              className="mt-2 text-2xl font-extrabold tracking-tight text-[#111111]"
            >
              Edit your PlanMate profile
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit profile modal"
            className="flex h-8 w-8 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ep-name" className="block text-xs font-bold text-[#111111]">
                Full name
              </label>
              <input
                id="ep-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={`${inputClassName} mt-1.5`}
              />
            </div>

            <div>
              <label htmlFor="ep-username" className="block text-xs font-bold text-[#111111]">
                Username
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-[#3F3B37]">
                  @
                </span>
                <input
                  id="ep-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={`${inputClassName} pl-7 font-mono`}
                />
              </div>
              {usernameError && (
                <p className="mt-1 font-mono text-[11px] font-bold text-[#D9452B]">
                  {usernameError}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="ep-bio" className="block text-xs font-bold text-[#111111]">
              Bio
            </label>
            <textarea
              id="ep-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={`${inputClassName} mt-1.5`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ep-dob" className="block text-xs font-bold text-[#111111]">
                Date of birth
              </label>
              <input
                id="ep-dob"
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className={`${inputClassName} mt-1.5 font-mono`}
              />
            </div>

            <div>
              <label htmlFor="ep-occupation" className="block text-xs font-bold text-[#111111]">
                College or Occupation
              </label>
              <input
                id="ep-occupation"
                type="text"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="e.g. Product Designer · Mumbai"
                className={`${inputClassName} mt-1.5`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="ep-city" className="block text-xs font-bold text-[#111111]">
                  City
                </label>
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleDetectLocation}
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#D9452B] hover:underline"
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
                className={`${inputClassName} mt-1.5`}
              />
            </div>

            <div>
              <label htmlFor="ep-area" className="block text-xs font-bold text-[#111111]">
                Area / Locality
              </label>
              <input
                id="ep-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className={`${inputClassName} mt-1.5`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ep-instagram" className="block text-xs font-bold text-[#111111]">
                Instagram handle <span className="font-medium text-[#3F3B37]">(optional)</span>
              </label>
              <input
                id="ep-instagram"
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="username"
                className={`${inputClassName} mt-1.5 font-mono`}
              />
            </div>

            <div>
              <label htmlFor="ep-linkedin" className="block text-xs font-bold text-[#111111]">
                LinkedIn URL <span className="font-medium text-[#3F3B37]">(optional)</span>
              </label>
              <input
                id="ep-linkedin"
                type="url"
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className={`${inputClassName} mt-1.5 font-mono text-xs`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="ep-languages" className="block text-xs font-bold text-[#111111]">
              Languages <span className="font-medium text-[#3F3B37]">(comma-separated)</span>
            </label>
            <input
              id="ep-languages"
              type="text"
              value={languagesInput}
              onChange={(e) => setLanguagesInput(e.target.value)}
              placeholder="English, Hindi, Marathi"
              className={`${inputClassName} mt-1.5`}
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-[#111111]">Interests</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {APPROVED_CATEGORY_LIST.map((cat) => {
                const active = interests.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleInterest(cat)}
                    className={`rounded-[5px] border-2 border-[#111111] px-3 py-1.5 text-xs font-bold transition-all ${
                      active
                        ? 'bg-[#153E35] text-[#FAF7EE] shadow-[2px_2px_0px_#111111]'
                        : 'bg-[#FAF7EE] text-[#111111] hover:bg-[#FFE58F]'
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
              className="flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3 text-xs font-bold text-[#111111]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
              <span>{error}</span>
            </div>
          )}

          {savedNotice && (
            <div className="flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-3 text-xs font-bold text-[#FAF7EE]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE58F]" strokeWidth={2.25} />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t-2 border-[#111111] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="brutal-btn rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#153E35] px-5 py-2 text-xs font-bold text-[#FAF7EE] disabled:opacity-60"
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
