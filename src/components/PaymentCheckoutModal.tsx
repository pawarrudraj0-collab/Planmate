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
        setError(
          'Simulated payment failure: bank declined test transaction. Seat remains pending payment.'
        );
        return;
      }

      await onSimulatePreviewPayment?.('success');
      setCapturedMessage(
        'Simulated Razorpay Test capture succeeded! Participant status transitioned to confirmed.'
      );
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[8px_8px_0px_#111111] sm:max-w-md sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#111111] shadow-[2px_2px_0px_#111111]">
              RAZORPAY TEST MODE
            </span>
            <h2
              id="checkout-modal-title"
              className="mt-2.5 text-2xl font-extrabold tracking-[-0.025em] text-[#111111]"
            >
              Complete seat payment
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <p className="mt-4 text-sm font-bold text-[#111111]">{planTitle}</p>

        {holdLabel && (
          <div
            className={`mt-2.5 inline-flex items-center gap-1.5 rounded-[4px] border-2 border-[#111111] px-3 py-1 font-mono text-[11px] font-bold shadow-[2px_2px_0px_#111111] ${
              holdExpired ? 'bg-[#D9452B] text-[#FFFFFF]' : 'bg-[#FFE58F] text-[#111111]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" strokeWidth={2.25} />
            {holdExpired ? 'Seat hold expired' : `Seat held · ${holdLabel} remaining`}
          </div>
        )}

        {/* Itemized INR Breakdown */}
        <div className="mt-4 space-y-2 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4 font-mono text-xs">
          <div className="flex justify-between text-[#3F3B37]">
            <span>Ticket Price (100% goes to Host)</span>
            <span className="font-bold text-[#111111]">
              ₹{basePriceInr.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between text-[#3F3B37]">
            <span>Convenience Fee (incl. all taxes)</span>
            <span className="font-bold text-[#111111]">
              ₹{platformFeeInr.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between border-t-2 border-[#111111] pt-2 text-sm font-extrabold text-[#111111]">
            <span>Total Payable (INR)</span>
            <span>₹{totalInr.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3 text-xs font-semibold text-[#111111]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
            <span>{error}</span>
          </div>
        )}

        {capturedMessage && (
          <div className="mt-4 flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-3 text-xs font-semibold text-[#FAF7EE]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE58F]" strokeWidth={2.25} />
            <span>{capturedMessage}</span>
          </div>
        )}

        {isRazorpayLiveConfigured ? (
          <div className="mt-5 space-y-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleLiveCheckout}
              className="brutal-btn inline-flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#D9452B] px-5 py-3 text-sm font-bold text-[#FFFFFF] disabled:opacity-60"
            >
              {busy === 'live' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" strokeWidth={2.25} />
              )}
              Pay ₹{totalInr.toLocaleString('en-IN')} with Razorpay
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#3F3B37]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
              Server-authoritative amount &amp; HMAC-SHA256 signature verification
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4">
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#D9452B]">
                Test Mode Payment Simulator
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#3F3B37]">
                Razorpay / Supabase Edge Function keys are not configured in{' '}
                <code className="font-mono font-bold text-[#111111]">.env</code>. Simulate the{' '}
                <code className="font-mono font-bold text-[#111111]">
                  approved_pending_payment → confirmed
                </code>{' '}
                transition below:
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => handleSimulate('success')}
                className="brutal-btn inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#153E35] px-3.5 py-2 text-xs font-bold text-[#FAF7EE] disabled:opacity-60"
              >
                {busy === 'sim-success' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simulate Success
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => handleSimulate('failure')}
                className="brutal-btn inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-3.5 py-2 text-xs font-bold text-[#111111] disabled:opacity-60"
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
