import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { CalendarDays, Compass, Plus, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchDashboardData } from '../services/plansService';

export function MobileBottomNav() {
  const { user, isConfigured } = useAuth();
  const location = useLocation();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (!user?.id && isConfigured) {
      setPendingCount(0);
      return;
    }

    let active = true;
    fetchDashboardData(user?.id ?? null).then((dash) => {
      if (!active) return;
      const requested = dash.upcomingAndActive.filter(
        (i) => i.userRole === 'guest' && i.userStatus === 'requested'
      ).length;
      setPendingCount(dash.hostPendingRequests.length + requested);
    });

    return () => {
      active = false;
    };
  }, [user?.id, isConfigured, location.pathname]);

  const isProfileActive =
    location.pathname === '/dashboard' &&
    new URLSearchParams(location.search).get('tab') === 'profile';

  const isMyPlansActive = location.pathname === '/dashboard' && !isProfileActive;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[#111111] bg-[#FAF7EE] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-4 items-center gap-1 px-2">
        <NavLink
          to="/discover"
          className={({ isActive }) =>
            `flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[6px] px-1 py-1 text-[10px] font-bold transition-colors ${
              isActive
                ? 'bg-[#FFE58F] text-[#111111]'
                : 'text-[#3F3B37] hover:text-[#111111]'
            }`
          }
        >
          <Compass className="h-4.5 w-4.5" strokeWidth={2.25} />
          <span>Explore</span>
        </NavLink>

        <NavLink
          to="/plans/new"
          className="mx-auto flex min-h-[44px] w-full max-w-[88px] flex-col items-center justify-center gap-0.5 rounded-[8px] border-2 border-[#111111] bg-[#D9452B] px-2 py-1 text-[10px] font-extrabold text-[#FFFFFF] shadow-[2px_2px_0px_#111111] active:translate-x-[1px] active:translate-y-[1px]"
        >
          <Plus className="h-4.5 w-4.5" strokeWidth={2.75} />
          <span>Create</span>
        </NavLink>

        <NavLink
          to="/dashboard"
          className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[6px] px-1 py-1 text-[10px] font-bold transition-colors ${
            isMyPlansActive
              ? 'bg-[#FFE58F] text-[#111111]'
              : 'text-[#3F3B37] hover:text-[#111111]'
          }`}
        >
          <div className="relative">
            <CalendarDays className="h-4.5 w-4.5" strokeWidth={2.25} />
            {pendingCount > 0 && (
              <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#111111] bg-[#D9452B] px-1 font-mono text-[9px] font-bold text-[#FFFFFF]">
                {pendingCount > 9 ? '9+' : pendingCount}
              </span>
            )}
          </div>
          <span>My Plans</span>
        </NavLink>

        <NavLink
          to={user || !isConfigured ? '/dashboard?tab=profile' : '/auth'}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[6px] px-1 py-1 text-[10px] font-bold transition-colors ${
            isProfileActive || location.pathname === '/auth'
              ? 'bg-[#FFE58F] text-[#111111]'
              : 'text-[#3F3B37] hover:text-[#111111]'
          }`}
        >
          <User className="h-4.5 w-4.5" strokeWidth={2.25} />
          <span>{user || !isConfigured ? 'Profile' : 'Sign In'}</span>
        </NavLink>
      </div>
    </nav>
  );
}
