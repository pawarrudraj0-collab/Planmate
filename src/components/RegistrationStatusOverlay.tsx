import { useEffect, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Check, Hourglass, Ticket, X } from 'lucide-react';

interface RegistrationStatusOverlayProps {
  open: boolean;
  variant: 'pending' | 'confirmed';
  planTitle: string;
  onClose: () => void;
  onPrimaryAction?: () => void;
}

const CONFETTI_PIECES = [
  { tx: '-96px', ty: '-80px', rot: '-45deg', bg: '#FFE58F', round: false, delay: '50ms' },
  { tx: '92px', ty: '-84px', rot: '45deg', bg: '#D9452B', round: true, delay: '70ms' },
  { tx: '-122px', ty: '-16px', rot: '-80deg', bg: '#153E35', round: false, delay: '90ms' },
  { tx: '120px', ty: '-20px', rot: '75deg', bg: '#111111', round: true, delay: '60ms' },
  { tx: '-82px', ty: '78px', rot: '60deg', bg: '#D9452B', round: false, delay: '100ms' },
  { tx: '86px', ty: '76px', rot: '-55deg', bg: '#FFE58F', round: true, delay: '85ms' },
  { tx: '0px', ty: '-114px', rot: '30deg', bg: '#111111', round: false, delay: '45ms' },
  { tx: '-42px', ty: '-106px', rot: '-25deg', bg: '#D9452B', round: true, delay: '110ms' },
  { tx: '46px', ty: '-104px', rot: '40deg', bg: '#153E35', round: false, delay: '120ms' },
  { tx: '-108px', ty: '38px', rot: '-70deg', bg: '#FFE58F', round: true, delay: '105ms' },
  { tx: '106px', ty: '40px', rot: '65deg', bg: '#153E35', round: false, delay: '95ms' },
  { tx: '0px', ty: '104px', rot: '90deg', bg: '#D9452B', round: true, delay: '115ms' },
  { tx: '-56px', ty: '96px', rot: '-35deg', bg: '#111111', round: false, delay: '125ms' },
  { tx: '58px', ty: '94px', rot: '50deg', bg: '#FFE58F', round: true, delay: '130ms' },
  { tx: '-128px', ty: '-54px', rot: '-60deg', bg: '#FFE58F', round: true, delay: '80ms' },
  { tx: '126px', ty: '-56px', rot: '60deg', bg: '#153E35', round: false, delay: '75ms' },
];

export function RegistrationStatusOverlay({
  open,
  variant,
  planTitle,
  onClose,
  onPrimaryAction,
}: RegistrationStatusOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const isConfirmed = variant === 'confirmed';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isConfirmed ? 'Registration confirmed' : 'Registration pending'}
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#FAF7EE]/96 px-5 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] backdrop-blur-sm"
    >
      {/* Top-right Brutalist Close Button */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close registration status"
        className="brutal-btn fixed right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-[8px] bg-[#FFFFFF] text-[#111111]"
      >
        <X className="h-5 w-5" strokeWidth={2.5} />
      </button>

      {/* Center 3-Beat Choreography */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex max-w-md flex-col items-center text-center"
      >
        {/* Beat 1 (0ms): Icon Badge + Ripple or Confetti */}
        <div className="relative flex items-center justify-center">
          {!isConfirmed ? (
            <>
              <span
                aria-hidden="true"
                className="brutal-ripple-once pointer-events-none absolute h-24 w-24 rounded-full border-2 border-[#111111]"
              />
              <div className="brutal-pop-in flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#111111] bg-[#FFE58F] shadow-[6px_6px_0px_#111111]">
                <Hourglass
                  className="brutal-hourglass-breathe h-10 w-10 text-[#111111]"
                  strokeWidth={2.25}
                />
              </div>
            </>
          ) : (
            <>
              {CONFETTI_PIECES.map((piece, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  style={
                    {
                      '--tx': piece.tx,
                      '--ty': piece.ty,
                      '--rot': piece.rot,
                      backgroundColor: piece.bg,
                      animationDelay: piece.delay,
                    } as CSSProperties
                  }
                  className={`brutal-confetti-piece pointer-events-none absolute h-3 w-3 border border-[#111111] ${
                    piece.round ? 'rounded-full' : 'rounded-[2px]'
                  }`}
                />
              ))}
              <div className="brutal-pop-in relative z-10 flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#111111] bg-[#153E35] shadow-[6px_6px_0px_#111111]">
                <Check className="h-11 w-11 text-[#FAF7EE]" strokeWidth={3} />
              </div>
            </>
          )}
        </div>

        {/* Beat 2 (+240ms): Bold Display Headline */}
        <h2
          style={{ animationDelay: '240ms' }}
          className="brutal-fade-up mt-7 text-3xl font-extrabold tracking-[-0.03em] text-[#111111] sm:text-4xl"
        >
          {isConfirmed ? "You're In!" : 'Registration Pending'}
        </h2>

        {/* Beat 3 (+480ms): Crisp Two-Line Copy + Action Pill */}
        <p
          style={{ animationDelay: '480ms' }}
          className="brutal-fade-up mt-3 max-w-sm text-sm font-semibold leading-relaxed text-[#3F3B37] sm:text-base"
        >
          {isConfirmed
            ? `Thank you. Your spot for ${planTitle} is confirmed — your QR boarding pass is ready.`
            : "Thank you. Your request has been submitted. We'll notify you by email and right here once the host approves your spot."}
        </p>

        <div style={{ animationDelay: '580ms' }} className="brutal-fade-up mt-6">
          {isConfirmed ? (
            <button
              type="button"
              onClick={() => {
                if (onPrimaryAction) {
                  onPrimaryAction();
                } else {
                  onClose();
                }
              }}
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#FFE58F] px-5 py-2.5 text-xs font-extrabold text-[#111111]"
            >
              <Ticket className="h-4 w-4" strokeWidth={2.25} />
              {onPrimaryAction ? 'View My QR Pass' : 'Done'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="brutal-btn rounded-[6px] bg-[#FFFFFF] px-5 py-2.5 text-xs font-extrabold text-[#111111]"
            >
              View Plan Status
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
