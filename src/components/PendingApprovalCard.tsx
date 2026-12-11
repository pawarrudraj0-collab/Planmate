import { Check, Hourglass, Loader2 } from 'lucide-react';

interface PendingApprovalCardProps {
  onCancel?: () => void;
  cancelling?: boolean;
}

export function PendingApprovalCard({ onCancel, cancelling = false }: PendingApprovalCardProps) {
  return (
    <div className="mt-4 overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[5px_5px_0px_#111111]">
      {/* Calm Split Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#111111] bg-[#FFE58F] px-5 py-4">
        <div className="flex items-center gap-3.5">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#111111] bg-[#FFE58F] shadow-[2px_2px_0px_#111111]">
            <span
              aria-hidden="true"
              className="brutal-pulse-ring pointer-events-none absolute inset-0 rounded-full border-2 border-[#111111]"
            />
            <Hourglass
              className="brutal-hourglass-breathe relative z-10 h-5 w-5 text-[#111111]"
              strokeWidth={2.25}
            />
          </div>

          <div>
            <h3 className="text-lg font-extrabold leading-tight text-[#111111]">
              Registration Pending
            </h3>
            <p className="mt-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
              Awaiting Host Confirmation
            </p>
          </div>
        </div>

        {/* Compact 3-Dot Status Pill */}
        <div className="inline-flex items-center gap-2 rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] px-3 py-1.5 font-mono text-[11px] font-bold text-[#111111]">
          <span className="inline-flex items-center gap-1 text-[#153E35]">
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
            Request Sent
          </span>
          <span aria-hidden="true">·</span>
          <span>Waiting on Host</span>
          <span aria-hidden="true" className="inline-flex items-center gap-0.5">
            <span className="brutal-wait-dot brutal-wait-dot-1 inline-block h-1.5 w-1.5 rounded-full bg-[#D9452B]" />
            <span className="brutal-wait-dot brutal-wait-dot-2 inline-block h-1.5 w-1.5 rounded-full bg-[#D9452B]" />
            <span className="brutal-wait-dot brutal-wait-dot-3 inline-block h-1.5 w-1.5 rounded-full bg-[#D9452B]" />
          </span>
        </div>
      </div>

      {/* Calm Body & Cancel Request */}
      <div className="flex flex-col justify-between gap-4 bg-[#FFFFFF] px-5 py-4 sm:flex-row sm:items-center">
        <p className="text-xs font-semibold leading-relaxed text-[#3F3B37]">
          Your request has been submitted. We&apos;ll notify you by email and in-app as soon as
          the host approves.
        </p>

        {onCancel && (
          <button
            type="button"
            disabled={cancelling}
            onClick={onCancel}
            className="brutal-btn inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#FAF7EE] px-4 py-2 text-xs font-bold text-[#111111] disabled:opacity-60"
          >
            {cancelling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {cancelling ? 'Cancelling…' : 'Cancel Request'}
          </button>
        )}
      </div>
    </div>
  );
}
