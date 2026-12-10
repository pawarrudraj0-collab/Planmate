import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Compass, LogOut, Menu, Moon, Plus, Square, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme, type Theme } from '../context/ThemeContext';
import { NotificationBell } from './NotificationBell';

const navLinks = [
  { to: '/discover', label: 'Discover' },
  { to: '/plans/new', label: 'Create Plan' },
  { to: '/dashboard', label: 'Dashboard' },
];

const THEME_OPTIONS: ReadonlyArray<{
  id: Theme;
  label: string;
  shortLabel: string;
}> = [
  { id: 'light', label: 'Editorial Light theme', shortLabel: 'Light' },
  { id: 'dark', label: 'Warm Espresso Dark theme', shortLabel: 'Dark' },
  { id: 'neo-brutal', label: 'Neo-Brutalism theme', shortLabel: 'Brutal' },
];

function ThemeSwitcher({
  theme,
  setTheme,
}: {
  theme: Theme;
  setTheme: (next: Theme) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Color theme"
      className="inline-flex items-center rounded-full border border-border bg-card p-0.5"
    >
      {THEME_OPTIONS.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            aria-label={opt.label}
            aria-pressed={active}
            title={opt.label}
            className={`inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-medium transition-colors ${
              active
                ? 'bg-primary text-primary-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {opt.id === 'light' && <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />}
            {opt.id === 'dark' && <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />}
            {opt.id === 'neo-brutal' && <Square className="h-3 w-3" strokeWidth={2.25} />}
            <span className="hidden lg:inline">{opt.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Navbar() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { user, profile, isConfigured, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNavLinks =
    !isConfigured || profile?.role === 'admin'
      ? [...navLinks, { to: '/admin', label: 'Admin' }]
      : navLinks;

  const displayName =
    profile?.full_name?.trim() ||
    (user?.email ? user.email.split('@')[0] : null) ||
    'Member';

  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-canvas/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-ink transition-opacity hover:opacity-80"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card">
              <Compass className="h-4 w-4 text-accent" strokeWidth={1.75} />
            </span>
            <span className="font-serif text-2xl tracking-tight">PlanMate</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {visibleNavLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-surface text-ink'
                      : 'text-ink-muted hover:text-ink'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <NotificationBell />

          <ThemeSwitcher theme={theme} setTheme={setTheme} />

          {user ? (
            <>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1.5 pr-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface font-mono text-xs font-semibold text-ink">
                  {initials}
                </span>
                <span className="max-w-[120px] truncate">{displayName}</span>
              </Link>

              <Link
                to="/plans/new"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-ink transition-opacity hover:opacity-90"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                Host a plan
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-ink-muted transition-colors hover:text-ink"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </>
          ) : (
            <>
              <Link
                to="/auth"
                className="rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-surface"
              >
                Sign in
              </Link>

              <Link
                to="/auth?mode=signup"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-ink transition-opacity hover:opacity-90"
              >
                Get started
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <NotificationBell />

          <ThemeSwitcher theme={theme} setTheme={setTheme} />

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-ink"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-canvas px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {visibleNavLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium ${
                    isActive ? 'bg-surface text-ink' : 'text-ink-muted hover:text-ink'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
              {user ? (
                <>
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-full border border-border bg-card px-4 py-2 text-center text-sm font-medium text-ink"
                  >
                    Signed in as {displayName}
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.75} />
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/auth"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-full border border-border bg-card px-4 py-2 text-center text-sm font-medium text-ink"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/auth?mode=signup"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-ink"
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
