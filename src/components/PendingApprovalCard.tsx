import { Check, Clock, Loader2, MailCheck, Ticket } from 'lucide-react';

interface PendingApprovalCardProps {
  onCancel?: () => void;
  cancelling?: boolean;
}

export function PendingApprovalCard({ onCancel, cancelling = false }: PendingApprovalCardProps) {
  return (
    <div className="mt-4 space-y-4 rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] p-5 shadow-[5px_5px_0px_#111111]">
      {/* Header with Animated Radar/Pulse Beacon */}
      <div className="flex items-start gap-3.5">
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[2px_2px_0px_#111111]">
          <span
            aria-hidden="true"
            className="brutal-pulse-ring pointer-events-none absolute inset-0 rounded-[6px] border-2 border-[#D9452B]"
          />
          <Clock className="relative z-10 h-5 w-5 text-[#D9452B]" strokeWidth={2.5} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[4px] border border-[#111111] bg-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FAF7EE]">
              PENDING HOST APPROVAL
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#153E35]">
              <MailCheck className="h-3.5 w-3.5" strokeWidth={2.25} />
              Email + In-App Alerts On
            </span>
          </div>

          <h3 className="mt-1.5 text-base font-extrabold text-[#111111]">
            Waiting for host confirmation
            <span aria-hidden="true" className="ml-1 inline-flex items-center gap-0.5">
              <span className="brutal-wait-dot brutal-wait-dot-1 inline-block h-1.5 w-1.5 rounded-full bg-[#D9452B]" />
              <span className="brutal-wait-dot brutal-wait-dot-2 inline-block h-1.5 w-1.5 rounded-full bg-[#D9452B]" />
              <span className="brutal-wait-dot brutal-wait-dot-3 inline-block h-1.5 w-1.5 rounded-full bg-[#D9452B]" />
            </span>
          </h3>
        </div>
      </div>

      {/* 3-Step Animated Waiting Track */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="flex items-center gap-2 rounded-[6px] border-2 border-[#111111] bg-[#153E35] px-3 py-2 text-xs font-bold text-[#FAF7EE]">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border border-[#FAF7EE] bg-[#FAF7EE] text-[#153E35]">
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
          </span>
          <span>Request Sent</span>
        </div>

        <div className="flex items-center gap-2 rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] px-3 py-2 text-xs font-extrabold text-[#111111] shadow-[2px_2px_0px_#111111]">
          <span className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border border-[#111111] bg-[#D9452B] text-[#FFFFFF]">
            <span className="brutal-pulse-ring pointer-events-none absolute inset-0 rounded-[3px] border border-[#D9452B]" />
            <Clock className="h-3 w-3" strokeWidth={2.5} />
          </span>
          <span>Host Reviewing</span>
        </div>

        <div className="flex items-center gap-2 rounded-[6px] border-2 border-dashed border-[#111111] bg-[#FAF7EE] px-3 py-2 text-xs font-bold text-[#3F3B37]">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border border-[#111111] bg-[#FFFFFF] text-[#3F3B37]">
            <Ticket className="h-3 w-3" strokeWidth={2.25} />
          </span>
          <span>QR Pass Unlocked</span>
        </div>
      </div>

      <p className="text-xs font-semibold leading-relaxed text-[#111111]">
        Your request has been sent to the host and is currently pending approval. You&apos;ll be
        notified by email and right here the moment you&apos;re approved.
      </p>

      {onCancel && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={cancelling}
            onClick={onCancel}
            className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-1.5 text-xs font-bold text-[#111111] disabled:opacity-60"
          >
            {cancelling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {cancelling ? 'Cancelling…' : 'Cancel Request'}
          </button>
        </div>
      )}
    </div>
  );
}
