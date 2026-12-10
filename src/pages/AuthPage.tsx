import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { TermsModal } from '../components/TermsModal';
import { useAuth } from '../context/AuthContext';

type AuthTab = 'signin' | 'signup';

export function AuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab: AuthTab = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';

  const {
    user,
    session,
    loading: authLoading,
    isConfigured,
    isOnboarded,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
  } = useAuth();

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    const queryErr = searchParams.get('error_description') || searchParams.get('error');
    if (queryErr) return queryErr;
    if (typeof window !== 'undefined' && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      return hashParams.get('error_description') || hashParams.get('error');
    }
    return null;
  });
  const [confirmationNotice, setConfirmationNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && user && session) {
      navigate(isOnboarded ? '/discover' : '/onboarding', { replace: true });
    }
  }, [authLoading, user, session, isOnboarded, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmationNotice(null);

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    if (tab === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (tab === 'signup' && !acceptedTerms) {
      setError('Please accept the Terms & Conditions and Privacy Policy to create an account.');
      return;
    }

    setSubmitting(true);
    try {
      if (tab === 'signin') {
        const result = await signInWithEmail(email, password);
        if (result.error) {
          setError(result.error);
        } else {
          navigate(result.needsOnboarding ? '/onboarding' : '/discover', { replace: true });
        }
      } else {
        const result = await signUpWithEmail(email, password, fullName);
        if (result.error) {
          setError(result.error);
        } else if (result.requiresEmailConfirmation) {
          setConfirmationNotice(
            `Account created for ${result.email}! Check your inbox to confirm your email—or disable "Confirm email" in Supabase Auth settings for instant local testing.`
          );
          setTab('signin');
        } else {
          navigate('/onboarding', { replace: true });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setConfirmationNotice(null);
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogle();
      if (result.error) {
        setError(result.error);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const inputClassName =
    'w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] py-2.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 transition-all focus:border-[#D9452B] focus:bg-[#FFFFFF] focus:shadow-[0_0_0_3px_rgba(217,69,43,0.22)] focus:outline-none';

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-12 sm:px-8 md:py-20">
      <div className="grid items-start gap-12 lg:grid-cols-12">
        {/* Left Editorial Context */}
        <div className="lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#111111] shadow-[3px_3px_0px_#111111]">
            <Compass className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
            <span>MEMBER ACCESS</span>
          </div>

          <h1 className="mt-5 text-[clamp(2.2rem,4.5vw,3.4rem)] font-extrabold leading-[1.0] tracking-[-0.035em] text-[#111111]">
            {tab === 'signin' ? 'Welcome back to PlanMate.' : 'Create your PlanMate account.'}
          </h1>

          <p className="mt-4 text-base font-medium leading-relaxed text-[#3F3B37]">
            {tab === 'signin'
              ? 'Sign in to manage your hosted plans, track pending join requests, and confirm upcoming activities.'
              : 'Set up your profile, choose the categories you care about, and start joining or hosting structured local plans.'}
          </p>

          <div className="mt-8 rounded-[8px] border-2 border-[#111111] bg-[#153E35] p-5 text-[#FAF7EE] shadow-[6px_6px_0px_#111111]">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFE58F]">
              ACCOUNT &amp; STATE INTEGRITY
            </p>
            <ul className="mt-3 space-y-2.5 text-sm font-medium text-[#FAF7EE]">
              <li>1. Join requests remain separate from confirmed seats.</li>
              <li>2. Paid plans verify payment before confirming your spot.</li>
              <li>3. No fake auth—sessions are backed by Supabase Auth.</li>
            </ul>
          </div>
        </div>

        {/* Right Neo-Brutalist Auth Card */}
        <div className="lg:col-span-7">
          <div className="mx-auto w-full max-w-[540px] rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[8px_8px_0px_#111111] sm:p-8">
            {/* High-Contrast #FFE58F Segmented Switcher */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-1 shadow-[3px_3px_0px_#111111]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'signin'}
                onClick={() => {
                  setTab('signin');
                  setError(null);
                }}
                className={`rounded-[4px] py-2 text-sm font-extrabold transition-colors ${
                  tab === 'signin'
                    ? 'bg-[#111111] text-[#FAF7EE]'
                    : 'text-[#111111] hover:bg-[#FAF7EE]/60'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'signup'}
                onClick={() => {
                  setTab('signup');
                  setError(null);
                  setConfirmationNotice(null);
                }}
                className={`rounded-[4px] py-2 text-sm font-extrabold transition-colors ${
                  tab === 'signup'
                    ? 'bg-[#111111] text-[#FAF7EE]'
                    : 'text-[#111111] hover:bg-[#FAF7EE]/60'
                }`}
              >
                Sign Up
              </button>
            </div>

            {!isConfigured && (
              <div className="mt-5 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3.5 text-xs leading-relaxed text-[#3F3B37]">
                <p className="font-bold text-[#111111]">Supabase keys not configured</p>
                <p className="mt-1">
                  Add <code className="font-mono font-bold text-[#111111]">VITE_SUPABASE_URL</code>{' '}
                  and{' '}
                  <code className="font-mono font-bold text-[#111111]">
                    VITE_SUPABASE_ANON_KEY
                  </code>{' '}
                  to <code className="font-mono font-bold text-[#111111]">.env</code> to enable live
                  sign-in. You can still preview the{' '}
                  <Link to="/onboarding" className="font-bold text-[#D9452B] underline">
                    onboarding flow
                  </Link>
                  .
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3.5 text-xs font-semibold leading-relaxed text-[#111111] shadow-[3px_3px_0px_#111111]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
                <span>{error}</span>
              </div>
            )}

            {confirmationNotice && (
              <div
                role="status"
                className="mt-5 flex items-start gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-3.5 text-xs font-semibold leading-relaxed text-[#FAF7EE] shadow-[3px_3px_0px_#111111]"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE58F]"
                  strokeWidth={2.25}
                />
                <span>{confirmationNotice}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {/* Dayzi .signup__row layout: full-width Email on top, 2-col Full Name + Password below on Sign Up */}
              <div
                className={
                  tab === 'signup' ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : 'space-y-4'
                }
              >
                <div className={tab === 'signup' ? 'sm:col-span-2' : ''}>
                  <label htmlFor="auth-email" className="block text-xs font-bold text-[#111111]">
                    Email address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3F3B37]"
                      strokeWidth={2.25}
                    />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className={`${inputClassName} pl-10 pr-3.5`}
                    />
                  </div>
                </div>

                {tab === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-xs font-bold text-[#111111]"
                    >
                      Full name
                    </label>
                    <div className="relative mt-1.5">
                      <User
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3F3B37]"
                        strokeWidth={2.25}
                      />
                      <input
                        id="auth-fullname"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Aarav Kulkarni"
                        autoComplete="name"
                        className={`${inputClassName} pl-10 pr-3.5`}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-bold text-[#111111]">
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3F3B37]"
                      strokeWidth={2.25}
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                      className={`${inputClassName} pl-10 pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      title={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-[4px] p-1 text-[#3F3B37] transition-colors hover:text-[#111111]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" strokeWidth={2.25} />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={2.25} />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {tab === 'signup' && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3 text-xs font-medium text-[#3F3B37]">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#153E35]"
                  />
                  <span>
                    I agree to the{' '}
                    <button
                      type="button"
                      onClick={() => setTermsOpen(true)}
                      className="font-bold text-[#111111] underline decoration-[#D9452B] decoration-2 underline-offset-2"
                    >
                      Terms &amp; Conditions and Privacy Policy
                    </button>
                    .
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="brutal-btn inline-flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#D9452B] px-5 py-3 text-sm font-bold text-[#FFFFFF] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{tab === 'signin' ? 'Signing in…' : 'Creating account…'}</span>
                  </>
                ) : (
                  <>
                    <span>{tab === 'signin' ? 'Sign in' : 'Create account'}</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
                  </>
                )}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-[2px] flex-1 bg-[#111111]" />
              <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#3F3B37]">
                or
              </span>
              <div className="h-[2px] flex-1 bg-[#111111]" />
            </div>

            <button
              type="button"
              disabled={googleBusy}
              onClick={handleGoogle}
              className="brutal-btn inline-flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#FFFFFF] px-5 py-3 text-sm font-bold text-[#111111] disabled:opacity-60"
            >
              {googleBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Continue with Google</span>
            </button>
          </div>
        </div>
      </div>

      <TermsModal isOpen={termsOpen} onClose={() => setTermsOpen(false)} initialTab="terms" />
    </section>
  );
}
