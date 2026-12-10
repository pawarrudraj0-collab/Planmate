import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sendPlanStatusEmail } from '../services/emailService';
import {
  createRazorpayOrder,
  isHoldExpired,
  isRazorpayLiveConfigured,
  openRazorpayCheckout,
} from '../services/paymentsService';

interface PaymentCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  planId: string;
  planTitle: string;
  basePriceInr: number;
  platformFeeInr: number;
  holdExpiresAt?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  onPaymentConfirmed: () => Promise<void> | void;
  onHoldExpired?: () => Promise<void> | void;
  onSimulatePreviewPayment?: (outcome: 'success' | 'failure') => Promise<void> | void;
}

function formatHoldRemaining(holdExpiresAt?: string | null): string | null {
  if (!holdExpiresAt) return null;
  const diffMs = new Date(holdExpiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalSec = Math.floor(diffMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PaymentCheckoutModal({
  isOpen,
  onClose,
  planId,
  planTitle,
  basePriceInr,
  platformFeeInr,
  holdExpiresAt,
  userEmail,
  userName,
  onPaymentConfirmed,
  onHoldExpired,
  onSimulatePreviewPayment,
}: PaymentCheckoutModalProps) {
  const { user } = useAuth();
  const [busy, setBusy] = useState<'live' | 'sim-success' | 'sim-fail' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [capturedMessage, setCapturedMessage] = useState<string | null>(null);
  const [holdLabel, setHoldLabel] = useState<string | null>(() =>
    formatHoldRemaining(holdExpiresAt)
  );

  useEffect(() => {
    if (!isOpen || !holdExpiresAt) return;
    setHoldLabel(formatHoldRemaining(holdExpiresAt));
    const timer = window.setInterval(() => {
      const next = formatHoldRemaining(holdExpiresAt);
      setHoldLabel(next);
      if (next === 'Expired') {
        window.clearInterval(timer);
        onHoldExpired?.();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, holdExpiresAt, onHoldExpired]);

  if (!isOpen) return null;

  const holdExpired = isHoldExpired(holdExpiresAt);
  const totalInr = basePriceInr + platformFeeInr;

  const handleLiveCheckout = async () => {
    if (holdExpired) {
      setError('Your 15-minute seat hold has expired. Please request to join again.');
      await onHoldExpired?.();
      return;
    }
    setError(null);
    setBusy('live');

    const { data: order, error: orderErr } = await createRazorpayOrder(planId, holdExpiresAt);
    if (orderErr || !order) {
      setError(orderErr ?? 'Unable to create Razorpay order.');
      setBusy(null);
      return;
    }

    await openRazorpayCheckout({
      order,
      planTitle,
      userEmail,
      userName,
      onVerified: async () => {
        setCapturedMessage('Payment verified & seat confirmed!');
        if (user?.id) {
          void sendPlanStatusEmail({
            recipientUserId: user.id,
            planId,
            status: 'confirmed',
          });
        }
        await onPaymentConfirmed();
        setBusy(null);
        onClose();
      },
      onError: (msg) => {
        setError(msg);
        setBusy(null);
      },
      onDismiss: () => {
        setBusy(null);
      },
    });
  };

  const handleSimulate = async (outcome: 'success' | 'failure') => {
    setError(null);
    setCapturedMessage(null);
    setBusy(outcome === 'success' ? 'sim-success' : 'sim-fail');
    try {
      if (outcome === 'failure') {
        await onSimulatePreviewPayment?.('failure');
        setError('Simulated payment failure: bank declined test transaction. Seat remains pending payment.');
        return;
      }

      await onSimulatePreviewPayment?.('success');
      setCapturedMessage('Simulated Razorpay Test capture succeeded! Participant status transitioned to confirmed.');
      await onPaymentConfirmed();
      setTimeout(() => {
        onClose();
      }, 700);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
              RAZORPAY TEST MODE
            </span>
            <h2 id="checkout-modal-title" className="mt-2 font-serif text-2xl text-ink">
              Complete seat payment
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm font-medium text-ink">{planTitle}</p>

        {holdLabel && (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 font-mono text-[11px] text-accent">
            <Clock className="h-3 w-3" />
            {holdExpired ? 'Seat hold expired' : `Seat held for ${holdLabel} remaining`}
          </div>
        )}

        {/* Itemized INR Breakdown */}
        <div className="mt-4 space-y-2 rounded-xl border border-border bg-surface/65 p-4 font-mono text-xs">
          <div className="flex justify-between text-ink-muted">
            <span>Host Ticket Price</span>
            <span>₹{basePriceInr.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex justify-between text-ink-muted">
            <span>Convenience Fee (incl. all taxes)</span>
            <span>₹{platformFeeInr.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-ink">
            <span>Total Payable (INR)</span>
            <span>₹{totalInr.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-accent/40 bg-accent/10 p-3 text-xs text-ink"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
            <span>{error}</span>
          </div>
        )}

        {capturedMessage && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-primary/40 bg-primary/10 p-3 text-xs text-ink">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
            <span>{capturedMessage}</span>
          </div>
        )}

        {isRazorpayLiveConfigured ? (
          <div className="mt-5 space-y-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleLiveCheckout}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy === 'live' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" strokeWidth={1.75} />
              )}
              Pay ₹{totalInr.toLocaleString('en-IN')} with Razorpay
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Server-authoritative amount & HMAC-SHA256 signature verification
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3 rounded-xl border border-border bg-canvas p-4">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                Test Mode Payment Simulator
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Razorpay / Supabase Edge Function keys are not configured in{' '}
                <code className="font-mono text-ink">.env</code>. Simulate the{' '}
                <code className="font-mono text-ink">approved_pending_payment → confirmed</code>{' '}
                transition below:
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => handleSimulate('success')}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {busy === 'sim-success' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simulate Success
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => handleSimulate('failure')}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-60"
              >
                {busy === 'sim-fail' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simulate Failure
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
