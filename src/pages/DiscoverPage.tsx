import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Compass,
  Flag,
  MapPin,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { PlanCard } from '../components/PlanCard';
import { ReportModal } from '../components/ReportModal';
import { UserProfileModal } from '../components/UserProfileModal';
import { useAuth } from '../context/AuthContext';
import {
  fetchDashboardData,
  fetchPeople,
  fetchPlans,
  type AgeDiscoveryFilter,
  type DashboardPlanItem,
  type DateWindowFilter,
  type HostProfileSummary,
  type PlanWithMeta,
  type PricingFilter,
} from '../services/plansService';
import { fetchBlockedUserIds } from '../services/safetyService';
import {
  APPROVED_CATEGORY_LIST,
  type ApprovedCategory,
  type Profile,
} from '../types/planmate';

type DiscoveryTab = 'activity-first' | 'people-first';

export function DiscoverPage() {
  const { user, blockedUserIds } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialMode: DiscoveryTab =
    searchParams.get('mode') === 'people-first' ? 'people-first' : 'activity-first';
  const paramCategory = searchParams.get('category');
  const initialCategory: ApprovedCategory | 'all' = APPROVED_CATEGORY_LIST.includes(
    paramCategory as ApprovedCategory
  )
    ? (paramCategory as ApprovedCategory)
    : 'all';

  const [mode, setMode] = useState<DiscoveryTab>(initialMode);
  const [category, setCategory] = useState<ApprovedCategory | 'all'>(initialCategory);
  const [search, setSearch] = useState('');
  const [cityArea, setCityArea] = useState('');
  const [dateWindow, setDateWindow] = useState<DateWindowFilter>('all');
  const [pricing, setPricing] = useState<PricingFilter>('all');
  const [ageFilter, setAgeFilter] = useState<AgeDiscoveryFilter>('all');
  const [includeClosed, setIncludeClosed] = useState(false);
  const [hostFilterId, setHostFilterId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);
  const [selectedPerson, setSelectedPerson] = useState<HostProfileSummary | null>(null);

  const [activeCommitments, setActiveCommitments] = useState<DashboardPlanItem[]>([]);
  const [plans, setPlans] = useState<PlanWithMeta[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const urlMode = searchParams.get('mode');
    if (urlMode === 'people-first') {
      setMode('people-first');
    } else if (urlMode === 'activity-first') {
      setMode('activity-first');
    }
    const urlCat = searchParams.get('category');
    if (urlCat && APPROVED_CATEGORY_LIST.includes(urlCat as ApprovedCategory)) {
      setCategory(urlCat as ApprovedCategory);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!user?.id) {
      setActiveCommitments([]);
      return;
    }

    let active = true;
    fetchDashboardData(user.id).then((dash) => {
      if (!active) return;
      const committed = dash.upcomingAndActive.filter(
        (item) => item.userRole === 'host' || item.userStatus === 'confirmed'
      );
      setActiveCommitments(committed);
    });

    return () => {
      active = false;
    };
  }, [user?.id, refreshTick]);

  const attendingPlanIds = useMemo(() => {
    const ids = new Set<string>();
    activeCommitments.forEach((item) => {
      if (item.userRole === 'guest' && item.userStatus === 'confirmed') {
        ids.add(item.plan.id);
      }
    });
    return ids;
  }, [activeCommitments]);

  const loadData = useCallback(() => {
    let active = true;
    setLoading(true);

    fetchBlockedUserIds(user?.id ?? null).then((blocked) => {
      if (!active) return;
      setBlockedIds(blocked);
    });

    if (mode === 'activity-first') {
      fetchPlans({
        category,
        search,
        cityArea,
        dateWindow,
        pricing,
        ageFilter,
        includeClosed,
        hostId: hostFilterId ?? undefined,
      }).then((result) => {
        if (!active) return;
        setPlans(result);
        setLoading(false);
      });
    } else {
      fetchPeople({
        category,
        cityArea,
        search,
      }).then((result) => {
        if (!active) return;
        setPeople(result);
        setLoading(false);
      });
    }

    return () => {
      active = false;
    };
  }, [mode, category, search, cityArea, dateWindow, pricing, ageFilter, includeClosed, hostFilterId, user?.id]);

  useEffect(() => {
    const cleanup = loadData();
    return cleanup;
  }, [loadData, refreshTick]);

  const handleModeChange = (next: DiscoveryTab) => {
    setMode(next);
    const params = new URLSearchParams(searchParams);
    params.set('mode', next);
    setSearchParams(params, { replace: true });
  };

  const handleCategoryChange = (next: ApprovedCategory | 'all') => {
    setCategory(next);
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('category');
    } else {
      params.set('category', next);
    }
    setSearchParams(params, { replace: true });
  };

  const viewHostPlans = (hostId: string) => {
    setHostFilterId(hostId);
    handleModeChange('activity-first');
  };

  const clearAllFilters = () => {
    setCategory('all');
    setSearch('');
    setCityArea('');
    setDateWindow('all');
    setPricing('all');
    setAgeFilter('all');
    setIncludeClosed(false);
    setHostFilterId(null);
    const params = new URLSearchParams(searchParams);
    params.delete('category');
    setSearchParams(params, { replace: true });
  };

  const activeChips: Array<{ label: string; onClear: () => void }> = [];
  if (category !== 'all') {
    activeChips.push({ label: category, onClear: () => handleCategoryChange('all') });
  }
  if (search.trim()) {
    activeChips.push({ label: `Search: "${search.trim()}"`, onClear: () => setSearch('') });
  }
  if (cityArea.trim()) {
    activeChips.push({ label: `Area: ${cityArea.trim()}`, onClear: () => setCityArea('') });
  }
  if (mode === 'activity-first' && dateWindow !== 'all') {
    activeChips.push({
      label: `Date: ${dateWindow.replace(/_/g, ' ')}`,
      onClear: () => setDateWindow('all'),
    });
  }
  if (mode === 'activity-first' && pricing !== 'all') {
    activeChips.push({
      label: pricing === 'free' ? 'Free only' : 'Paid only',
      onClear: () => setPricing('all'),
    });
  }
  if (mode === 'activity-first' && ageFilter !== 'all') {
    activeChips.push({
      label: ageFilter === 'open_all_ages' ? 'All Ages' : `Age: ${ageFilter}`,
      onClear: () => setAgeFilter('all'),
    });
  }
  if (mode === 'activity-first' && includeClosed) {
    activeChips.push({
      label: 'Showing past / closed',
      onClear: () => setIncludeClosed(false),
    });
  }
  if (hostFilterId) {
    activeChips.push({ label: 'Filtered by host', onClear: () => setHostFilterId(null) });
  }

  const allBlockedIds = useMemo(
    () => Array.from(new Set([...blockedIds, ...blockedUserIds])),
    [blockedIds, blockedUserIds]
  );

  const visiblePlans = plans.filter((p) => !allBlockedIds.includes(p.host_id));
  const visiblePeople = people.filter((person) => !allBlockedIds.includes(person.id));

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-10 sm:px-8 md:py-14">
      {/* Header + Segmented Discovery Toggle */}
      <div className="flex flex-col justify-between gap-6 border-b-2 border-[#111111] pb-8 md:flex-row md:items-end">
        <div>
          <span className="inline-block rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#111111] shadow-[3px_3px_0px_#111111]">
            UNIFIED DISCOVERY
          </span>
          <h1 className="mt-4 text-[clamp(2rem,4.5vw,3.25rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#111111]">
            {mode === 'activity-first'
              ? 'Find an activity worth showing up for.'
              : 'Find hosts & people with shared intent.'}
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm font-medium leading-relaxed text-[#3F3B37] sm:text-base">
            {mode === 'activity-first'
              ? 'Activity-first discovery by default. Every plan shows exact remaining spots, approval rules, and transparent INR pricing.'
              : 'Optional People-first discovery. Browse active hosts and members by shared interests and neighborhood.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            aria-label="Refresh discovery list"
            title="Refresh"
            className="brutal-btn inline-flex h-10 w-10 items-center justify-center rounded-[6px] bg-[#FFFFFF] text-[#111111]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#D9452B]' : ''}`} />
          </button>

          <div
            role="tablist"
            aria-label="Discovery mode"
            className="inline-grid grid-cols-2 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-1 shadow-[3px_3px_0px_#111111]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'activity-first'}
              onClick={() => handleModeChange('activity-first')}
              className={`inline-flex items-center justify-center gap-2 rounded-[5px] px-4 py-2 text-xs font-bold transition-colors ${
                mode === 'activity-first'
                  ? 'border border-[#111111] bg-[#FFE58F] text-[#111111]'
                  : 'text-[#3F3B37] hover:text-[#111111]'
              }`}
            >
              <Compass className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
              Activities
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'people-first'}
              onClick={() => handleModeChange('people-first')}
              className={`inline-flex items-center justify-center gap-2 rounded-[5px] px-4 py-2 text-xs font-bold transition-colors ${
                mode === 'people-first'
                  ? 'border border-[#111111] bg-[#FFE58F] text-[#111111]'
                  : 'text-[#3F3B37] hover:text-[#111111]'
              }`}
            >
              <Users className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
              People &amp; Hosts
            </button>
          </div>
        </div>
      </div>

      {/* Active Commitments Spotlight ("YOUR ACTIVE PLANS") */}
      {user && activeCommitments.length > 0 && (
        <div className="mt-7 rounded-[8px] border-2 border-[#111111] bg-[#153E35] p-4 text-[#FAF7EE] shadow-[5px_5px_0px_#111111] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFE58F]">
              YOUR ACTIVE PLANS ({activeCommitments.length})
            </span>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#FAF7EE] underline-offset-4 hover:text-[#FFE58F] hover:underline"
            >
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} />
            </Link>
          </div>

          <div className="mt-3 flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {activeCommitments.map((item) => {
              const isHost = item.userRole === 'host';
              const dateLabel = new Date(item.plan.starts_at).toLocaleDateString('en-IN', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              });

              return (
                <Link
                  key={item.plan.id}
                  to={`/plans/${item.plan.id}`}
                  className="snap-start flex w-[265px] shrink-0 flex-col justify-between rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] p-3.5 text-[#111111] shadow-[3px_3px_0px_#111111] transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 sm:w-[290px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-[4px] border border-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                        isHost
                          ? 'bg-[#FFE58F] text-[#111111]'
                          : 'bg-[#153E35] text-[#FAF7EE]'
                      }`}
                    >
                      {isHost ? 'HOSTING' : 'ATTENDING'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#3F3B37]">
                      <Calendar className="h-3 w-3 text-[#D9452B]" strokeWidth={2.25} />
                      {dateLabel}
                    </span>
                  </div>

                  <p className="mt-2 truncate text-sm font-extrabold text-[#111111]">
                    {item.plan.title}
                  </p>
                  <p className="mt-1 truncate text-xs font-medium text-[#3F3B37]">
                    {item.plan.location_name}
                    {item.plan.area ? ` · ${item.plan.area}` : ''}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Category Filter Pills (Mobile Horizontal Snap Track, Wrapped on >=980px) */}
      <div className="mt-6 flex flex-nowrap snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[980px]:flex-wrap min-[980px]:overflow-visible min-[980px]:pb-0">
        <button
          type="button"
          onClick={() => handleCategoryChange('all')}
          className={`snap-start min-h-[44px] shrink-0 whitespace-nowrap rounded-[6px] border-2 border-[#111111] px-3.5 py-1.5 text-xs font-bold transition-all duration-150 sm:min-h-0 ${
            category === 'all'
              ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
              : 'bg-[#FFFFFF] text-[#111111] hover:bg-[#FFE58F]'
          }`}
        >
          All Categories
        </button>

        {APPROVED_CATEGORY_LIST.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => handleCategoryChange(cat)}
            className={`snap-start min-h-[44px] shrink-0 whitespace-nowrap rounded-[6px] border-2 border-[#111111] px-3.5 py-1.5 text-xs font-bold transition-all duration-150 sm:min-h-0 ${
              category === cat
                ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
                : 'bg-[#FFFFFF] text-[#111111] hover:bg-[#FFE58F]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Responsive Filter Toolbar (Balanced Desktop Grid Prevents Wrapping on Age: Any) */}
      <div
        className={`mt-4 grid grid-cols-1 gap-3 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-4 shadow-[4px_4px_0px_#111111] sm:grid-cols-2 ${
          mode === 'activity-first'
            ? 'lg:grid-cols-[1.5fr_1.15fr_auto_auto_auto]'
            : 'lg:grid-cols-[1.4fr_1fr]'
        }`}
      >
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3F3B37]"
            strokeWidth={2.25}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              mode === 'activity-first'
                ? 'Search plans, venues, or hosts...'
                : 'Search people by name, @username, or bio...'
            }
            aria-label="Search"
            className="w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] py-2 pl-10 pr-3.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/70 focus:bg-[#FFFFFF] focus:outline-none"
          />
        </div>

        <div className="relative sm:col-span-2 lg:col-span-1">
          <MapPin
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D9452B]"
            strokeWidth={2.25}
          />
          <input
            type="text"
            value={cityArea}
            onChange={(e) => setCityArea(e.target.value)}
            placeholder="City or area (e.g. Bandra, Powai)"
            aria-label="Filter by city or area"
            className="w-full rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] py-2 pl-10 pr-3.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/70 focus:bg-[#FFFFFF] focus:outline-none"
          />
        </div>

        {mode === 'activity-first' && (
          <>
            <div className="min-w-[132px]">
              <select
                value={dateWindow}
                onChange={(e) => setDateWindow(e.target.value as DateWindowFilter)}
                aria-label="Filter by date"
                className="h-full w-full whitespace-nowrap rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3 py-2 text-xs font-bold text-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
              >
                <option value="all">Any date</option>
                <option value="today">Today</option>
                <option value="this_week">This week</option>
                <option value="this_weekend">This weekend</option>
              </select>
            </div>

            <div className="min-w-[164px] shrink-0">
              <div className="grid h-full grid-cols-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-0.5 text-xs">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'free', label: 'Free' },
                    { id: 'paid', label: 'Paid' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPricing(item.id)}
                    className={`rounded-[4px] px-2.5 py-1.5 font-bold transition-colors ${
                      pricing === item.id
                        ? 'border border-[#111111] bg-[#153E35] text-[#FAF7EE]'
                        : 'text-[#3F3B37] hover:text-[#111111]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-w-[124px] shrink-0 sm:col-span-2 lg:col-span-1">
              <select
                value={ageFilter}
                onChange={(e) => setAgeFilter(e.target.value as AgeDiscoveryFilter)}
                aria-label="Filter by age criteria"
                className="h-full w-full min-w-[124px] shrink-0 whitespace-nowrap rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3 py-2 text-xs font-bold text-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
              >
                <option value="all">Age: Any</option>
                <option value="open_all_ages">All Ages</option>
                <option value="18+">18+ only</option>
                <option value="21+">21+ only</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3 py-2 text-xs font-bold text-[#111111]">
              <input
                type="checkbox"
                checked={includeClosed}
                onChange={(e) => setIncludeClosed(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#153E35]"
              />
              Show past / closed
            </label>
          </>
        )}
      </div>

      {/* Active Filter Summary Chips */}
      {activeChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
            Active:
          </span>
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onClear}
              className="inline-flex items-center gap-1.5 rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2.5 py-1 text-xs font-bold text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5 text-[#111111]" strokeWidth={2.5} />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="brutal-btn ml-1 rounded-[6px] bg-[#FFFFFF] px-3 py-1 font-mono text-xs font-bold text-[#D9452B]"
          >
            Clear all filters
          </button>
        </div>
      )}

      {/* Results Area */}
      {loading ? (
        <div
          aria-label="Loading discovery results"
          className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111]"
            >
              <div className="aspect-[16/10] animate-pulse rounded-[6px] border-2 border-[#111111] bg-[#FFE58F]/60" />
              <div className="mt-4 h-4 w-28 animate-pulse rounded bg-[#FFE58F]/60" />
              <div className="mt-3 h-7 w-3/4 animate-pulse rounded bg-[#FFE58F]/60" />
              <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-[#FFE58F]/60" />
              <div className="mt-5 h-12 w-full animate-pulse rounded bg-[#FFE58F]/60" />
            </div>
          ))}
        </div>
      ) : mode === 'activity-first' ? (
        visiblePlans.length === 0 ? (
          <div className="mt-8 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-10 text-center shadow-[5px_5px_0px_#111111]">
            <p className="text-2xl font-extrabold tracking-tight text-[#111111]">
              No matching plans found
            </p>
            <p className="mt-2 text-sm font-medium text-[#3F3B37]">
              Try widening your category, area, or date filter—or host the first plan yourself.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={clearAllFilters}
                className="brutal-btn rounded-[6px] bg-[#FAF7EE] px-4 py-2 text-xs font-bold text-[#111111]"
              >
                Clear all filters
              </button>
              <Link
                to="/plans/new"
                className="brutal-btn rounded-[6px] bg-[#D9452B] px-5 py-2 text-xs font-bold text-[#FFFFFF]"
              >
                Host a plan
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visiblePlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                isAttending={attendingPlanIds.has(plan.id)}
              />
            ))}
          </div>
        )
      ) : visiblePeople.length === 0 ? (
        <div className="mt-8 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-10 text-center shadow-[5px_5px_0px_#111111]">
          <p className="text-2xl font-extrabold tracking-tight text-[#111111]">
            No matching people found
          </p>
          <p className="mt-2 text-sm font-medium text-[#3F3B37]">
            Adjust your interest category or city/area search to discover more hosts and members.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visiblePeople.map((person) => {
            const name = person.full_name?.trim() || 'PlanMate Member';
            const initials = name
              .split(/\s+/)
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <article
                key={person.id}
                style={{ transitionTimingFunction: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }}
                className="flex flex-col justify-between rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[4px_4px_0px_#111111] transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_#111111]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedPerson(person)}
                      className="group flex items-center gap-3 text-left"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] font-mono text-sm font-bold text-[#111111] shadow-[2px_2px_0px_#111111]">
                        {initials}
                      </span>
                      <div>
                        <h2 className="text-xl font-extrabold leading-tight tracking-tight text-[#111111] group-hover:text-[#D9452B]">
                          {name}
                        </h2>
                        {person.username && (
                          <p className="font-mono text-xs font-semibold text-[#3F3B37]">
                            @{person.username}
                          </p>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportTarget({ id: person.id, name })}
                      aria-label={`Report or block ${name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-[#111111] bg-[#FAF7EE] text-[#3F3B37] transition-colors hover:bg-[#FFE58F] hover:text-[#D9452B]"
                      title="Report / Block"
                    >
                      <Flag className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>

                  {(person.city || person.area) && (
                    <p className="mt-3.5 inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#3F3B37]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
                      {[person.area, person.city].filter(Boolean).join(', ')}
                    </p>
                  )}

                  <p className="mt-3 text-sm leading-relaxed text-[#3F3B37]">
                    {person.bio || 'Active PlanMate community member.'}
                  </p>

                  {person.interests.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {person.interests.map((interest) => (
                        <span
                          key={interest}
                          className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111]"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t-2 border-[#111111] pt-4">
                  <span className="rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111]">
                    {person.hosted_count} Hosted • {person.attended_count} Attended
                  </span>

                  <button
                    type="button"
                    onClick={() => viewHostPlans(person.id)}
                    className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#153E35] px-3 py-1.5 font-mono text-xs font-bold text-[#FAF7EE]"
                  >
                    Hosted plans
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {reportTarget && (
        <ReportModal
          isOpen={Boolean(reportTarget)}
          onClose={() => setReportTarget(null)}
          reporterId={user?.id ?? 'preview-user'}
          targetUserId={reportTarget.id}
          targetUserName={reportTarget.name}
          onBlockedOrReported={() => {
            fetchBlockedUserIds(user?.id ?? null).then(setBlockedIds);
          }}
        />
      )}

      <UserProfileModal
        profile={selectedPerson}
        onClose={() => setSelectedPerson(null)}
        onViewHostedPlans={(uid) => viewHostPlans(uid)}
      />
    </section>
  );
}
