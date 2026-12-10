import { ShieldCheck, X } from 'lucide-react';

interface TermsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'terms' | 'privacy';
}

export function TermsModal({
  isOpen,
  onClose,
  initialTab = 'terms',
}: TermsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
              <ShieldCheck className="h-3.5 w-3.5" />
              {initialTab === 'privacy' ? 'Privacy & Data Policy' : 'Terms & Community Guidelines'}
            </span>
            <h2 id="terms-modal-title" className="mt-1 font-serif text-3xl text-ink">
              PlanMate Terms &amp; Privacy Policy
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close terms modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm leading-relaxed text-ink-muted">
          <section>
            <h3 className="font-serif text-xl text-ink">1. Structured Real-World Plans</h3>
            <p className="mt-1.5">
              PlanMate facilitates structured real-world group activities across five approved
              categories. Hosts must describe logistics, venue details, and age criteria accurately.
              A join request does not guarantee admission until approved (for approval-gated free
              plans) or until checkout completes (for paid plans).
            </p>
          </section>

          <section>
            <h3 className="font-serif text-xl text-ink">2. Pricing, Convenience Fee &amp; Seat Holds</h3>
            <p className="mt-1.5">
              Paid activities display the itemized Host Ticket Price and Convenience Fee (incl. all
              taxes) in Indian Rupees (₹). Once approved or initiated for a paid plan, your seat is
              held for 15 minutes; unpaid holds expire automatically and return the seat to open
              capacity.
            </p>
          </section>

          <section>
            <h3 className="font-serif text-xl text-ink">3. Safety, Risk Waivers &amp; Conduct</h3>
            <p className="mt-1.5">
              Outdoor and fitness activities carry inherent physical risks. Attendees are responsible
              for assessing their own fitness and honoring host safety rules. Harassment, spam, or
              impersonation may result in account suspension via our moderation queue.
            </p>
          </section>

          <section>
            <h3 className="font-serif text-xl text-ink">4. Privacy &amp; Cookies</h3>
            <p className="mt-1.5">
              PlanMate stores essential authentication tokens, your selected visual theme, and cookie
              preferences locally. Location coordinates (when you explicitly tap Detect My Location
              or pin a venue) are used solely to populate your city/locality and map links. We do
              not sell personal data or display third-party ad trackers.
            </p>
          </section>
        </div>

        <div className="mt-6 flex justify-end border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-primary px-6 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90"
          >
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
}
