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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              <Flag className="h-3.5 w-3.5" strokeWidth={1.75} />
              Safety & Moderation
            </span>
            <h2 id="report-modal-title" className="mt-1 font-serif text-2xl text-ink">
              Report {targetPlanTitle ? 'Plan' : 'Member'}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {targetPlanTitle || targetUserName || 'PlanMate Safety Queue'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-xs font-semibold text-ink">
              Reason
            </label>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
            >
              {REPORT_REASONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-details" className="block text-xs font-semibold text-ink">
              Details <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <textarea
              id="report-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Provide context for our moderation team..."
              className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
            />
          </div>

          {targetUserId && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-canvas p-3 text-xs text-ink-muted">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--pm-accent)]"
              />
              <span>
                Also block <strong className="text-ink">{targetUserName || 'this user'}</strong>{' '}
                (hides their plans and messages from your view).
              </span>
            </label>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-accent/40 bg-accent/10 p-3 text-xs text-ink"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>{error}</span>
            </div>
          )}

          {submitted && (
            <div className="flex items-start gap-2 rounded-xl border border-primary/40 bg-primary/10 p-3 text-xs text-ink">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>Report submitted to the PlanMate moderation queue.</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || submitted}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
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
