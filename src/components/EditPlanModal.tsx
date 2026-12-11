import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import { updatePlanDetails, type PlanWithMeta } from '../services/plansService';
import { APPROVED_CATEGORY_LIST, type ApprovedCategory } from '../types/planmate';

interface EditPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: PlanWithMeta;
  confirmedCount: number;
  onUpdated: (message: string) => Promise<void> | void;
}

function toLocalDateInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toLocalTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function EditPlanModal({
  isOpen,
  onClose,
  plan,
  confirmedCount,
  onUpdated,
}: EditPlanModalProps) {
  const [title, setTitle] = useState(plan.title);
  const [description, setDescription] = useState(plan.description ?? '');
  const [category, setCategory] = useState<ApprovedCategory>(plan.category);
  const [coverImageUrl, setCoverImageUrl] = useState(plan.cover_image_url ?? '');
  const [date, setDate] = useState(() => toLocalDateInput(plan.starts_at));
  const [startTime, setStartTime] = useState(() => toLocalTimeInput(plan.starts_at));
  const [endTime, setEndTime] = useState(() => toLocalTimeInput(plan.ends_at));
  const [registrationDeadline, setRegistrationDeadline] = useState(() =>
    toLocalDateTimeInput(plan.registration_deadline)
  );
  const [locationName, setLocationName] = useState(plan.location_name);
  const [area, setArea] = useState(plan.area ?? '');
  const [city, setCity] = useState(plan.city);
  const [mapUrl, setMapUrl] = useState(plan.map_url ?? '');
  const [capacity, setCapacity] = useState(plan.capacity);
  const [minAge, setMinAge] = useState<string>(plan.min_age != null ? String(plan.min_age) : '');
  const [maxAge, setMaxAge] = useState<string>(plan.max_age != null ? String(plan.max_age) : '');
  const [requiresApproval, setRequiresApproval] = useState(plan.requires_approval);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(plan.title);
    setDescription(plan.description ?? '');
    setCategory(plan.category);
    setCoverImageUrl(plan.cover_image_url ?? '');
    setDate(toLocalDateInput(plan.starts_at));
    setStartTime(toLocalTimeInput(plan.starts_at));
    setEndTime(toLocalTimeInput(plan.ends_at));
    setRegistrationDeadline(toLocalDateTimeInput(plan.registration_deadline));
    setLocationName(plan.location_name);
    setArea(plan.area ?? '');
    setCity(plan.city);
    setMapUrl(plan.map_url ?? '');
    setCapacity(plan.capacity);
    setMinAge(plan.min_age != null ? String(plan.min_age) : '');
    setMaxAge(plan.max_age != null ? String(plan.max_age) : '');
    setRequiresApproval(plan.requires_approval);
    setError(null);
    setSavedMsg(null);
  }, [isOpen, plan]);

  if (!isOpen || typeof document === 'undefined') return null;

  const minAllowedCapacity = Math.max(2, confirmedCount);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);

    if (!title.trim()) {
      setError('Plan title is required.');
      return;
    }
    if (!locationName.trim() || !city.trim()) {
      setError('Venue name and city are required.');
      return;
    }
    if (!date || !startTime) {
      setError('Event date and start time are required.');
      return;
    }
    if (capacity < minAllowedCapacity) {
      setError(
        `Capacity cannot be reduced below current confirmed participants (${confirmedCount}).`
      );
      return;
    }
    if (capacity > 100) {
      setError('Capacity cannot exceed 100 participants.');
      return;
    }

    const safeMapUrl = mapUrl.trim() ? sanitizeHttpUrl(mapUrl) : null;
    if (mapUrl.trim() && !safeMapUrl) {
      setError('Google Maps URL must start with http:// or https://.');
      return;
    }

    const safeCoverUrl = coverImageUrl.trim() ? sanitizeHttpUrl(coverImageUrl) : null;
    if (coverImageUrl.trim() && !safeCoverUrl) {
      setError('Cover image URL must start with http:// or https://.');
      return;
    }

    const startsAtDate = new Date(`${date}T${startTime}`);
    if (Number.isNaN(startsAtDate.getTime())) {
      setError('Invalid event start date/time.');
      return;
    }

    const endsAtDate = endTime ? new Date(`${date}T${endTime}`) : null;
    if (endsAtDate && endsAtDate.getTime() <= startsAtDate.getTime()) {
      setError('End time must be after start time.');
      return;
    }

    const regDeadlineDate = registrationDeadline ? new Date(registrationDeadline) : null;
    if (regDeadlineDate) {
      if (Number.isNaN(regDeadlineDate.getTime())) {
        setError('Invalid registration deadline.');
        return;
      }
      if (regDeadlineDate.getTime() > startsAtDate.getTime()) {
        setError('Registration deadline must be on or before event start time.');
        return;
      }
    }

    const parsedMinAge = minAge.trim() ? Number(minAge) : null;
    const parsedMaxAge = maxAge.trim() ? Number(maxAge) : null;
    if (parsedMinAge != null && (parsedMinAge < 13 || parsedMinAge > 99)) {
      setError('Minimum age must be between 13 and 99.');
      return;
    }
    if (parsedMaxAge != null && parsedMinAge != null && parsedMaxAge < parsedMinAge) {
      setError('Maximum age must be greater than or equal to minimum age.');
      return;
    }

    setSaving(true);
    try {
      const res = await updatePlanDetails({
        existingPlan: plan,
        confirmedCount,
        title: title.trim(),
        description: description.trim(),
        category,
        coverImageUrl: safeCoverUrl,
        startsAt: startsAtDate.toISOString(),
        endsAt: endsAtDate ? endsAtDate.toISOString() : null,
        registrationDeadline: regDeadlineDate ? regDeadlineDate.toISOString() : null,
        locationName: locationName.trim(),
        area: area.trim() || null,
        city: city.trim(),
        mapUrl: safeMapUrl,
        capacity,
        minAge: parsedMinAge,
        maxAge: parsedMaxAge,
        requiresApproval: plan.is_paid ? false : requiresApproval,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      const notice =
        res.changes.length > 0
          ? 'Plan updated & attendees notified'
          : 'Plan details saved';
      setSavedMsg(notice);
      await onUpdated(notice);
      setTimeout(() => {
        onClose();
      }, 500);
    } finally {
      setSaving(false);
    }
  };

  const inputClassName =
    'w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:outline-none';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-plan-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[9990] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-[12px] border-2 border-[#111111] bg-[#FFFFFF] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[8px_8px_0px_#111111] sm:rounded-[8px] sm:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-4">
          <div>
            <span className="inline-block rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
              Host Event Editor
            </span>
            <h2
              id="edit-plan-modal-title"
              className="mt-2 text-2xl font-extrabold tracking-tight text-[#111111]"
            >
              Edit plan details
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">
              Changes automatically notify active attendees via bell &amp; email.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit plan modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="epl-title" className="block text-xs font-bold text-[#111111]">
              Plan title
            </label>
            <input
              id="epl-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={`${inputClassName} mt-1.5`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="epl-category" className="block text-xs font-bold text-[#111111]">
                Category
              </label>
              <select
                id="epl-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ApprovedCategory)}
                className={`${inputClassName} mt-1.5`}
              >
                {APPROVED_CATEGORY_LIST.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="epl-cover" className="block text-xs font-bold text-[#111111]">
                Cover image URL
              </label>
              <input
                id="epl-cover"
                type="url"
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
                placeholder="https://..."
                className={`${inputClassName} mt-1.5 font-mono text-xs`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="epl-desc" className="block text-xs font-bold text-[#111111]">
              Description
            </label>
            <textarea
              id="epl-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`${inputClassName} mt-1.5`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="epl-date" className="flex items-center gap-1 text-xs font-bold text-[#111111]">
                <Calendar className="h-3.5 w-3.5 text-[#D9452B]" />
                Event date
              </label>
              <input
                id="epl-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputClassName} mt-1.5 font-mono`}
              />
            </div>
            <div>
              <label htmlFor="epl-start" className="block text-xs font-bold text-[#111111]">
                Start time
              </label>
              <input
                id="epl-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={`${inputClassName} mt-1.5 font-mono`}
              />
            </div>
            <div>
              <label htmlFor="epl-end" className="block text-xs font-bold text-[#111111]">
                End time
              </label>
              <input
                id="epl-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={`${inputClassName} mt-1.5 font-mono`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="epl-deadline" className="block text-xs font-bold text-[#111111]">
              Registration deadline (optional)
            </label>
            <input
              id="epl-deadline"
              type="datetime-local"
              value={registrationDeadline}
              max={date && startTime ? `${date}T${startTime}` : undefined}
              onChange={(e) => setRegistrationDeadline(e.target.value)}
              className={`${inputClassName} mt-1.5 font-mono`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label htmlFor="epl-venue" className="flex items-center gap-1 text-xs font-bold text-[#111111]">
                <MapPin className="h-3.5 w-3.5 text-[#D9452B]" />
                Venue
              </label>
              <input
                id="epl-venue"
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                className={`${inputClassName} mt-1.5`}
              />
            </div>
            <div>
              <label htmlFor="epl-area" className="block text-xs font-bold text-[#111111]">
                Area / Locality
              </label>
              <input
                id="epl-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className={`${inputClassName} mt-1.5`}
              />
            </div>
            <div>
              <label htmlFor="epl-city" className="block text-xs font-bold text-[#111111]">
                City
              </label>
              <input
                id="epl-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={`${inputClassName} mt-1.5`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="epl-map" className="block text-xs font-bold text-[#111111]">
              Google Maps URL (optional)
            </label>
            <input
              id="epl-map"
              type="url"
              value={mapUrl}
              onChange={(e) => setMapUrl(e.target.value)}
              placeholder="https://www.google.com/maps/..."
              className={`${inputClassName} mt-1.5 font-mono text-xs`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="epl-capacity" className="flex items-center gap-1 text-xs font-bold text-[#111111]">
                <Users className="h-3.5 w-3.5 text-[#153E35]" />
                Max participants
              </label>
              <input
                id="epl-capacity"
                type="number"
                min={minAllowedCapacity}
                max={100}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className={`${inputClassName} mt-1.5 font-mono`}
              />
              <p className="mt-1 font-mono text-[10px] font-semibold text-[#3F3B37]">
                Min {minAllowedCapacity} ({confirmedCount} confirmed)
              </p>
            </div>

            <div>
              <label htmlFor="epl-min-age" className="block text-xs font-bold text-[#111111]">
                Min age (optional)
              </label>
              <input
                id="epl-min-age"
                type="number"
                min={13}
                max={99}
                value={minAge}
                onChange={(e) => setMinAge(e.target.value)}
                placeholder="Any"
                className={`${inputClassName} mt-1.5 font-mono`}
              />
            </div>

            <div>
              <label htmlFor="epl-max-age" className="block text-xs font-bold text-[#111111]">
                Max age (optional)
              </label>
              <input
                id="epl-max-age"
                type="number"
                min={13}
                max={99}
                value={maxAge}
                onChange={(e) => setMaxAge(e.target.value)}
                placeholder="Any"
                className={`${inputClassName} mt-1.5 font-mono`}
              />
            </div>
          </div>

          {!plan.is_paid ? (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3.5 text-xs font-bold text-[#111111]">
              <span>Require host approval for free requests</span>
              <input
                type="checkbox"
                checked={requiresApproval}
                onChange={(e) => setRequiresApproval(e.target.checked)}
                className="h-4 w-4 accent-[#153E35]"
              />
            </label>
          ) : (
            <div className="rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3.5 text-xs font-bold text-[#111111]">
              Ticket price (₹{plan.base_price_inr.toLocaleString('en-IN')}) is locked on paid plans
              to protect existing bookings and split-payout ledger records.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3 text-xs font-bold text-[#111111]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
              <span>{error}</span>
            </div>
          )}

          {savedMsg && (
            <div className="flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-3 text-xs font-bold text-[#FAF7EE]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE58F]" strokeWidth={2.25} />
              <span>{savedMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t-2 border-[#111111] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="brutal-btn min-h-[44px] rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111] sm:min-h-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="brutal-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#153E35] px-5 py-2 text-xs font-bold text-[#FAF7EE] disabled:opacity-60 sm:min-h-0"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save &amp; Notify Attendees
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
