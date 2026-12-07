import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Compass, Loader2, Mail, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type AuthTab = 'signin' | 'signup';

export function AuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab: AuthTab = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';

  const {
    user,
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    const queryErr = searchParams.get('error_description') || searchParams.get('error');
    if (queryErr) return queryErr;
    if (typeof window !== 'undefined' && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      return hashParams.get('error_description') || hashParams.get('error');
    }
    return null;
  });
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && user) {
      navigate(isOnboarded ? '/discover' : '/onboarding', { replace: true });
    }
  }, [authLoading, user, isOnboarded, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    if (tab === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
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
        } else {
          setInfoMessage(
            'Account created. If email confirmation is enabled in Supabase, check your inbox or continue to onboarding.'
          );
          navigate('/onboarding', { replace: true });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    const result = await signInWithGoogle();
    if (result.error) {
      setError(result.error);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-20 lg:px-8">
      <div className="grid items-start gap-12 lg:grid-cols-12">
        {/* Left Editorial Context */}
        <div className="lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-ink-muted">
            <Compass className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
            <span>Member access</span>
          </div>

          <h1 className="mt-5 font-serif text-4xl leading-tight tracking-tight text-ink sm:text-5xl">
            {tab === 'signin' ? 'Welcome back to PlanMate.' : 'Create your PlanMate account.'}
          </h1>

          <p className="mt-4 text-base leading-relaxed text-ink-muted">
            {tab === 'signin'
              ? 'Sign in to manage your hosted plans, track pending join requests, and confirm upcoming activities.'
              : 'Set up your profile, choose the categories you care about, and start joining or hosting structured local plans.'}
          </p>

          <div className="mt-8 rounded-2xl border border-border bg-surface/60 p-5">
            <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
              Account & State Integrity
            </p>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              <li>1. Join requests remain separate from confirmed seats.</li>
              <li>2. Paid plans verify payment before confirming your spot.</li>
              <li>3. No fake auth—sessions are backed by Supabase Auth.</li>
            </ul>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-7">
          <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8">
            {/* Tabs */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 rounded-full border border-border bg-surface p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'signin'}
                onClick={() => {
                  setTab('signin');
                  setError(null);
                  setInfoMessage(null);
                }}
                className={`rounded-full py-2 text-sm font-semibold transition-colors ${
                  tab === 'signin'
                    ? 'bg-card text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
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
                  setInfoMessage(null);
                }}
                className={`rounded-full py-2 text-sm font-semibold transition-colors ${
                  tab === 'signup'
                    ? 'bg-card text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Sign Up
              </button>
            </div>

            {!isConfigured && (
              <div className="mt-5 rounded-xl border border-border bg-surface/70 p-3.5 text-xs leading-relaxed text-ink-muted">
                <p className="font-semibold text-ink">Supabase keys not configured</p>
                <p className="mt-1">
                  Add <code className="font-mono text-ink">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono text-ink">VITE_SUPABASE_ANON_KEY</code> to{' '}
                  <code className="font-mono text-ink">.env</code> to enable live sign-in. You can
                  still preview the{' '}
                  <Link to="/onboarding" className="font-semibold text-primary underline">
                    onboarding flow
                  </Link>
                  .
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-accent/40 bg-accent/10 p-3.5 text-xs text-ink"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mt-5 rounded-xl border border-primary/30 bg-primary/10 p-3.5 text-xs text-ink">
                {infoMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {tab === 'signup' && (
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-semibold text-ink">
                    Full name
                  </label>
                  <div className="relative mt-1.5">
                    <User
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                      strokeWidth={1.75}
                    />
                    <input
                      id="auth-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Kulkarni"
                      autoComplete="name"
                      className="w-full rounded-xl border border-border bg-canvas py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-ink">
                  Email address
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    strokeWidth={1.75}
                  />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full rounded-xl border border-border bg-canvas py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-ink">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    strokeWidth={1.75}
                  />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                    className="w-full rounded-xl border border-border bg-canvas py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{tab === 'signin' ? 'Signing in…' : 'Creating account…'}</span>
                  </>
                ) : (
                  <>
                    <span>{tab === 'signin' ? 'Sign in' : 'Create account'}</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={2} />
                  </>
                )}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-border" />
              <span className="font-mono text-[11px] uppercase text-ink-muted">or</span>
              <div className="h-px flex-1 bg-border" />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-border bg-canvas px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface"
            >
              <span>Continue with Google</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
