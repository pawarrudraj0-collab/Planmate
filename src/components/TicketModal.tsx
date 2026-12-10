import { QRCodeSVG } from 'qrcode.react';
import { Calendar, CheckCircle2, MapPin, Printer, Ticket, X } from 'lucide-react';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import type { PlanWithMeta } from '../services/plansService';

interface TicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: PlanWithMeta;
  attendeeName: string;
  attendeeUsername?: string | null;
  ticketCode: string;
}

export function TicketModal({
  isOpen,
  onClose,
  plan,
  attendeeName,
  attendeeUsername,
  ticketCode,
}: TicketModalProps) {
  if (!isOpen) return null;

  const formattedDate = new Date(plan.starts_at).toLocaleDateString('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = new Date(plan.starts_at).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });

  const totalPrice = plan.base_price_inr + plan.platform_fee_inr;
  const coverUrl =
    sanitizeHttpUrl(plan.cover_image_url) ??
    'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=900&q=80';

  const qrPayload = JSON.stringify({
    app: 'PlanMate',
    ticket_code: ticketCode,
    plan_id: plan.id,
    attendee: attendeeUsername ? `@${attendeeUsername}` : attendeeName,
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px] print:static print:bg-white print:p-0"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-xl print:max-w-full print:shadow-none">
        {/* Top Cover Strip */}
        <div className="relative h-32 w-full overflow-hidden bg-surface">
          <img src={coverUrl} alt={plan.title} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

          <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 font-mono text-[11px] font-semibold text-primary-ink">
            <CheckCircle2 className="h-3.5 w-3.5" />
            CONFIRMED
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket modal"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white hover:bg-black/65 print:hidden"
          >
            <X className="h-4 w-4" />
          </button>

          <p className="absolute bottom-3 left-4 right-4 truncate font-mono text-[11px] uppercase tracking-wider text-white/90">
            PlanMate Boarding Pass · {plan.category}
          </p>
        </div>

        {/* Main Ticket Body */}
        <div className="p-6">
          <h2 id="ticket-modal-title" className="font-serif text-3xl leading-tight text-ink">
            {plan.title}
          </h2>

          <div className="mt-4 space-y-2 text-xs text-ink-muted">
            <p className="flex items-center gap-2 font-mono">
              <Calendar className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              {formattedDate} · {formattedTime}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.75} />
              <span>
                {plan.location_name}
                {plan.area ? ` · ${plan.area}` : ''}, {plan.city}
              </span>
            </p>
          </div>

          {/* Perforated Tear Line */}
          <div className="relative my-6 flex items-center">
            <span className="-ml-9 h-6 w-6 rounded-full border border-border bg-canvas" />
            <div className="mx-2 flex-1 border-t-2 border-dashed border-border" />
            <span className="-mr-9 h-6 w-6 rounded-full border border-border bg-canvas" />
          </div>

          {/* Attendee + QR Pass */}
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  Attendee
                </p>
                <p className="truncate text-sm font-semibold text-ink">{attendeeName}</p>
                {attendeeUsername && (
                  <p className="font-mono text-xs text-ink-muted">@{attendeeUsername}</p>
                )}
              </div>

              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  Ticket Code
                </p>
                <p className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-primary">
                  <Ticket className="h-3.5 w-3.5 text-accent" />
                  {ticketCode}
                </p>
              </div>
            </div>

            <div className="shrink-0 rounded-2xl border border-border bg-white p-2.5">
              <QRCodeSVG value={qrPayload} size={104} level="M" bgColor="#FFFFFF" fgColor="#153E35" />
            </div>
          </div>

          {/* Itemized Price Strip */}
          <div className="mt-5 rounded-xl border border-border bg-surface/65 p-3.5 font-mono text-xs">
            {!plan.is_paid ? (
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Pass Type</span>
                <span className="font-semibold text-primary">FREE ENTRY</span>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex justify-between text-ink-muted">
                  <span>Ticket</span>
                  <span>₹{plan.base_price_inr.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Convenience Fee (incl. all taxes)</span>
                  <span>₹{plan.platform_fee_inr.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-1.5 font-semibold text-ink">
                  <span>Total Paid</span>
                  <span>₹{totalPrice.toLocaleString('en-IN')}</span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 print:hidden">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF Ticket
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-border bg-canvas px-4 py-2.5 text-xs font-semibold text-ink hover:bg-surface"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
