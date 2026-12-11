import { useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  LocateFixed,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { reverseGeocodeCoordinates, validateUsername } from '../lib/geocoding';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import {
  ICEBREAKER_QUESTIONS,
  PRESET_BANNERS,
  uploadProfileImage,
} from '../services/profileService';
import {
  APPROVED_CATEGORY_LIST,
  type ApprovedCategory,
  type Profile,
  type ProfilePrompt,
} from '../types/planmate';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialProfile: Profile | null;
  fallbackName: string;
}

function getBannerClass(preset: string | null | undefined): string {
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

export function EditProfileModal({
  isOpen,
  onClose,
  initialProfile,
  fallbackName,
}: EditProfileModalProps) {
  const { user, updateProfile, isConfigured } = useAuth();

  const [fullName, setFullName] = useState(initialProfile?.full_name || fallbackName || '');
  const [username, setUsername] = useState(initialProfile?.username || '');
  const [bio, setBio] = useState(initialProfile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialProfile?.avatar_url ?? null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(initialProfile?.banner_url ?? null);
  const [presetBanner, setPresetBanner] = useState<string>(
    initialProfile?.preset_banner || 'grid'
  );
  const [dateOfBirth, setDateOfBirth] = useState(initialProfile?.date_of_birth || '');
  const [occupation, setOccupation] = useState(initialProfile?.occupation_or_college || '');
  const [city, setCity] = useState(initialProfile?.city || 'Mumbai');
  const [area, setArea] = useState(initialProfile?.area || '');
  const [instagram, setInstagram] = useState(initialProfile?.instagram_handle || '');
  const [linkedin, setLinkedin] = useState(initialProfile?.linkedin_url || '');
  const [twitter, setTwitter] = useState(initialProfile?.twitter_handle || '');
  const [website, setWebsite] = useState(initialProfile?.website_url || '');
  const [languagesInput, setLanguagesInput] = useState(
    (initialProfile?.languages ?? []).join(', ')
  );
  const [interests, setInterests] = useState<ApprovedCategory[]>(
    initialProfile?.interests && initialProfile.interests.length > 0
      ? initialProfile.interests
      : [APPROVED_CATEGORY_LIST[0]]
  );
  const [prompts, setPrompts] = useState<ProfilePrompt[]>(
    Array.isArray(initialProfile?.prompts) ? initialProfile.prompts.slice(0, 3) : []
  );
  const [latitude, setLatitude] = useState<number | null>(initialProfile?.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(initialProfile?.longitude ?? null);

  const [uploadingMedia, setUploadingMedia] = useState<'avatar' | 'banner' | null>(null);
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

  const handleMediaUpload = async (kind: 'avatar' | 'banner', e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingMedia(kind);
    try {
      const uid = user?.id ?? initialProfile?.id ?? 'preview-user';
      const res = await uploadProfileImage(uid, kind, file);
      if (res.error || !res.publicUrl) {
        setError(res.error ?? `Failed to upload ${kind}.`);
        return;
      }
      if (kind === 'avatar') {
        setAvatarUrl(res.publicUrl);
      } else {
        setBannerUrl(res.publicUrl);
      }
    } finally {
      setUploadingMedia(null);
    }
  };

  const addPrompt = () => {
    if (prompts.length >= 3) return;
    const unused =
      ICEBREAKER_QUESTIONS.find((q) => !prompts.some((p) => p.question === q)) ??
      ICEBREAKER_QUESTIONS[0];
    setPrompts((prev) => [...prev, { question: unused, answer: '' }]);
  };

  const updatePrompt = (idx: number, patch: Partial<ProfilePrompt>) => {
    setPrompts((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const removePrompt = (idx: number) => {
    setPrompts((prev) => prev.filter((_, i) => i !== idx));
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
    if (website.trim() && !sanitizeHttpUrl(website)) {
      setError('Website / GitHub URL must start with http:// or https://.');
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

    const cleanPrompts = prompts
      .map((p) => ({ question: p.question.trim(), answer: p.answer.trim() }))
      .filter((p) => p.question && p.answer);

    setSaving(true);
    try {
      const res = await updateProfile({
        full_name: fullName,
        username,
        bio,
        interests,
        city,
        area,
        avatar_url: avatarUrl,
        banner_url: bannerUrl,
        preset_banner: presetBanner,
        date_of_birth: dateOfBirth || null,
        occupation_or_college: occupation || null,
        instagram_handle: instagram || null,
        linkedin_url: linkedin.trim() || null,
        twitter_handle: twitter || null,
        website_url: website.trim() || null,
        languages,
        prompts: cleanPrompts,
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

  const initials = (fullName.trim() || 'PM')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-modal-title"
      className="fixed inset-0 z-[9990] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-[12px] border-2 border-[#111111] bg-[#FFFFFF] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[8px_8px_0px_#111111] sm:rounded-[8px] sm:p-6">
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
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Cover Banner & Profile Photo Upload */}
          <div className="overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FAF7EE]">
            <div
              className={`relative h-32 w-full border-b-2 border-[#111111] ${
                bannerUrl ? 'bg-[#111111]' : getBannerClass(presetBanner)
              }`}
            >
              {bannerUrl && (
                <img
                  src={bannerUrl}
                  alt="Cover banner preview"
                  className="h-full w-full object-cover"
                />
              )}

              <div className="absolute right-3 top-3 flex flex-wrap gap-2">
                <label className="brutal-btn inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#111111]">
                  {uploadingMedia === 'banner' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                  )}
                  Upload Banner
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleMediaUpload('banner', e)}
                    className="sr-only"
                  />
                </label>
                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl(null)}
                    className="brutal-btn rounded-[6px] bg-[#FAF7EE] px-2.5 py-1.5 text-xs font-bold text-[#111111]"
                  >
                    Use Pattern
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 px-4 pb-4 pt-3">
              <div className="flex items-center gap-3.5">
                <div className="relative -mt-10 h-16 w-16 shrink-0 overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] shadow-[3px_3px_0px_#111111]">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Profile avatar preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center font-mono text-base font-extrabold text-[#111111]">
                      {initials}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="brutal-btn inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#111111]">
                    {uploadingMedia === 'avatar' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
                    )}
                    Upload Photo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleMediaUpload('avatar', e)}
                      className="sr-only"
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      className="text-xs font-bold text-[#D9452B] hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {/* 4 Neo-Brutalist Preset Banner Patterns */}
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase text-[#3F3B37]">
                  Pattern:
                </span>
                {PRESET_BANNERS.map((pat) => {
                  const active = !bannerUrl && presetBanner === pat.id;
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      title={pat.label}
                      onClick={() => {
                        setBannerUrl(null);
                        setPresetBanner(pat.id);
                      }}
                      className={`h-6 w-8 rounded-[4px] border-2 border-[#111111] ${getBannerClass(
                        pat.id
                      )} ${active ? 'ring-2 ring-[#D9452B] ring-offset-1' : ''}`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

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

          {/* Social Links */}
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
              <label htmlFor="ep-twitter" className="block text-xs font-bold text-[#111111]">
                X / Twitter handle <span className="font-medium text-[#3F3B37]">(optional)</span>
              </label>
              <input
                id="ep-twitter"
                type="text"
                value={twitter}
                onChange={(e) => setTwitter(e.target.value)}
                placeholder="handle"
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

            <div>
              <label htmlFor="ep-website" className="block text-xs font-bold text-[#111111]">
                Website / GitHub URL <span className="font-medium text-[#3F3B37]">(optional)</span>
              </label>
              <input
                id="ep-website"
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://github.com/..."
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

          {/* Optional Icebreaker Prompts (up to 3) */}
          <div className="rounded-[8px] border-2 border-[#111111] bg-[#FAF7EE] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-[#111111]">
                  Icebreaker Prompts ({prompts.length}/3)
                </p>
                <p className="text-[11px] font-medium text-[#3F3B37]">
                  Helps hosts and attendees know your vibe before meeting up.
                </p>
              </div>
              {prompts.length < 3 && (
                <button
                  type="button"
                  onClick={addPrompt}
                  className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#FFE58F] px-3 py-1.5 text-xs font-bold text-[#111111]"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                  Add Prompt
                </button>
              )}
            </div>

            {prompts.length > 0 && (
              <div className="mt-3 space-y-3">
                {prompts.map((prompt, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={prompt.question}
                        onChange={(e) => updatePrompt(idx, { question: e.target.value })}
                        className="w-full rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1.5 text-xs font-bold text-[#111111]"
                      >
                        {ICEBREAKER_QUESTIONS.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removePrompt(idx)}
                        aria-label="Remove prompt"
                        className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] p-1.5 text-[#D9452B] hover:bg-[#FFE58F]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={160}
                      value={prompt.answer}
                      onChange={(e) => updatePrompt(idx, { answer: e.target.value })}
                      placeholder="Write a crisp 1-line answer..."
                      className={`${inputClassName} text-xs`}
                    />
                  </div>
                ))}
              </div>
            )}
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
              disabled={saving || uploadingMedia !== null}
              className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#153E35] px-5 py-2 text-xs font-bold text-[#FAF7EE] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
