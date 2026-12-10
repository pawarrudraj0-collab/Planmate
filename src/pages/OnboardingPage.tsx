import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  Check,
  Cpu,
  Dumbbell,
  Film,
  Loader2,
  LocateFixed,
  MapPin,
  Mountain,
  Palette,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { APPROVED_CATEGORIES } from '../data/samplePlans';
import { reverseGeocodeCoordinates, validateUsername } from '../lib/geocoding';
import type { ApprovedCategory } from '../types/planmate';

const CATEGORY_ICONS: Record<ApprovedCategory, LucideIcon> = {
  'Sports & Fitness': Dumbbell,
  'Tech & Learning': Cpu,
  Entertainment: Film,
  'Outdoor Activities': Mountain,
  'Social & Creative': Palette,
};

const SUGGESTED_CITIES = ['Mumbai', 'Bengaluru', 'Delhi NCR', 'Pune', 'Hyderabad'];

const CITY_AREAS: Record<string, string[]> = {
  Mumbai: ['Vasai-Virar', 'Bandra', 'Powai', 'Andheri', 'Thane', 'Navi Mumbai'],
  Bengaluru: ['Indiranagar', 'Koramangala', 'HSR Layout', 'Jayanagar', 'Whitefield'],
  'Delhi NCR': ['Hauz Khas', 'Connaught Place', 'Gurugram Cyber City', 'Noida Sector 18'],
  Pune: ['Koregaon Park', 'Kothrud', 'Baner', 'Viman Nagar'],
  Hyderabad: ['Jubilee Hills', 'Banjara Hills', 'Gachibowli', 'Kondapur'],
};

const MIN_INTERESTS = 2;

export function OnboardingPage() {
  const navigate = useNavigate();
  const { user, profile, loading: authLoading, isConfigured, updateProfile } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [bio, setBio] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [occupationOrCollege, setOccupationOrCollege] = useState('');
  const [interests, setInterests] = useState<ApprovedCategory[]>([]);
  const [city, setCity] = useState('Mumbai');
  const [area, setArea] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isConfigured && !authLoading && !user) {
      navigate('/auth', { replace: true });
    }
  }, [isConfigured, authLoading, user, navigate]);

  useEffect(() => {
    if (profile) {
      if (profile.full_name) setFullName(profile.full_name);
      if (profile.username) setUsername(profile.username);
      if (profile.bio) setBio(profile.bio);
      if (profile.date_of_birth) setDateOfBirth(profile.date_of_birth);
      if (profile.occupation_or_college) setOccupationOrCollege(profile.occupation_or_college);
      if (Array.isArray(profile.interests) && profile.interests.length > 0) {
        setInterests(profile.interests);
      }
      if (profile.city) setCity(profile.city);
      if (profile.area) setArea(profile.area);
      if (profile.latitude != null) setLatitude(profile.latitude);
      if (profile.longitude != null) setLongitude(profile.longitude);
    }
  }, [profile]);

  if (authLoading || (isConfigured && !user)) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6 lg:px-8">
        <div className="inline-flex items-center gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] px-5 py-3 text-sm font-bold text-[#111111] shadow-[4px_4px_0px_#111111]">
          <Loader2 className="h-4 w-4 animate-spin text-[#D9452B]" />
          <span>{authLoading ? 'Loading your profile…' : 'Redirecting to sign in…'}</span>
        </div>
      </section>
    );
  }

  const usernameError = usernameTouched || username.length > 0 ? validateUsername(username) : null;

  const toggleInterest = (cat: ApprovedCategory) => {
    setInterests((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const handleDetectLocation = () => {
    setError(null);
    setLocationNote(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNote(
        'Geolocation is not supported by your browser. Enter your city and area manually.'
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        setLatitude(lat);
        setLongitude(lon);
        try {
          const geo = await reverseGeocodeCoordinates(lat, lon);
          if (geo.city) setCity(geo.city);
          if (geo.area) setArea(geo.area);
          setLocationNote(
            geo.city || geo.area
              ? `Detected location: ${[geo.area, geo.city].filter(Boolean).join(', ')}`
              : 'Coordinates captured. Please confirm your city and area below.'
          );
        } catch {
          setLocationNote(
            'Coordinates captured, but reverse lookup failed. Please enter your city and area manually.'
          );
        } finally {
          setLocating(false);
        }
      },
      (geoErr) => {
        setLocating(false);
        setLocationNote(
          geoErr.code === geoErr.PERMISSION_DENIED
            ? 'Location permission was denied. You can select or enter your city and area manually below.'
            : 'Unable to detect your location automatically. Please select or enter it manually.'
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!fullName.trim()) {
        setError('Please enter your display name.');
        return;
      }
      setUsernameTouched(true);
      const uErr = validateUsername(username);
      if (uErr) {
        setError(uErr);
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (interests.length < MIN_INTERESTS) {
        setError(
          `Pick at least ${MIN_INTERESTS} interests so we can tailor your Activity-first feed.`
        );
        return;
      }
      setStep(3);
    }
  };

  const handleFinish = async () => {
    setError(null);
    if (!city.trim()) {
      setError('Please select or enter your city.');
      return;
    }

    if (!isConfigured || !user) {
      setError(
        'Cannot save profile yet: configure Supabase in .env and sign in first so your profile persists to PostgreSQL.'
      );
      return;
    }

    setSaving(true);
    try {
      const result = await updateProfile({
        full_name: fullName,
        username,
        bio,
        interests,
        city,
        area,
        date_of_birth: dateOfBirth || null,
        occupation_or_college: occupationOrCollege || null,
        latitude,
        longitude,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      navigate('/discover', { replace: true });
    } finally {
      setSaving(false);
    }
  };

  const suggestedAreas = CITY_AREAS[city] ?? [];
  const remainingInterests = Math.max(0, MIN_INTERESTS - interests.length);
  const inputClassName =
    'w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 transition-all focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:shadow-[0_0_0_3px_rgba(217,69,43,0.22)] focus:outline-none';

  return (
    <section className="mx-auto max-w-[780px] px-4 py-12 sm:px-6 md:py-16">
      {/* Dayzi-Style Segmented Progress Header */}
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2" aria-label={`Onboarding step ${step} of 3`}>
          {[1, 2, 3].map((num) => (
            <div
              key={num}
              className={`h-2.5 rounded-[3px] border-2 border-[#111111] transition-colors ${
                num < step
                  ? 'bg-[#153E35]'
                  : num === step
                    ? 'bg-[#D9452B]'
                    : 'bg-[#FFFFFF]'
              }`}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#D9452B]">
              0{step} OF 03
            </p>
            <h1 className="mt-1.5 text-[clamp(1.85rem,4vw,2.75rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#111111]">
              {step === 1 && 'Introduce yourself.'}
              {step === 2 && 'Pick your activity vibes.'}
              {step === 3 && 'Where do you make plans?'}
            </h1>
          </div>

          <span className="rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1 font-mono text-xs font-bold text-[#111111] shadow-[3px_3px_0px_#111111]">
            {step === 2
              ? `${interests.length}/${APPROVED_CATEGORIES.length} selected`
              : `Step 0${step} / 03`}
          </span>
        </div>
      </div>

      {!isConfigured && (
        <div className="mt-6 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-4 text-xs font-medium text-[#111111] shadow-[3px_3px_0px_#111111]">
          <strong>Preview Note:</strong> You can step through all 3 onboarding stages now. Saving
          to Supabase requires <code className="font-mono font-bold">.env</code> keys and an active
          session.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3.5 text-xs font-semibold text-[#111111] shadow-[3px_3px_0px_#111111]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
          <span>{error}</span>
        </div>
      )}

      {/* Main Neo-Brutalist Card */}
      <div className="mt-6 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[8px_8px_0px_#111111] sm:p-8">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <label htmlFor="ob-fullname" className="block text-xs font-bold text-[#111111]">
                Display name
              </label>
              <input
                id="ob-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rohan Deshmukh"
                className={`${inputClassName} mt-1.5`}
              />
            </div>

            <div>
              <label htmlFor="ob-username" className="block text-xs font-bold text-[#111111]">
                Username
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-[#3F3B37]">
                  @
                </span>
                <input
                  id="ob-username"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsernameTouched(true);
                    setUsername(e.target.value);
                  }}
                  onBlur={() => setUsernameTouched(true)}
                  placeholder="rohan_d"
                  aria-invalid={Boolean(usernameError)}
                  className={`${inputClassName} pl-8 font-mono ${
                    usernameError ? 'border-[#D9452B]' : ''
                  }`}
                />
              </div>
              {usernameError ? (
                <p role="alert" className="mt-1.5 font-mono text-xs font-bold text-[#D9452B]">
                  {usernameError}
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] font-medium text-[#3F3B37]">
                  3–24 characters using letters, numbers, and underscores only (no spaces or special
                  characters).
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ob-dob" className="block text-xs font-bold text-[#111111]">
                  Date of birth{' '}
                  <span className="font-medium text-[#3F3B37]">(optional, 18+/21+ plans)</span>
                </label>
                <div className="relative mt-1.5">
                  <Calendar
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D9452B]"
                    strokeWidth={2.25}
                  />
                  <input
                    id="ob-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={`${inputClassName} pl-10 font-mono`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ob-occupation" className="block text-xs font-bold text-[#111111]">
                  College or Occupation{' '}
                  <span className="font-medium text-[#3F3B37]">(optional)</span>
                </label>
                <div className="relative mt-1.5">
                  <Briefcase
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#153E35]"
                    strokeWidth={2.25}
                  />
                  <input
                    id="ob-occupation"
                    type="text"
                    value={occupationOrCollege}
                    onChange={(e) => setOccupationOrCollege(e.target.value)}
                    placeholder="e.g. IIT Bombay · Product Designer"
                    className={`${inputClassName} pl-10`}
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="ob-bio" className="block text-xs font-bold text-[#111111]">
                Short bio <span className="font-medium text-[#3F3B37]">(optional)</span>
              </label>
              <textarea
                id="ob-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Weekend trail runner, TypeScript builder, and occasional ceramicist."
                className={`${inputClassName} mt-1.5`}
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <p className="text-sm font-medium text-[#3F3B37]">
              Pick at least {MIN_INTERESTS} of PlanMate&apos;s five approved categories to tailor
              your feed. You can always browse all categories in Discover.
            </p>

            {/* Dayzi Step 01 Pattern: Selected Pills Tray at Top with × Dismiss */}
            {interests.length > 0 && (
              <div className="mt-4 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#3F3B37]">
                  SELECTED VIBES
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {interests.map((cat, idx) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleInterest(cat)}
                      className={`inline-flex items-center gap-1.5 rounded-[5px] border-2 border-[#111111] px-3 py-1.5 text-xs font-bold shadow-[3px_3px_0px_#111111] transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 ${
                        idx % 2 === 0
                          ? 'bg-[#153E35] text-[#FAF7EE]'
                          : 'bg-[#D9452B] text-[#FFFFFF]'
                      }`}
                    >
                      <span>{cat}</span>
                      <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Selectable Category Cards */}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {APPROVED_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.id];
                const selected = interests.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleInterest(cat.id)}
                    aria-pressed={selected}
                    className={`flex items-start gap-3 rounded-[6px] border-2 border-[#111111] p-4 text-left transition-all duration-150 ${
                      selected
                        ? 'bg-[#FFE58F] text-[#111111] shadow-[4px_4px_0px_#111111]'
                        : 'bg-[#FAF7EE] text-[#111111] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#FFFFFF] hover:shadow-[3px_3px_0px_#111111]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#111111] ${
                        selected
                          ? 'bg-[#153E35] text-[#FAF7EE]'
                          : 'bg-[#FFFFFF] text-[#D9452B]'
                      }`}
                    >
                      {selected ? (
                        <Check className="h-4 w-4" strokeWidth={2.5} />
                      ) : (
                        <Icon className="h-4 w-4" strokeWidth={2} />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-[#111111]">{cat.id}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#3F3B37]">
                        {cat.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Dayzi-style live quota helper */}
            <p className="mt-5 font-mono text-xs font-bold uppercase tracking-wider text-[#3F3B37]">
              {remainingInterests > 0
                ? `Pick at least ${MIN_INTERESTS} interests to continue (${remainingInterests} more needed)`
                : `Ready to continue · ${interests.length} selected`}
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            {/* Tactile #FFE58F GPS Action Card */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-4 shadow-[4px_4px_0px_#111111]">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                  Auto-fill from GPS
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">
                  Uses browser location + OpenStreetMap Nominatim to prefill your city &amp; area.
                </p>
              </div>
              <button
                type="button"
                disabled={locating}
                onClick={handleDetectLocation}
                className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111] disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#153E35]" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                )}
                {locating ? 'Detecting…' : 'Detect My Location'}
              </button>
            </div>

            {locationNote && (
              <p className="rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-xs font-semibold text-[#111111]">
                {locationNote}
              </p>
            )}

            <div>
              <label htmlFor="ob-city" className="block text-xs font-bold text-[#111111]">
                City
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {SUGGESTED_CITIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCity(c);
                      setArea('');
                    }}
                    className={`rounded-[6px] border-2 border-[#111111] px-3.5 py-1.5 text-xs font-bold transition-all ${
                      city === c
                        ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
                        : 'bg-[#FAF7EE] text-[#111111] hover:bg-[#FFE58F]'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="relative mt-3">
                <MapPin
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D9452B]"
                  strokeWidth={2.25}
                />
                <input
                  id="ob-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Enter your city"
                  className={`${inputClassName} pl-10`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="ob-area" className="block text-xs font-bold text-[#111111]">
                Neighborhood / Area <span className="font-medium text-[#3F3B37]">(optional)</span>
              </label>

              {suggestedAreas.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestedAreas.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setArea(a)}
                      className={`rounded-[5px] border-2 border-[#111111] px-3 py-1 text-xs font-bold transition-all ${
                        area === a
                          ? 'bg-[#FFE58F] text-[#111111] shadow-[2px_2px_0px_#111111]'
                          : 'bg-[#FAF7EE] text-[#3F3B37] hover:bg-[#FFFFFF] hover:text-[#111111]'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              )}

              <input
                id="ob-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Bandra, Vasai-Virar, Powai..."
                className={`${inputClassName} mt-3`}
              />
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-8 flex items-center justify-between border-t-2 border-[#111111] pt-6">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep((prev) => (prev === 3 ? 2 : 1));
              }}
              className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-2.5 text-sm font-bold text-[#111111]"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.25} />
              Back
            </button>
          ) : (
            <span />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#D9452B] px-6 py-2.5 text-sm font-bold text-[#FFFFFF]"
            >
              Continue
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#153E35] px-6 py-2.5 text-sm font-bold text-[#FAF7EE] disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving profile…</span>
                </>
              ) : (
                <>
                  <span>Complete setup</span>
                  <Check className="h-4 w-4" strokeWidth={2.5} />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
