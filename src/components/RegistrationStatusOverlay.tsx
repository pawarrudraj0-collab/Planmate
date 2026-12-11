import { useEffect, type CSSProperties } from 'react';
import { Check, Hourglass, X } from 'lucide-react';

interface RegistrationStatusOverlayProps {
  open: boolean;
  variant: 'pending' | 'confirmed';
  planTitle: string;
  onClose: () => void;
}

const CONFETTI_PIECES = [
  { tx: '-88px', ty: '-74px', rot: '-45deg', bg: '#FFE58F', round: false, delay: '60ms' },
  { tx: '84px', ty: '-78px', rot: '45deg', bg: '#D9452B', round: true, delay: '80ms' },
  { tx: '-112px', ty: '-14px', rot: '-80deg', bg: '#153E35', round: false, delay: '100ms' },
  { tx: '110px', ty: '-18px', rot: '75deg', bg: '#111111', round: true, delay: '70ms' },
  { tx: '-74px', ty: '72px', rot: '60deg', bg: '#D9452B', round: false, delay: '110ms' },
  { tx: '78px', ty: '70px', rot: '-55deg', bg: '#FFE58F', round: true, delay: '95ms' },
  { tx: '0px', ty: '-104px', rot: '30deg', bg: '#111111', round: false, delay: '50ms' },
  { tx: '-38px', ty: '-98px', rot: '-25deg', bg: '#D9452B', round: true, delay: '120ms' },
  { tx: '42px', ty: '-96px', rot: '40deg', bg: '#153E35', round: false, delay: '130ms' },
  { tx: '-98px', ty: '34px', rot: '-70deg', bg: '#FFE58F', round: true, delay: '115ms' },
  { tx: '96px', ty: '36px', rot: '65deg', bg: '#153E35', round: false, delay: '105ms' },
  { tx: '0px', ty: '96px', rot: '90deg', bg: '#D9452B', round: true, delay: '125ms' },
];

export function RegistrationStatusOverlay({
  open,
  variant,
  planTitle,
  onClose,
}: RegistrationStatusOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [open, onClose]);

  if (!open) return null;

  const isConfirmed = variant === 'confirmed';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isConfirmed ? 'Registration confirmed' : 'Registration pending'}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#FAF7EE]/96 p-6 backdrop-blur-sm"
    >
      {/* Top-right Brutalist Close Button */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close registration status"
        className="brutal-btn fixed right-5 top-5 z-10 flex h-11 w-11 items-center justify-center rounded-[8px] bg-[#FFFFFF] text-[#111111]"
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
                className="brutal-ripple-once pointer-events-none absolute h-20 w-20 rounded-full border-2 border-[#111111]"
              />
              <div className="brutal-pop-in flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#111111] bg-[#FFE58F] shadow-[5px_5px_0px_#111111]">
                <Hourglass
                  className="brutal-hourglass-breathe h-9 w-9 text-[#111111]"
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
              <div className="brutal-pop-in relative z-10 flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#111111] bg-[#153E35] shadow-[5px_5px_0px_#111111]">
                <Check className="h-10 w-10 text-[#FAF7EE]" strokeWidth={3} />
              </div>
            </>
          )}
        </div>

        {/* Beat 2 (+260ms): Bold Display Headline */}
        <h2
          style={{ animationDelay: '260ms' }}
          className="brutal-fade-up mt-7 text-3xl font-extrabold tracking-[-0.03em] text-[#111111] sm:text-4xl"
        >
          {isConfirmed ? "You're In!" : 'Registration Pending'}
        </h2>

        {/* Beat 3 (+520ms): Crisp Two-Line Copy */}
        <p
          style={{ animationDelay: '520ms' }}
          className="brutal-fade-up mt-3 max-w-sm text-sm font-semibold leading-relaxed text-[#3F3B37] sm:text-base"
        >
          {isConfirmed
            ? `Thank you. Your spot for ${planTitle} is confirmed — we look forward to seeing you!`
            : "Thank you. Your request has been submitted. We'll notify you by email and right here once the host approves your spot."}
        </p>
      </div>
    </div>
  );
}
