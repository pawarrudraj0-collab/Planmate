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
        <div className="inline-flex items-center gap-2.5 rounded-full border border-border bg-card px-5 py-3 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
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
      setLocationNote('Geolocation is not supported by your browser. Enter your city and area manually.');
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
          setLocationNote('Coordinates captured, but reverse lookup failed. Please enter your city and area manually.');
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
      if (interests.length === 0) {
        setError('Select at least one category so we can tailor your Activity-first feed.');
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

  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16 lg:px-8">
      {/* Step Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-accent">
            Onboarding · Step 0{step} of 03
          </p>
          <h1 className="mt-2 font-serif text-3xl tracking-tight text-ink sm:text-4xl">
            {step === 1 && 'Introduce yourself'}
            {step === 2 && 'Pick your activity interests'}
            {step === 3 && 'Where do you usually make plans?'}
          </h1>
        </div>

        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((num) => (
            <span
              key={num}
              className={`h-2 rounded-full transition-all ${
                num === step
                  ? 'w-8 bg-primary'
                  : num < step
                    ? 'w-2 bg-primary/50'
                    : 'w-2 bg-border'
              }`}
            />
          ))}
        </div>
      </div>

      {!isConfigured && (
        <div className="mt-6 rounded-xl border border-border bg-surface/70 p-4 text-xs text-ink-muted">
          <strong className="text-ink">Preview Note:</strong> You can step through all 3 onboarding
          stages now. Saving to Supabase requires <code className="font-mono">.env</code> keys and
          an active session.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-xl border border-accent/40 bg-accent/10 p-3.5 text-xs text-ink"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <label htmlFor="ob-fullname" className="block text-xs font-semibold text-ink">
                Display name
              </label>
              <input
                id="ob-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rohan Deshmukh"
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ob-username" className="block text-xs font-semibold text-ink">
                Username
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-ink-muted">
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
                  className={`w-full rounded-xl border bg-canvas py-2.5 pl-8 pr-3.5 font-mono text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none ${
                    usernameError
                      ? 'border-accent focus:border-accent'
                      : 'border-border focus:border-primary'
                  }`}
                />
              </div>
              {usernameError ? (
                <p role="alert" className="mt-1.5 text-xs text-accent">
                  {usernameError}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-ink-muted">
                  3–24 characters using letters, numbers, and underscores only (no spaces or special
                  characters).
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ob-dob" className="block text-xs font-semibold text-ink">
                  Date of birth <span className="font-normal text-ink-muted">(optional, for 18+/21+ plans)</span>
                </label>
                <div className="relative mt-1.5">
                  <Calendar
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    strokeWidth={1.75}
                  />
                  <input
                    id="ob-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full rounded-xl border border-border bg-canvas py-2.5 pl-10 pr-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ob-occupation" className="block text-xs font-semibold text-ink">
                  College or Occupation <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <div className="relative mt-1.5">
                  <Briefcase
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    strokeWidth={1.75}
                  />
                  <input
                    id="ob-occupation"
                    type="text"
                    value={occupationOrCollege}
                    onChange={(e) => setOccupationOrCollege(e.target.value)}
                    placeholder="e.g. IIT Bombay · Product Designer"
                    className="w-full rounded-xl border border-border bg-canvas py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="ob-bio" className="block text-xs font-semibold text-ink">
                Short bio <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <textarea
                id="ob-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Weekend trail runner, TypeScript builder, and occasional ceramicist."
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <p className="text-sm text-ink-muted">
              Choose one or more of PlanMate&apos;s five approved categories. You can always browse
              all categories in Discover.
            </p>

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
                    className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                      selected
                        ? 'border-primary bg-primary/10 text-ink'
                        : 'border-border bg-canvas text-ink hover:bg-surface'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-primary bg-primary text-primary-ink'
                          : 'border-border bg-card text-accent'
                      }`}
                    >
                      {selected ? (
                        <Check className="h-4 w-4" strokeWidth={2.25} />
                      ) : (
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">{cat.id}</p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {cat.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/65 p-4">
              <div>
                <p className="text-xs font-semibold text-ink">Auto-fill from GPS</p>
                <p className="text-[11px] text-ink-muted">
                  Uses browser location + OpenStreetMap Nominatim to prefill your city &amp; area.
                </p>
              </div>
              <button
                type="button"
                disabled={locating}
                onClick={handleDetectLocation}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                )}
                {locating ? 'Detecting…' : 'Detect My Location'}
              </button>
            </div>

            {locationNote && (
              <p className="rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-xs text-ink-muted">
                {locationNote}
              </p>
            )}

            <div>
              <label htmlFor="ob-city" className="block text-xs font-semibold text-ink">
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
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      city === c
                        ? 'border-primary bg-primary text-primary-ink'
                        : 'border-border bg-canvas text-ink hover:bg-surface'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="relative mt-3">
                <MapPin
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  strokeWidth={1.75}
                />
                <input
                  id="ob-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Enter your city"
                  className="w-full rounded-xl border border-border bg-canvas py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ob-area" className="block text-xs font-semibold text-ink">
                Neighborhood / Area <span className="font-normal text-ink-muted">(optional)</span>
              </label>

              {suggestedAreas.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestedAreas.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setArea(a)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        area === a
                          ? 'border-accent bg-accent/15 text-ink'
                          : 'border-border bg-canvas text-ink-muted hover:text-ink'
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
                className="mt-3 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-8 flex items-center justify-between border-t border-border pt-6">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep((prev) => (prev === 3 ? 2 : 1));
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              Back
            </button>
          ) : (
            <span />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90"
            >
              Continue
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving profile…</span>
                </>
              ) : (
                <>
                  <span>Complete setup</span>
                  <Check className="h-4 w-4" strokeWidth={2} />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
