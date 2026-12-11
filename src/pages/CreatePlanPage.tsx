import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Landmark,
  Loader2,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsPinUrl,
  searchPlacesNominatim,
  type PlaceSuggestion,
} from '../lib/geocoding';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import {
  fetchHostPayoutAccount,
  isPayoutAccountComplete,
  upsertHostPayoutAccount,
  type HostPayoutAccount,
  type PayoutMethod,
} from '../services/payoutService';
import {
  COVER_IMAGE_PRESETS,
  calculatePlatformFeeInr,
  createPlan,
  formatAgeCriteriaLabel,
} from '../services/plansService';
import { APPROVED_CATEGORY_LIST, type ApprovedCategory } from '../types/planmate';

const AREA_SUGGESTIONS = ['Vasai-Virar', 'Bandra', 'Powai', 'Andheri', 'Thane', 'Navi Mumbai'];

type AgePreset = 'all' | '16+' | '18+' | '21+' | 'custom';

function defaultDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return d.toISOString().slice(0, 10);
}

export function CreatePlanPage() {
  const navigate = useNavigate();
  const { user, isConfigured } = useAuth();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ApprovedCategory>('Sports & Fitness');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState(COVER_IMAGE_PRESETS[0].url);

  const [date, setDate] = useState(defaultDateString);
  const [startTime, setStartTime] = useState('07:30');
  const [endTime, setEndTime] = useState('09:30');
  const [registrationDeadline, setRegistrationDeadline] = useState('');
  const [locationName, setLocationName] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [area, setArea] = useState('Bandra');
  const [mapUrl, setMapUrl] = useState('');
  const [venueLat, setVenueLat] = useState<number | null>(null);
  const [venueLng, setVenueLng] = useState<number | null>(null);

  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [suppressSearch, setSuppressSearch] = useState(false);

  const [capacity, setCapacity] = useState(10);
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [requiresRiskWaiver, setRequiresRiskWaiver] = useState(false);

  const [agePreset, setAgePreset] = useState<AgePreset>('all');
  const [customMinAge, setCustomMinAge] = useState<number>(18);
  const [customMaxAge, setCustomMaxAge] = useState<number>(35);

  const [isPaid, setIsPaid] = useState(false);
  const [basePriceInr, setBasePriceInr] = useState(500);

  // Host Payout Account check & inline setup for Paid plans
  const [payoutAccount, setPayoutAccount] = useState<HostPayoutAccount | null>(null);
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('upi');
  const [payoutHolder, setPayoutHolder] = useState('');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutBankAcc, setPayoutBankAcc] = useState('');
  const [payoutIfsc, setPayoutIfsc] = useState('');
  const [payoutRouteId, setPayoutRouteId] = useState('');
  const [savingPayout, setSavingPayout] = useState(false);
  const [payoutNotice, setPayoutNotice] = useState<string | null>(null);

  useEffect(() => {
    const uid = user?.id ?? (!isConfigured ? 'preview-host-1' : null);
    if (!uid) return;
    let active = true;
    fetchHostPayoutAccount(uid).then((acc) => {
      if (!active || !acc) return;
      setPayoutAccount(acc);
      setPayoutMethod(acc.payout_method);
      setPayoutHolder(acc.account_holder_name);
      setPayoutUpi(acc.upi_id ?? '');
      setPayoutBankAcc(acc.bank_account_number ?? '');
      setPayoutIfsc(acc.bank_ifsc ?? '');
      setPayoutRouteId(acc.razorpay_account_id ?? '');
    });
    return () => {
      active = false;
    };
  }, [user?.id, isConfigured]);

  const handleSavePayoutSetup = async () => {
    setError(null);
    setPayoutNotice(null);
    const uid = user?.id ?? 'preview-host-1';
    setSavingPayout(true);
    try {
      const res = await upsertHostPayoutAccount({
        userId: uid,
        payoutMethod,
        accountHolderName: payoutHolder,
        upiId: payoutUpi,
        bankAccountNumber: payoutBankAcc,
        bankIfsc: payoutIfsc,
        razorpayAccountId: payoutRouteId,
      });
      if (res.error || !res.account) {
        setError(res.error ?? 'Could not save payout details.');
        return;
      }
      setPayoutAccount(res.account);
      setPayoutNotice('Payout account saved! You will receive 100% of your ticket price.');
    } finally {
      setSavingPayout(false);
    }
  };

  const [submitting, setSubmitting] = useState<'draft' | 'open' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const platformFeeInr = calculatePlatformFeeInr(isPaid, basePriceInr);
  const totalPriceInr = isPaid ? basePriceInr + platformFeeInr : 0;

  const resolvedMinAge: number | null =
    agePreset === '16+'
      ? 16
      : agePreset === '18+'
        ? 18
        : agePreset === '21+'
          ? 21
          : agePreset === 'custom'
            ? customMinAge
            : null;
  const resolvedMaxAge: number | null = agePreset === 'custom' ? customMaxAge : null;
  const ageLabel = formatAgeCriteriaLabel(resolvedMinAge, resolvedMaxAge);

  // Debounced Nominatim place autocomplete when typing venue/address
  useEffect(() => {
    if (suppressSearch) {
      setSuppressSearch(false);
      return;
    }

    const q = locationName.trim();
    if (q.length < 3) {
      setPlaceSuggestions([]);
      setSearchingPlaces(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingPlaces(true);
      try {
        const queryWithCity =
          city.trim() && !q.toLowerCase().includes(city.toLowerCase())
            ? `${q}, ${city.trim()}`
            : q;
        const results = await searchPlacesNominatim(queryWithCity, controller.signal);
        setPlaceSuggestions(results);
      } catch {
        setPlaceSuggestions([]);
      } finally {
        setSearchingPlaces(false);
      }
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [locationName, city]);

  const handleSelectPlace = (suggestion: PlaceSuggestion) => {
    setSuppressSearch(true);
    setLocationName(suggestion.placeName);
    if (suggestion.city) setCity(suggestion.city);
    if (suggestion.area) setArea(suggestion.area);
    setVenueLat(suggestion.lat);
    setVenueLng(suggestion.lng);
    setMapUrl(buildGoogleMapsPinUrl(suggestion.lat, suggestion.lng));
    setPlaceSuggestions([]);
  };

  const handleCategoryChange = (nextCategory: ApprovedCategory) => {
    setCategory(nextCategory);
    if (nextCategory === 'Outdoor Activities') {
      setRequiresRiskWaiver(true);
    }
    const preset = COVER_IMAGE_PRESETS.find((item) => item.category === nextCategory);
    if (preset && COVER_IMAGE_PRESETS.some((item) => item.url === coverImageUrl)) {
      setCoverImageUrl(preset.url);
    }
  };

  const handleTogglePaid = (paid: boolean) => {
    setIsPaid(paid);
    if (paid) {
      setRequiresApproval(false);
    }
  };

  const handleSubmit = async (targetStatus: 'draft' | 'open') => {
    setError(null);

    if (!title.trim()) {
      setError('Please enter a plan title.');
      return;
    }
    if (!locationName.trim() || !city.trim()) {
      setError('Please enter both the venue/location name and city.');
      return;
    }
    if (!date || !startTime) {
      setError('Please choose a date and start time.');
      return;
    }
    if (capacity < 2 || capacity > 100) {
      setError('Capacity must be between 2 and 100.');
      return;
    }
    if (agePreset === 'custom') {
      if (customMinAge < 13 || customMinAge > 99) {
        setError('Minimum age must be between 13 and 99.');
        return;
      }
      if (customMaxAge < customMinAge || customMaxAge > 99) {
        setError('Maximum age must be greater than or equal to minimum age (up to 99).');
        return;
      }
    }
    if (isPaid && basePriceInr < 50) {
      setError('Paid plans must have a host ticket price of at least ₹50.');
      return;
    }
    if (isConfigured && !user) {
      setError('Please sign in first to publish or save a plan.');
      return;
    }

    const safeCoverUrl = sanitizeHttpUrl(coverImageUrl) ?? COVER_IMAGE_PRESETS[0].url;
    const safeMapUrl = mapUrl.trim() ? sanitizeHttpUrl(mapUrl) : null;
    if (mapUrl.trim() && !safeMapUrl) {
      setError('Google Maps link must start with http:// or https://.');
      return;
    }

    const startsAtDate = new Date(`${date}T${startTime}`);
    if (Number.isNaN(startsAtDate.getTime()) || startsAtDate.getTime() <= Date.now()) {
      setError('Event date and start time must be in the future.');
      return;
    }

    const endsAtDate = endTime ? new Date(`${date}T${endTime}`) : null;
    if (endsAtDate && endsAtDate.getTime() <= startsAtDate.getTime()) {
      setError('Event end time must be after the start time.');
      return;
    }

    const regDeadlineDate = registrationDeadline ? new Date(registrationDeadline) : null;
    if (regDeadlineDate) {
      if (Number.isNaN(regDeadlineDate.getTime())) {
        setError('Please enter a valid registration deadline.');
        return;
      }
      if (regDeadlineDate.getTime() <= Date.now()) {
        setError('Registration deadline must be in the future.');
        return;
      }
      if (regDeadlineDate.getTime() > startsAtDate.getTime()) {
        setError('Registration deadline must be on or before the event start time.');
        return;
      }
    }

    const startsAt = startsAtDate.toISOString();
    const endsAt = endsAtDate ? endsAtDate.toISOString() : undefined;
    const registrationDeadlineIso = regDeadlineDate ? regDeadlineDate.toISOString() : null;

    setSubmitting(targetStatus);
    try {
      const result = await createPlan({
        hostId: user?.id ?? 'preview-host-1',
        title,
        category,
        description,
        coverImageUrl: safeCoverUrl,
        startsAt,
        endsAt,
        registrationDeadline: registrationDeadlineIso,
        locationName,
        city,
        area,
        mapUrl: safeMapUrl ?? undefined,
        venueLat,
        venueLng,
        minAge: resolvedMinAge,
        maxAge: resolvedMaxAge,
        capacity,
        requiresApproval: isPaid ? false : requiresApproval,
        requiresRiskWaiver,
        isPaid,
        basePriceInr,
        status: targetStatus,
      });

      if (result.error || !result.plan) {
        setError(result.error ?? 'Could not create plan.');
        return;
      }

      navigate(`/plans/${result.plan.id}`);
    } finally {
      setSubmitting(null);
    }
  };

  const effectiveApproval = isPaid ? false : requiresApproval;
  const inputClassName =
    'w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 transition-all focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:outline-none';

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-10 sm:px-8 md:py-14">
      <div className="border-b-2 border-[#111111] pb-6">
        <span className="inline-block rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#111111] shadow-[3px_3px_0px_#111111]">
          HOST A PLAN · STRUCTURED SETUP
        </span>
        <h1 className="mt-4 text-[clamp(2rem,4.5vw,3.25rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#111111]">
          Create a real-world plan.
        </h1>
        <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed text-[#3F3B37] sm:text-base">
          Set clear expectations, exact capacity limits, venue map pin, and transparent INR
          pricing before anyone joins.
        </p>

        {/* Dayzi-Inspired Section-Step Jump Pills */}
        <div className="mt-5 flex flex-nowrap snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0">
          {[
            { href: '#step-basics', label: '01 Basics' },
            { href: '#step-schedule', label: '02 Schedule & Maps Pin' },
            { href: '#step-rules', label: '03 Capacity, Age & INR' },
          ].map((pill, idx) => (
            <a
              key={pill.href}
              href={pill.href}
              className={`snap-start inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-[6px] border-2 border-[#111111] px-3.5 py-1.5 font-mono text-xs font-bold shadow-[3px_3px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:min-h-0 ${
                idx === 0
                  ? 'bg-[#FFE58F] text-[#111111]'
                  : 'bg-[#FFFFFF] text-[#111111] hover:bg-[#FFE58F]'
              }`}
            >
              {pill.label}
            </a>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-4 text-sm font-bold text-[#111111] shadow-[4px_4px_0px_#111111]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-12">
        {/* Left Form Sections */}
        <div className="space-y-6 lg:col-span-7">
          {/* Section 1: Core Details */}
          <div
            id="step-basics"
            className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[4px_4px_0px_#111111]"
          >
            <h2 className="text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl">
              01. Activity &amp; Category
            </h2>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="plan-title" className="block text-xs font-bold text-[#111111]">
                  Plan title
                </label>
                <input
                  id="plan-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Carter Road Dawn 8K Pace Run & Filter Coffee"
                  className={`${inputClassName} mt-1.5`}
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-[#111111]">Approved category</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {APPROVED_CATEGORY_LIST.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryChange(cat)}
                      className={`rounded-[6px] border-2 border-[#111111] px-3.5 py-1.5 text-xs font-bold transition-all ${
                        category === cat
                          ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
                          : 'bg-[#FAF7EE] text-[#111111] hover:bg-[#FFE58F]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="plan-description" className="block text-xs font-bold text-[#111111]">
                  Description &amp; what to bring
                </label>
                <textarea
                  id="plan-description"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share pace, skill level, meeting point cues, and anything participants should bring."
                  className={`${inputClassName} mt-1.5`}
                />
              </div>

              <div>
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
                  <ImageIcon className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                  Cover artwork
                </span>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {COVER_IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCoverImageUrl(preset.url)}
                      title={preset.label}
                      className={`relative aspect-[4/3] overflow-hidden rounded-[6px] border-2 border-[#111111] transition-all ${
                        coverImageUrl === preset.url
                          ? 'shadow-[3px_3px_0px_#111111] ring-2 ring-[#D9452B]'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
                <input
                  type="url"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  placeholder="Or paste a custom cover image URL"
                  aria-label="Custom cover image URL"
                  className={`${inputClassName} mt-2.5 font-mono text-xs`}
                />
              </div>
            </div>
          </div>

          {/* Section 2: Schedule & Location */}
          <div
            id="step-schedule"
            className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[4px_4px_0px_#111111]"
          >
            <h2 className="text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl">
              02. Schedule &amp; Venue Pin
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="plan-date" className="block text-xs font-bold text-[#111111]">
                  Event Date
                </label>
                <input
                  id="plan-date"
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`${inputClassName} mt-1.5 font-mono`}
                />
              </div>
              <div>
                <label htmlFor="plan-start" className="block text-xs font-bold text-[#111111]">
                  Start time
                </label>
                <input
                  id="plan-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className={`${inputClassName} mt-1.5 font-mono`}
                />
              </div>
              <div>
                <label htmlFor="plan-end" className="block text-xs font-bold text-[#111111]">
                  End time
                </label>
                <input
                  id="plan-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className={`${inputClassName} mt-1.5 font-mono`}
                />
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="plan-reg-deadline" className="block text-xs font-bold text-[#111111]">
                Registration Cutoff / Deadline (optional)
              </label>
              <input
                id="plan-reg-deadline"
                type="datetime-local"
                value={registrationDeadline}
                max={date && startTime ? `${date}T${startTime}` : undefined}
                onChange={(e) => setRegistrationDeadline(e.target.value)}
                className={`${inputClassName} mt-1.5 font-mono`}
              />
              <p className="mt-1 text-[11px] font-medium text-[#3F3B37]">
                Registrations automatically close at this cutoff (defaults to event start time if left blank).
              </p>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="relative sm:col-span-2">
                <label htmlFor="plan-venue" className="block text-xs font-bold text-[#111111]">
                  Venue / Meeting point search
                </label>
                <div className="relative mt-1.5">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3F3B37]"
                    strokeWidth={2.25}
                  />
                  <input
                    id="plan-venue"
                    type="text"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder="Type a venue or street (e.g. Blue Tokai Powai, Carter Road Bandra)"
                    className={`${inputClassName} pl-10 pr-10`}
                  />
                  {searchingPlaces && (
                    <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#D9452B]" />
                  )}
                </div>

                {placeSuggestions.length > 0 && (
                  <ul
                    role="listbox"
                    aria-label="Venue suggestions"
                    className="mt-2 divide-y-2 divide-[#111111] overflow-hidden rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[4px_4px_0px_#111111]"
                  >
                    {placeSuggestions.map((item) => (
                      <li key={item.placeId}>
                        <button
                          type="button"
                          onClick={() => handleSelectPlace(item)}
                          className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-[#FFE58F]"
                        >
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D9452B]" />
                          <div className="min-w-0">
                            <p className="font-bold text-[#111111]">{item.placeName}</p>
                            <p className="truncate text-[11px] text-[#3F3B37]">{item.displayName}</p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label htmlFor="plan-city" className="block text-xs font-bold text-[#111111]">
                  City
                </label>
                <input
                  id="plan-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Mumbai"
                  className={`${inputClassName} mt-1.5`}
                />
              </div>

              <div>
                <label htmlFor="plan-area" className="block text-xs font-bold text-[#111111]">
                  Area / Locality
                </label>
                <input
                  id="plan-area"
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Bandra, Powai, Vasai-Virar..."
                  className={`${inputClassName} mt-1.5`}
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {AREA_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setArea(item)}
                  className={`rounded-[5px] border-2 border-[#111111] px-2.5 py-1 text-[11px] font-bold transition-all ${
                    area === item
                      ? 'bg-[#FFE58F] text-[#111111] shadow-[2px_2px_0px_#111111]'
                      : 'bg-[#FAF7EE] text-[#3F3B37] hover:bg-[#FFFFFF] hover:text-[#111111]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <label htmlFor="plan-map" className="block text-xs font-bold text-[#111111]">
                Google Maps pin link{' '}
                <span className="font-medium text-[#3F3B37]">
                  (auto-filled on place pick, or paste custom URL)
                </span>
              </label>
              <input
                id="plan-map"
                type="url"
                value={mapUrl}
                onChange={(e) => setMapUrl(e.target.value)}
                placeholder="https://www.google.com/maps/search/?api=1&query=..."
                className={`${inputClassName} mt-1.5 font-mono text-xs`}
              />
            </div>

            {venueLat != null && venueLng != null && (
              <div className="mt-4 overflow-hidden rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] shadow-[4px_4px_0px_#111111]">
                <div className="flex items-center justify-between border-b-2 border-[#111111] bg-[#FFE58F] px-3.5 py-2 font-mono text-[11px] font-bold text-[#111111]">
                  <span>
                    Pinned Coordinates: {venueLat.toFixed(4)}, {venueLng.toFixed(4)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setVenueLat(null);
                      setVenueLng(null);
                    }}
                    className="text-[#D9452B] underline"
                  >
                    Clear pin
                  </button>
                </div>
                <iframe
                  title="Venue map preview"
                  src={buildGoogleMapsEmbedUrl(venueLat, venueLng)}
                  loading="lazy"
                  className="h-52 w-full border-0"
                />
              </div>
            )}
          </div>

          {/* Section 3: Capacity, Age Criteria, Rules & Pricing */}
          <div
            id="step-rules"
            className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[4px_4px_0px_#111111]"
          >
            <h2 className="text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl">
              03. Capacity, Age Criteria &amp; INR Pricing
            </h2>

            <div className="mt-5 space-y-5">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="plan-capacity" className="text-xs font-bold text-[#111111]">
                    Max guest capacity (2–100)
                  </label>
                  <span className="rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#111111]">
                    {capacity} seats
                  </span>
                </div>
                <input
                  id="plan-capacity"
                  type="range"
                  min={2}
                  max={100}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="mt-2.5 w-full accent-[#153E35]"
                />
              </div>

              {/* Age Restriction Presets */}
              <div>
                <span className="block text-xs font-bold text-[#111111]">
                  Age restriction <span className="font-medium text-[#3F3B37]">(optional)</span>
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'all', label: 'All Ages' },
                      { id: '16+', label: '16+' },
                      { id: '18+', label: '18+' },
                      { id: '21+', label: '21+' },
                      { id: 'custom', label: 'Custom Min–Max' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAgePreset(preset.id)}
                      className={`rounded-[6px] border-2 border-[#111111] px-3.5 py-1.5 text-xs font-bold transition-all ${
                        agePreset === preset.id
                          ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
                          : 'bg-[#FAF7EE] text-[#111111] hover:bg-[#FFE58F]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {agePreset === 'custom' && (
                  <div className="mt-3 grid grid-cols-2 gap-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3.5">
                    <div>
                      <label
                        htmlFor="plan-min-age"
                        className="block text-[11px] font-bold text-[#111111]"
                      >
                        Min age (13–99)
                      </label>
                      <input
                        id="plan-min-age"
                        type="number"
                        min={13}
                        max={99}
                        value={customMinAge}
                        onChange={(e) => setCustomMinAge(Number(e.target.value))}
                        className={`${inputClassName} mt-1 bg-[#FFFFFF] font-mono`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="plan-max-age"
                        className="block text-[11px] font-bold text-[#111111]"
                      >
                        Max age (up to 99)
                      </label>
                      <input
                        id="plan-max-age"
                        type="number"
                        min={customMinAge}
                        max={99}
                        value={customMaxAge}
                        onChange={(e) => setCustomMaxAge(Number(e.target.value))}
                        className={`${inputClassName} mt-1 bg-[#FFFFFF] font-mono`}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Pricing Mode */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleTogglePaid(false)}
                  className={`rounded-[6px] border-2 border-[#111111] p-3.5 text-left transition-all ${
                    !isPaid
                      ? 'bg-[#FFE58F] text-[#111111] shadow-[4px_4px_0px_#111111]'
                      : 'bg-[#FAF7EE] text-[#3F3B37] hover:bg-[#FFFFFF]'
                  }`}
                >
                  <p className="text-sm font-extrabold text-[#111111]">Free Plan</p>
                  <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">
                    ₹0 ticket, ₹0 convenience fee
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleTogglePaid(true)}
                  className={`rounded-[6px] border-2 border-[#111111] p-3.5 text-left transition-all ${
                    isPaid
                      ? 'bg-[#FFE58F] text-[#111111] shadow-[4px_4px_0px_#111111]'
                      : 'bg-[#FAF7EE] text-[#3F3B37] hover:bg-[#FFFFFF]'
                  }`}
                >
                  <p className="text-sm font-extrabold text-[#111111]">Paid Ticket (INR)</p>
                  <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">
                    Instant checkout · Convenience Fee (10%, min ₹15)
                  </p>
                </button>
              </div>

              {isPaid && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="plan-price" className="block text-xs font-bold text-[#111111]">
                      Host ticket price (INR)
                    </label>
                    <div className="relative mt-1.5">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-[#111111]">
                        ₹
                      </span>
                      <input
                        id="plan-price"
                        type="number"
                        min={50}
                        step={10}
                        value={basePriceInr}
                        onChange={(e) => setBasePriceInr(Math.max(0, Number(e.target.value)))}
                        className={`${inputClassName} pl-8 font-mono`}
                      />
                    </div>
                  </div>

                  <div className="rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4 font-mono text-xs shadow-[3px_3px_0px_#111111]">
                    <div className="flex justify-between text-[#3F3B37]">
                      <span>You (Host) receive (100% of ticket price)</span>
                      <span className="font-bold text-[#153E35]">
                        ₹{basePriceInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="mt-1.5 flex justify-between text-[#3F3B37]">
                      <span>Convenience Fee (incl. all taxes)</span>
                      <span className="font-bold text-[#111111]">
                        ₹{platformFeeInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="mt-2.5 flex justify-between border-t-2 border-[#111111] pt-2.5 text-sm font-extrabold text-[#111111]">
                      <span>Attendee pays</span>
                      <span>₹{totalPriceInr.toLocaleString('en-IN')}</span>
                    </div>
                    <p className="mt-2.5 border-t border-dashed border-[#111111] pt-2 font-sans text-[11px] font-bold text-[#111111]">
                      Attendee pays: ₹{totalPriceInr.toLocaleString('en-IN')} → You (Host) receive: ₹
                      {basePriceInr.toLocaleString('en-IN')} (100% of ticket price) · PlanMate
                      Convenience Fee (incl. all taxes): ₹{platformFeeInr.toLocaleString('en-IN')}
                    </p>
                  </div>

                  {/* Inline Host Payout Setup when Paid & no payout account saved */}
                  {!isPayoutAccountComplete(payoutAccount) ? (
                    <div className="space-y-3 rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] p-4 shadow-[4px_4px_0px_#111111]">
                      <div className="flex items-start gap-2.5">
                        <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" strokeWidth={2.25} />
                        <div>
                          <p className="text-sm font-extrabold text-[#111111]">
                            Host Payout Setup (Required to receive 100% of ticket price)
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-[#111111]">
                            Save your UPI ID, Bank account, or optional Razorpay Linked Account ID
                            so PlanMate settles 100% of ₹{basePriceInr.toLocaleString('en-IN')} per
                            ticket to you.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: 'upi', label: 'UPI ID' },
                            { id: 'bank', label: 'Bank + IFSC' },
                            { id: 'razorpay_route', label: 'Razorpay Route (acc_...)' },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setPayoutMethod(m.id)}
                            className={`rounded-[5px] border-2 border-[#111111] px-3 py-1 text-xs font-bold ${
                              payoutMethod === m.id
                                ? 'bg-[#153E35] text-[#FAF7EE]'
                                : 'bg-[#FFFFFF] text-[#111111]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          value={payoutHolder}
                          onChange={(e) => setPayoutHolder(e.target.value)}
                          placeholder="Account holder full name"
                          className={`${inputClassName} bg-[#FFFFFF] text-xs`}
                        />

                        {payoutMethod === 'upi' ? (
                          <input
                            type="text"
                            value={payoutUpi}
                            onChange={(e) => setPayoutUpi(e.target.value)}
                            placeholder="UPI ID (e.g. name@okaxis)"
                            className={`${inputClassName} bg-[#FFFFFF] font-mono text-xs`}
                          />
                        ) : payoutMethod === 'bank' ? (
                          <>
                            <input
                              type="text"
                              value={payoutBankAcc}
                              onChange={(e) => setPayoutBankAcc(e.target.value)}
                              placeholder="Bank account number"
                              className={`${inputClassName} bg-[#FFFFFF] font-mono text-xs`}
                            />
                            <input
                              type="text"
                              value={payoutIfsc}
                              onChange={(e) => setPayoutIfsc(e.target.value)}
                              placeholder="IFSC code (e.g. HDFC0001234)"
                              className={`${inputClassName} bg-[#FFFFFF] font-mono text-xs uppercase`}
                            />
                          </>
                        ) : (
                          <input
                            type="text"
                            value={payoutRouteId}
                            onChange={(e) => setPayoutRouteId(e.target.value)}
                            placeholder="Razorpay Linked Account ID (acc_...)"
                            className={`${inputClassName} bg-[#FFFFFF] font-mono text-xs`}
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-[10px] font-bold text-[#111111]">
                          Stored privately in host_payout_accounts
                        </span>
                        <button
                          type="button"
                          disabled={savingPayout}
                          onClick={handleSavePayoutSetup}
                          className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#153E35] px-4 py-1.5 text-xs font-bold text-[#FAF7EE] disabled:opacity-60"
                        >
                          {savingPayout && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Save Payout Details
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-2 border-[#111111] bg-[#153E35] px-4 py-3 text-xs font-bold text-[#FAF7EE]">
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#FFE58F]" />
                        Payout account ready ({payoutAccount?.payout_method.toUpperCase()} ·{' '}
                        {payoutAccount?.account_holder_name})
                      </span>
                      <span className="font-mono text-[11px] text-[#FFE58F]">
                        100% ticket payout enabled
                      </span>
                    </div>
                  )}

                  {payoutNotice && (
                    <p className="font-mono text-xs font-bold text-[#153E35]">{payoutNotice}</p>
                  )}
                </div>
              )}

              {/* Host Approval Toggle with #FFE58F Paid Notice */}
              <label
                className={`flex items-start justify-between gap-4 rounded-[6px] border-2 border-[#111111] p-4 ${
                  isPaid
                    ? 'cursor-not-allowed bg-[#FFE58F] shadow-[3px_3px_0px_#111111]'
                    : 'cursor-pointer bg-[#FAF7EE]'
                }`}
              >
                <div>
                  <p className="text-sm font-extrabold text-[#111111]">Require host approval</p>
                  <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">
                    {isPaid
                      ? 'Paid events use instant booking upon payment — no host approval required.'
                      : 'Recommended for free plans. Guests submit a join request before receiving a confirmed seat.'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={isPaid}
                  checked={effectiveApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#153E35] disabled:cursor-not-allowed"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#111111]">
                    <ShieldAlert className="h-4 w-4 text-[#D9452B]" strokeWidth={2.25} />
                    Require outdoor / high-risk acknowledgement waiver
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">
                    {category === 'Outdoor Activities'
                      ? 'Auto-suggested for Outdoor Activities. Guests must acknowledge physical/terrain risks before joining.'
                      : 'Guests must accept a safety acknowledgement checkbox before requesting to join.'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={requiresRiskWaiver}
                  onChange={(e) => setRequiresRiskWaiver(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#153E35]"
                />
              </label>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => handleSubmit('draft')}
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#FFFFFF] px-5 py-2.5 text-sm font-bold text-[#111111] disabled:opacity-60"
            >
              {submitting === 'draft' && <Loader2 className="h-4 w-4 animate-spin" />}
              Save as Draft
            </button>

            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => handleSubmit('open')}
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#D9452B] px-6 py-2.5 text-sm font-bold text-[#FFFFFF] disabled:opacity-60"
            >
              {submitting === 'open' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" strokeWidth={2.5} />
              )}
              Publish Plan
            </button>
          </div>
        </div>

        {/* Right Sticky Live Brutalist Ticket Preview Card */}
        <aside className="lg:sticky lg:top-24 lg:col-span-5">
          <div className="overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[6px_6px_0px_#111111]">
            <div className="border-b-2 border-[#111111] bg-[#FFE58F] px-5 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#111111]">
              LIVE TICKET &amp; SUMMARY PREVIEW
            </div>

            <div className="aspect-[16/10] border-b-2 border-[#111111] bg-[#FAF7EE]">
              <img
                src={sanitizeHttpUrl(coverImageUrl) ?? COVER_IMAGE_PRESETS[0].url}
                alt="Plan cover preview"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-[4px] border border-[#111111] bg-[#111111] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#FAF7EE]">
                    {category}
                  </span>
                  {ageLabel && (
                    <span className="rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2 py-0.5 font-mono text-[10px] font-bold text-[#111111]">
                      {ageLabel}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#153E35]">
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.25} />
                  {effectiveApproval ? 'Host approval' : 'Instant booking'}
                </span>
              </div>

              <h3 className="mt-3 text-2xl font-extrabold leading-tight tracking-[-0.025em] text-[#111111]">
                {title.trim() || 'Your plan title appears here'}
              </h3>

              <div className="mt-3 rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1.5 font-mono text-[11px] font-bold text-[#111111]">
                Posted Today (
                {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}) ·
                Event on{' '}
                {date
                  ? new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })
                  : 'TBD'}
              </div>

              <div className="mt-4 space-y-2 text-xs font-semibold text-[#3F3B37]">
                <p className="flex items-center gap-2 font-mono font-bold text-[#111111]">
                  <Calendar className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                  {date || 'Date'} · {startTime || '--:--'}
                  {endTime ? ` – ${endTime}` : ''}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
                  <span>
                    {locationName.trim() || 'Venue name'} · {area.trim() || 'Area'},{' '}
                    {city.trim() || 'City'}
                  </span>
                </p>
                <p className="flex items-center gap-2 font-mono font-bold text-[#111111]">
                  <Users className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
                  00 / {String(capacity).padStart(2, '0')} SPOTS
                </p>
              </div>

              <div className="mt-5 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4">
                {!isPaid ? (
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#3F3B37]">Participant Ticket</span>
                    <span className="rounded-[4px] border border-[#111111] bg-[#153E35] px-2.5 py-0.5 font-mono text-xs font-bold text-[#FAF7EE]">
                      FREE
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5 font-mono text-xs">
                    <div className="flex justify-between text-[#3F3B37]">
                      <span>Host ticket</span>
                      <span className="font-bold text-[#111111]">
                        ₹{basePriceInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#3F3B37]">
                      <span>Convenience Fee (incl. all taxes)</span>
                      <span className="font-bold text-[#111111]">
                        ₹{platformFeeInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between border-t-2 border-[#111111] pt-1.5 font-extrabold text-[#111111]">
                      <span>Total per seat</span>
                      <span>₹{totalPriceInr.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
