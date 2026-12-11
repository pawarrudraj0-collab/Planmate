import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Flag, Loader2, X } from 'lucide-react';
import { submitReport } from '../services/safetyService';

const REPORT_REASONS = [
  'Spam or misleading information',
  'Inappropriate or disrespectful behavior',
  'Safety or venue concern',
  'Pricing or fee discrepancy',
  'Other',
];

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  reporterId: string;
  targetUserId?: string | null;
  targetUserName?: string | null;
  targetPlanId?: string | null;
  targetPlanTitle?: string | null;
  onBlockedOrReported?: () => void;
}

export function ReportModal({
  isOpen,
  onClose,
  reporterId,
  targetUserId,
  targetUserName,
  targetPlanId,
  targetPlanTitle,
  onBlockedOrReported,
}: ReportModalProps) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await submitReport({
        reporterId,
        targetUserId,
        targetPlanId,
        targetUserName,
        targetPlanTitle,
        reason,
        details,
        alsoBlockUser: alsoBlock,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      setSubmitted(true);
      onBlockedOrReported?.();
      setTimeout(() => {
        setSubmitted(false);
        setDetails('');
        setAlsoBlock(false);
        onClose();
      }, 900);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[8px_8px_0px_#111111] sm:max-w-md sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
              <Flag className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
              Safety &amp; Moderation
            </span>
            <h2
              id="report-modal-title"
              className="mt-2 text-2xl font-extrabold tracking-tight text-[#111111]"
            >
              Report {targetPlanTitle ? 'Plan' : 'Member'}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">
              {targetPlanTitle || targetUserName || 'PlanMate Safety Queue'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-xs font-bold text-[#111111]">
              Reason
            </label>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5 w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-sm font-medium text-[#111111] focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:outline-none"
            >
              {REPORT_REASONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-details" className="block text-xs font-bold text-[#111111]">
              Details <span className="font-medium text-[#3F3B37]">(optional)</span>
            </label>
            <textarea
              id="report-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Provide context for our moderation team..."
              className="mt-1.5 w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          {targetUserId && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3 text-xs font-medium text-[#3F3B37]">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#D9452B]"
              />
              <span>
                Also block <strong className="text-[#111111]">{targetUserName || 'this user'}</strong>{' '}
                (hides their plans and messages from your view).
              </span>
            </label>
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

          {submitted && (
            <div className="flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-3 text-xs font-bold text-[#FAF7EE]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE58F]" strokeWidth={2.25} />
              <span>Report submitted to the PlanMate moderation queue.</span>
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
              disabled={submitting || submitted}
              className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#D9452B] px-5 py-2 text-xs font-bold text-[#FFFFFF] disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Submit Report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
