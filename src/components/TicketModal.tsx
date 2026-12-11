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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-4 print:static print:bg-white print:p-0"
    >
      <div className="max-h-[90dvh] w-full max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[8px_8px_0px_#111111] sm:max-w-md print:max-h-none print:max-w-full print:shadow-none">
        {/* Top Cover Strip */}
        <div className="relative h-32 w-full overflow-hidden border-b-2 border-[#111111] bg-[#FFE58F]">
          <img src={coverUrl} alt={plan.title} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111111]/80 via-[#111111]/25 to-transparent" />

          <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-[4px] border-2 border-[#111111] bg-[#153E35] px-2.5 py-1 font-mono text-[11px] font-bold text-[#FAF7EE] shadow-[2px_2px_0px_#111111]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#FFE58F]" strokeWidth={2.5} />
            CONFIRMED
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket modal"
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:right-4 sm:top-4 sm:h-9 sm:w-9 print:hidden"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>

          <p className="absolute bottom-3 left-4 right-4 truncate font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#FAF7EE]">
            PlanMate Boarding Pass · {plan.category}
          </p>
        </div>

        {/* Main Ticket Body */}
        <div className="p-6">
          <h2
            id="ticket-modal-title"
            className="text-2xl font-extrabold leading-tight tracking-[-0.025em] text-[#111111]"
          >
            {plan.title}
          </h2>

          <div className="mt-4 space-y-2 text-xs font-semibold text-[#3F3B37]">
            <p className="flex items-center gap-2 font-mono font-bold text-[#111111]">
              <Calendar className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
              {formattedDate} · {formattedTime}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#153E35]" strokeWidth={2.25} />
              <span>
                {plan.location_name}
                {plan.area ? ` · ${plan.area}` : ''}, {plan.city}
              </span>
            </p>
          </div>

          {/* Perforated Tear Line with Crisp 2px Ink Notch Cutouts */}
          <div className="relative my-6 flex items-center">
            <span className="-ml-9 h-6 w-6 rounded-full border-2 border-[#111111] bg-[#FAF7EE]" />
            <div className="mx-2 flex-1 border-t-2 border-dashed border-[#111111]" />
            <span className="-mr-9 h-6 w-6 rounded-full border-2 border-[#111111] bg-[#FAF7EE]" />
          </div>

          {/* Attendee + High-Contrast QR Pass */}
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-2.5">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#3F3B37]">
                  Attendee
                </p>
                <p className="truncate text-sm font-extrabold text-[#111111]">{attendeeName}</p>
                {attendeeUsername && (
                  <p className="font-mono text-xs font-semibold text-[#3F3B37]">
                    @{attendeeUsername}
                  </p>
                )}
              </div>

              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#3F3B37]">
                  Ticket Code
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2.5 py-1 font-mono text-sm font-extrabold text-[#111111] shadow-[2px_2px_0px_#111111]">
                  <Ticket className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                  {ticketCode}
                </p>
              </div>
            </div>

            <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] p-2 shadow-[4px_4px_0px_#111111] sm:h-32 sm:w-32 sm:p-2.5">
              <QRCodeSVG
                value={qrPayload}
                size={112}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#111111"
                className="h-full w-full"
              />
            </div>
          </div>

          {/* Itemized Price Strip */}
          <div className="mt-5 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3.5 font-mono text-xs">
            {!plan.is_paid ? (
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#3F3B37]">Pass Type</span>
                <span className="rounded-[3px] border border-[#111111] bg-[#153E35] px-2 py-0.5 font-bold text-[#FAF7EE]">
                  FREE ENTRY
                </span>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[#3F3B37]">
                  <span>Ticket</span>
                  <span className="font-bold text-[#111111]">
                    ₹{plan.base_price_inr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-[#3F3B37]">
                  <span>Convenience Fee (incl. all taxes)</span>
                  <span className="font-bold text-[#111111]">
                    ₹{plan.platform_fee_inr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between border-t-2 border-[#111111] pt-1.5 font-extrabold text-[#111111]">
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
              className="brutal-btn inline-flex flex-1 items-center justify-center gap-2 rounded-[6px] bg-[#153E35] px-4 py-2.5 text-xs font-bold text-[#FAF7EE]"
            >
              <Printer className="h-3.5 w-3.5" strokeWidth={2.25} />
              Print / Save PDF Ticket
            </button>
            <button
              type="button"
              onClick={onClose}
              className="brutal-btn rounded-[6px] bg-[#FFFFFF] px-4 py-2.5 text-xs font-bold text-[#111111]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
