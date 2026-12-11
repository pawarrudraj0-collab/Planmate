import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Compass, LogOut, Menu, Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NotificationBell } from './NotificationBell';

const navLinks = [
  { to: '/discover', label: 'Discover' },
  { to: '/plans/new', label: 'Create Plan' },
  { to: '/dashboard', label: 'Dashboard' },
];

export function Navbar() {
  const navigate = useNavigate();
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
    <header className="sticky top-0 z-40 border-b-2 border-[#111111] bg-[#FAF7EE]">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-4 sm:px-8">
        <div className="flex items-center gap-8">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="group inline-flex items-center gap-2.5 text-[#111111]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] shadow-[3px_3px_0px_#111111] transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5">
              <Compass className="h-4.5 w-4.5 text-[#111111]" strokeWidth={2.25} />
            </span>
            <span className="font-sans text-xl font-extrabold tracking-[-0.03em] text-[#111111]">
              PlanMate
            </span>
          </Link>

          <nav className="hidden items-center gap-1.5 md:flex" aria-label="Primary">
            {visibleNavLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `rounded-[6px] px-3 py-1.5 text-sm font-bold transition-colors ${
                    isActive
                      ? 'border-2 border-[#111111] bg-[#FFE58F] text-[#111111] shadow-[2px_2px_0px_#111111]'
                      : 'border-2 border-transparent text-[#3F3B37] hover:border-[#111111] hover:bg-[#FFFFFF] hover:text-[#111111]'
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

          {user ? (
            <>
              <Link
                to="/dashboard"
                className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#FFFFFF] py-1 pl-1.5 pr-3 text-sm font-bold text-[#111111]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-[3px] border border-[#111111] bg-[#FFE58F] font-mono text-[11px] font-bold text-[#111111]">
                  {initials}
                </span>
                <span className="max-w-[110px] truncate">{displayName}</span>
              </Link>

              <Link
                to="/plans/new"
                className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#D9452B] px-4 py-1.5 text-sm font-bold text-[#FFFFFF]"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                Host a Plan
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="brutal-btn flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#FFFFFF] text-[#111111]"
              >
                <LogOut className="h-4 w-4" strokeWidth={2} />
              </button>
            </>
          ) : (
            <>
              <Link
                to="/auth"
                className="brutal-btn inline-flex items-center rounded-[6px] bg-[#FFFFFF] px-4 py-1.5 text-sm font-bold text-[#111111]"
              >
                Sign in
              </Link>

              <Link
                to="/auth?mode=signup"
                className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#D9452B] px-4 py-1.5 text-sm font-bold text-[#FFFFFF]"
              >
                Get started
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <NotificationBell />

          {user ? (
            <Link
              to="/dashboard?tab=profile"
              aria-label="Open profile"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] font-mono text-xs font-extrabold text-[#111111] shadow-[2px_2px_0px_#111111]"
            >
              {initials}
            </Link>
          ) : (
            <Link
              to="/auth"
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-[6px] border-2 border-[#111111] bg-[#D9452B] px-3 text-xs font-bold text-[#FFFFFF] shadow-[2px_2px_0px_#111111]"
            >
              Sign in
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] text-[#111111] shadow-[3px_3px_0px_#111111]"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" strokeWidth={2.25} />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={2.25} />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t-2 border-[#111111] bg-[#FAF7EE] px-4 py-5 md:hidden">
          <nav className="flex flex-col gap-2" aria-label="Mobile navigation">
            <p className="px-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#3F3B37]">
              Navigation
            </p>
            {visibleNavLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center rounded-[6px] border-2 px-3.5 text-sm font-bold ${
                    isActive
                      ? 'border-[#111111] bg-[#FFE58F] text-[#111111] shadow-[3px_3px_0px_#111111]'
                      : 'border-transparent text-[#111111] hover:border-[#111111] hover:bg-[#FFFFFF]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            <div className="mt-3 flex flex-col gap-2.5 border-t-2 border-[#111111] pt-4">
              {user ? (
                <>
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="brutal-btn flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#FFFFFF] px-4 text-sm font-bold text-[#111111]"
                  >
                    Signed in as {displayName}
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="brutal-btn flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] bg-[#FFE58F] px-4 text-sm font-bold text-[#111111]"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={2} />
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/auth"
                    onClick={() => setMobileOpen(false)}
                    className="brutal-btn flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#FFFFFF] px-4 text-sm font-bold text-[#111111]"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/auth?mode=signup"
                    onClick={() => setMobileOpen(false)}
                    className="brutal-btn flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#D9452B] px-4 text-sm font-bold text-[#FFFFFF]"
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
