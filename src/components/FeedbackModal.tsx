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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[8px_8px_0px_#111111] sm:max-w-lg sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
              <Award className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
              Post-Activity Feedback
            </span>
            <h2
              id="feedback-modal-title"
              className="mt-2 text-2xl font-extrabold tracking-tight text-[#111111]"
            >
              Recognize your group
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">{planTitle}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        {eligibleRecipients.length === 0 ? (
          <p className="py-6 text-sm font-medium text-[#3F3B37]">
            No other confirmed attendees were found for this plan.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <label htmlFor="fb-recipient" className="block text-xs font-bold text-[#111111]">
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
                className="mt-1.5 w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-sm font-medium text-[#111111] focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:outline-none"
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
              <span className="block text-xs font-bold text-[#111111]">Recognition tags</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {RECOGNITION_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      aria-pressed={active}
                      className={`rounded-[5px] border-2 border-[#111111] px-3.5 py-1.5 text-xs font-bold transition-all ${
                        active
                          ? 'bg-[#153E35] text-[#FAF7EE] shadow-[2px_2px_0px_#111111]'
                          : 'bg-[#FAF7EE] text-[#111111] hover:bg-[#FFE58F]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="fb-note" className="block text-xs font-bold text-[#111111]">
                Short note <span className="font-medium text-[#3F3B37]">(optional)</span>
              </label>
              <textarea
                id="fb-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share a brief appreciation note..."
                className="mt-1.5 w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3 text-xs font-bold text-[#111111]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-3 text-xs font-bold text-[#FAF7EE]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE58F]" strokeWidth={2.25} />
                <span>{success}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 border-t-2 border-[#111111] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="brutal-btn rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting || alreadyReviewedIds.includes(selectedUserId)}
                className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#153E35] px-5 py-2 text-xs font-bold text-[#FAF7EE] disabled:opacity-50"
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
