import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Check,
  Image as ImageIcon,
  Loader2,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import {
  COVER_IMAGE_PRESETS,
  calculatePlatformFeeInr,
  createPlan,
} from '../services/plansService';
import { APPROVED_CATEGORY_LIST, type ApprovedCategory } from '../types/planmate';

const AREA_SUGGESTIONS = ['Vasai-Virar', 'Bandra', 'Powai', 'Andheri', 'Thane', 'Navi Mumbai'];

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
  const [locationName, setLocationName] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [area, setArea] = useState('Bandra');
  const [mapUrl, setMapUrl] = useState('');

  const [capacity, setCapacity] = useState(10);
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [requiresRiskWaiver, setRequiresRiskWaiver] = useState(false);

  const [isPaid, setIsPaid] = useState(false);
  const [basePriceInr, setBasePriceInr] = useState(400);

  const [submitting, setSubmitting] = useState<'draft' | 'open' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const platformFeeInr = calculatePlatformFeeInr(isPaid, basePriceInr);
  const totalPriceInr = isPaid ? basePriceInr + platformFeeInr : 0;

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

    const startsAt = new Date(`${date}T${startTime}`).toISOString();
    const endsAt = endTime ? new Date(`${date}T${endTime}`).toISOString() : undefined;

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
        locationName,
        city,
        area,
        mapUrl: safeMapUrl ?? undefined,
        capacity,
        requiresApproval,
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

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      <div className="border-b border-border pb-6">
        <p className="font-mono text-xs uppercase tracking-wider text-accent">
          Host a Plan · Structured Setup
        </p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight text-ink sm:text-5xl">
          Create a real-world plan
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
          Set clear expectations, exact capacity limits, and transparent pricing before anyone
          requests a seat.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-xl border border-accent/40 bg-accent/10 p-4 text-sm text-ink"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-12">
        {/* Left Form Sections */}
        <div className="space-y-6 lg:col-span-7">
          {/* Section 1: Core Details */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="font-serif text-2xl text-ink">1. Activity & Category</h2>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="plan-title" className="block text-xs font-semibold text-ink">
                  Plan title
                </label>
                <input
                  id="plan-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Carter Road Dawn 8K Pace Run & Filter Coffee"
                  className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-ink">Approved category</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {APPROVED_CATEGORY_LIST.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryChange(cat)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        category === cat
                          ? 'border-primary bg-primary text-primary-ink'
                          : 'border-border bg-canvas text-ink hover:bg-surface'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="plan-description" className="block text-xs font-semibold text-ink">
                  Description & what to bring
                </label>
                <textarea
                  id="plan-description"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share pace, skill level, meeting point cues, and anything participants should bring."
                  className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <ImageIcon className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
                  Cover artwork
                </span>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {COVER_IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCoverImageUrl(preset.url)}
                      title={preset.label}
                      className={`relative aspect-[4/3] overflow-hidden rounded-lg border transition-all ${
                        coverImageUrl === preset.url
                          ? 'border-primary ring-2 ring-primary/40'
                          : 'border-border opacity-80 hover:opacity-100'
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
                  className="mt-2.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2 font-mono text-xs text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Schedule & Location */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="font-serif text-2xl text-ink">2. Schedule & Location</h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="plan-date" className="block text-xs font-semibold text-ink">
                  Date
                </label>
                <input
                  id="plan-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="plan-start" className="block text-xs font-semibold text-ink">
                  Start time
                </label>
                <input
                  id="plan-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="plan-end" className="block text-xs font-semibold text-ink">
                  End time
                </label>
                <input
                  id="plan-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="plan-venue" className="block text-xs font-semibold text-ink">
                  Venue / Meeting point name
                </label>
                <input
                  id="plan-venue"
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="e.g. Blue Tokai Roasters, Hiranandani"
                  className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="plan-city" className="block text-xs font-semibold text-ink">
                  City
                </label>
                <input
                  id="plan-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Mumbai"
                  className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="plan-area" className="block text-xs font-semibold text-ink">
                  Area / Locality
                </label>
                <input
                  id="plan-area"
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Bandra, Powai, Vasai-Virar..."
                  className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {AREA_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setArea(item)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    area === item
                      ? 'border-accent bg-accent/15 text-ink'
                      : 'border-border bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <label htmlFor="plan-map" className="block text-xs font-semibold text-ink">
                Google Maps link <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="plan-map"
                type="url"
                value={mapUrl}
                onChange={(e) => setMapUrl(e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 font-mono text-xs text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {/* Section 3: Capacity & Rules */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="font-serif text-2xl text-ink">3. Capacity & Participant Rules</h2>

            <div className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="plan-capacity" className="text-xs font-semibold text-ink">
                    Max guest capacity (2–100)
                  </label>
                  <span className="font-mono text-sm font-semibold text-primary">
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
                  className="mt-2 w-full accent-[var(--pm-primary)]"
                />
              </div>

              <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-border bg-canvas p-4">
                <div>
                  <p className="text-sm font-semibold text-ink">Require host approval</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Recommended. Guests submit a join request before receiving a seat or payment
                    link.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--pm-primary)]"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-border bg-canvas p-4">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    <ShieldAlert className="h-4 w-4 text-accent" strokeWidth={1.75} />
                    Require outdoor / high-risk acknowledgement waiver
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {category === 'Outdoor Activities'
                      ? 'Auto-suggested for Outdoor Activities. Guests must acknowledge physical/terrain risks before joining.'
                      : 'Guests must accept a safety acknowledgement checkbox before requesting to join.'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={requiresRiskWaiver}
                  onChange={(e) => setRequiresRiskWaiver(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--pm-primary)]"
                />
              </label>
            </div>
          </div>

          {/* Section 4: Pricing */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="font-serif text-2xl text-ink">4. Pricing & Transparent Fees</h2>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsPaid(false)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  !isPaid
                    ? 'border-primary bg-primary/10 text-ink'
                    : 'border-border bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                <p className="text-sm font-semibold text-ink">Free Plan</p>
                <p className="mt-0.5 text-xs text-ink-muted">₹0 ticket, ₹0 platform fee</p>
              </button>

              <button
                type="button"
                onClick={() => setIsPaid(true)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  isPaid
                    ? 'border-primary bg-primary/10 text-ink'
                    : 'border-border bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                <p className="text-sm font-semibold text-ink">Paid Ticket (INR)</p>
                <p className="mt-0.5 text-xs text-ink-muted">10% platform fee (min ₹15)</p>
              </button>
            </div>

            {isPaid && (
              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor="plan-price" className="block text-xs font-semibold text-ink">
                    Host ticket price (INR)
                  </label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-ink-muted">
                      ₹
                    </span>
                    <input
                      id="plan-price"
                      type="number"
                      min={50}
                      step={10}
                      value={basePriceInr}
                      onChange={(e) => setBasePriceInr(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded-xl border border-border bg-canvas py-2.5 pl-8 pr-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-surface/65 p-4 font-mono text-xs">
                  <div className="flex justify-between text-ink-muted">
                    <span>Host Ticket Price</span>
                    <span>₹{basePriceInr.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="mt-1.5 flex justify-between text-ink-muted">
                    <span>PlanMate Platform Fee (10%, min ₹15)</span>
                    <span>₹{platformFeeInr.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="mt-2.5 flex justify-between border-t border-border pt-2.5 text-sm font-semibold text-ink">
                    <span>Total Participant Price</span>
                    <span>₹{totalPriceInr.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => handleSubmit('draft')}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface disabled:opacity-60"
            >
              {submitting === 'draft' && <Loader2 className="h-4 w-4 animate-spin" />}
              Save as Draft
            </button>

            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => handleSubmit('open')}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {submitting === 'open' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" strokeWidth={2} />
              )}
              Publish Plan
            </button>
          </div>
        </div>

        {/* Right Live Preview Card */}
        <aside className="lg:sticky lg:top-24 lg:col-span-5">
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border bg-surface/60 px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
              Live Ticket & Summary Preview
            </div>

            <div className="aspect-[16/10] bg-surface">
              <img
                src={sanitizeHttpUrl(coverImageUrl) ?? COVER_IMAGE_PRESETS[0].url}
                alt="Plan cover preview"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink">
                  {category}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {requiresApproval ? 'Host approval' : 'Open join'}
                </span>
              </div>

              <h3 className="mt-3 font-serif text-3xl leading-tight text-ink">
                {title.trim() || 'Your plan title appears here'}
              </h3>

              <div className="mt-4 space-y-2 text-xs text-ink-muted">
                <p className="flex items-center gap-2 font-mono">
                  <Calendar className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                  {date || 'Date'} · {startTime || '--:--'}
                  {endTime ? ` – ${endTime}` : ''}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>
                    {locationName.trim() || 'Venue name'} · {area.trim() || 'Area'},{' '}
                    {city.trim() || 'City'}
                  </span>
                </p>
                <p className="flex items-center gap-2 font-mono">
                  <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
                  00 / {String(capacity).padStart(2, '0')} SPOTS
                </p>
              </div>

              <div className="mt-5 rounded-xl border border-border bg-surface/65 p-4">
                {!isPaid ? (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-muted">Participant Ticket</span>
                    <span className="font-mono text-sm font-semibold text-primary">Free</span>
                  </div>
                ) : (
                  <div className="space-y-1.5 font-mono text-xs">
                    <div className="flex justify-between text-ink-muted">
                      <span>Host ticket</span>
                      <span>₹{basePriceInr.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-ink-muted">
                      <span>Platform fee</span>
                      <span>₹{platformFeeInr.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between border-t border-border pt-1.5 font-semibold text-ink">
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
