import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Award, CheckCircle2, Loader2, X } from 'lucide-react';
import {
  RECOGNITION_TAGS,
  fetchFeedbackGivenForPlan,
  submitPlanFeedback,
  type RecognitionTag,
} from '../services/feedbackService';
import type { ParticipantWithProfile } from '../services/plansService';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  planId: string;
  planTitle: string;
  currentUserId: string;
  participants: ParticipantWithProfile[];
  onSubmitted?: () => void;
}

export function FeedbackModal({
  isOpen,
  onClose,
  planId,
  planTitle,
  currentUserId,
  participants,
  onSubmitted,
}: FeedbackModalProps) {
  const eligibleRecipients = participants.filter(
    (p) => p.status === 'confirmed' && p.user_id !== currentUserId
  );

  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [alreadyReviewedIds, setAlreadyReviewedIds] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<RecognitionTag[]>([]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccess(null);
    fetchFeedbackGivenForPlan(planId, currentUserId).then((ids) => {
      setAlreadyReviewedIds(ids);
      const firstRemaining = eligibleRecipients.find((p) => !ids.includes(p.user_id));
      setSelectedUserId(firstRemaining?.user_id ?? eligibleRecipients[0]?.user_id ?? '');
    });
  }, [isOpen, planId, currentUserId]);

  if (!isOpen) return null;

  const toggleTag = (tag: RecognitionTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!selectedUserId) {
      setError('Select an attendee or host to recognize.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPlanFeedback({
        planId,
        fromUserId: currentUserId,
        toUserId: selectedUserId,
        tags: selectedTags,
        note,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      setAlreadyReviewedIds((prev) => [...prev, selectedUserId]);
      setSelectedTags([]);
      setNote('');
      setSuccess('Peer recognition submitted!');
      onSubmitted?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
              <Award className="h-3.5 w-3.5" strokeWidth={1.75} />
              Post-Activity Feedback
            </span>
            <h2 id="feedback-modal-title" className="mt-1 font-serif text-2xl text-ink">
              Recognize your group
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">{planTitle}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {eligibleRecipients.length === 0 ? (
          <p className="py-6 text-sm text-ink-muted">
            No other confirmed attendees were found for this plan.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <label htmlFor="fb-recipient" className="block text-xs font-semibold text-ink">
                Who would you like to recognize?
              </label>
              <select
                id="fb-recipient"
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value);
                  setError(null);
                  setSuccess(null);
                }}
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
              >
                {eligibleRecipients.map((p) => {
                  const reviewed = alreadyReviewedIds.includes(p.user_id);
                  return (
                    <option key={p.user_id} value={p.user_id}>
                      {p.profile.full_name || 'Member'} ({p.role})
                      {reviewed ? ' — Reviewed' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-ink">Recognition tags</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {RECOGNITION_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      aria-pressed={active}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-primary bg-primary text-primary-ink'
                          : 'border-border bg-canvas text-ink hover:bg-surface'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="fb-note" className="block text-xs font-semibold text-ink">
                Short note <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <textarea
                id="fb-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share a brief appreciation note..."
                className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-accent/40 bg-accent/10 p-3 text-xs text-ink"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-start gap-2 rounded-xl border border-primary/40 bg-primary/10 p-3 text-xs text-ink">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{success}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting || alreadyReviewedIds.includes(selectedUserId)}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Submit Feedback
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
