import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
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
  fetchPeople,
  fetchPlans,
  type AgeDiscoveryFilter,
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
  const { user } = useAuth();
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
  const [hostFilterId, setHostFilterId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);
  const [selectedPerson, setSelectedPerson] = useState<HostProfileSummary | null>(null);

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
  }, [mode, category, search, cityArea, dateWindow, pricing, ageFilter, hostFilterId, user?.id]);

  useEffect(() => {
    const cleanup = loadData();
    return cleanup;
  }, [loadData, refreshTick]);

  const handleModeChange = (nextMode: DiscoveryTab) => {
    setMode(nextMode);
    if (nextMode === 'people-first') {
      setHostFilterId(null);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('mode', nextMode);
    setSearchParams(nextParams, { replace: true });
  };

  const handleCategoryChange = (nextCat: ApprovedCategory | 'all') => {
    setCategory(nextCat);
    const nextParams = new URLSearchParams(searchParams);
    if (nextCat === 'all') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', nextCat);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const clearAllFilters = () => {
    handleCategoryChange('all');
    setSearch('');
    setCityArea('');
    setDateWindow('all');
    setPricing('all');
    setAgeFilter('all');
    setHostFilterId(null);
  };

  const viewHostPlans = (hostId: string) => {
    setHostFilterId(hostId);
    handleModeChange('activity-first');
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
  if (hostFilterId) {
    activeChips.push({ label: 'Filtered by host', onClear: () => setHostFilterId(null) });
  }

  const visiblePlans = plans.filter((p) => !blockedIds.includes(p.host_id));
  const visiblePeople = people.filter((person) => !blockedIds.includes(person.id));

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      {/* Header + Segmented Discovery Toggle */}
      <div className="flex flex-col justify-between gap-6 border-b border-border pb-8 md:flex-row md:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-accent">
            Unified Discovery
          </p>
          <h1 className="mt-2 font-serif text-4xl tracking-tight text-ink sm:text-5xl">
            {mode === 'activity-first'
              ? 'Find an activity worth showing up for'
              : 'Find hosts & people with shared intent'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
            {mode === 'activity-first'
              ? 'Activity-first discovery by default. Every plan shows exact remaining capacity, approval mode, and transparent INR pricing.'
              : 'Optional People-first discovery. Browse active hosts and members by shared interests and neighborhood.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            aria-label="Refresh discovery list"
            title="Refresh"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-ink-muted transition-colors hover:text-ink"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-primary' : ''}`} />
          </button>

          <div
            role="tablist"
            aria-label="Discovery mode"
            className="inline-grid grid-cols-2 rounded-full border border-border bg-surface p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'activity-first'}
              onClick={() => handleModeChange('activity-first')}
              className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                mode === 'activity-first'
                  ? 'bg-card text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Compass className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              Activities
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'people-first'}
              onClick={() => handleModeChange('people-first')}
              className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                mode === 'people-first'
                  ? 'bg-card text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Users className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
              People & Hosts
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleCategoryChange('all')}
          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
            category === 'all'
              ? 'border-primary bg-primary text-primary-ink'
              : 'border-border bg-card text-ink hover:bg-surface'
          }`}
        >
          All Categories
        </button>

        {APPROVED_CATEGORY_LIST.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => handleCategoryChange(cat)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              category === cat
                ? 'border-primary bg-primary text-primary-ink'
                : 'border-border bg-card text-ink hover:bg-surface'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Tightened Responsive Filter Toolbar */}
      <div className="mt-4 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            strokeWidth={1.75}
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
            className="w-full rounded-xl border border-border bg-canvas py-2 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
          />
        </div>

        <div className="relative sm:col-span-2 lg:col-span-3">
          <MapPin
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={cityArea}
            onChange={(e) => setCityArea(e.target.value)}
            placeholder="City or area (e.g. Bandra, Powai)"
            aria-label="Filter by city or area"
            className="w-full rounded-xl border border-border bg-canvas py-2 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
          />
        </div>

        {mode === 'activity-first' && (
          <>
            <div className="lg:col-span-2">
              <select
                value={dateWindow}
                onChange={(e) => setDateWindow(e.target.value as DateWindowFilter)}
                aria-label="Filter by date"
                className="w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              >
                <option value="all">Any date</option>
                <option value="today">Today</option>
                <option value="this_week">This week</option>
                <option value="this_weekend">This weekend</option>
              </select>
            </div>

            <div className="lg:col-span-1.5 lg:col-span-2">
              <div className="grid grid-cols-3 rounded-xl border border-border bg-canvas p-0.5 text-xs">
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
                    className={`rounded-lg py-1.5 font-medium transition-colors ${
                      pricing === item.id
                        ? 'bg-primary text-primary-ink'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-1">
              <select
                value={ageFilter}
                onChange={(e) => setAgeFilter(e.target.value as AgeDiscoveryFilter)}
                aria-label="Filter by age criteria"
                className="w-full rounded-xl border border-border bg-canvas px-2.5 py-2 text-xs font-medium text-ink focus:border-primary focus:outline-none"
              >
                <option value="all">Age: Any</option>
                <option value="open_all_ages">All Ages</option>
                <option value="18+">18+ only</option>
                <option value="21+">21+ only</option>
              </select>
            </div>
          </>
        )}
      </div>

      {/* Active Filter Summary Chips */}
      {activeChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
            Active:
          </span>
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onClear}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:border-ink/30"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 text-ink-muted" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="ml-1 text-xs font-semibold text-accent hover:underline"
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
              className="overflow-hidden rounded-2xl border border-border bg-card p-5"
            >
              <div className="aspect-[16/10] animate-pulse rounded-xl bg-surface" />
              <div className="mt-4 h-4 w-28 animate-pulse rounded bg-surface" />
              <div className="mt-3 h-7 w-3/4 animate-pulse rounded bg-surface" />
              <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-surface" />
              <div className="mt-5 h-14 w-full animate-pulse rounded-xl bg-surface" />
            </div>
          ))}
        </div>
      ) : mode === 'activity-first' ? (
        visiblePlans.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-10 text-center">
            <p className="font-serif text-2xl text-ink">No matching plans found</p>
            <p className="mt-2 text-sm text-ink-muted">
              Try widening your category, area, or date filter—or host the first plan yourself.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={clearAllFilters}
                className="rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
              >
                Clear all filters
              </button>
              <Link
                to="/plans/new"
                className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-ink"
              >
                Host a plan
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visiblePlans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        )
      ) : visiblePeople.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-border bg-card p-10 text-center">
          <p className="font-serif text-2xl text-ink">No matching people found</p>
          <p className="mt-2 text-sm text-ink-muted">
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
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedPerson(person)}
                      className="flex items-center gap-3 text-left transition-opacity hover:opacity-80"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface font-mono text-sm font-semibold text-ink">
                        {initials}
                      </span>
                      <div>
                        <h2 className="font-serif text-2xl leading-tight text-ink hover:text-primary">
                          {name}
                        </h2>
                        {person.username && (
                          <p className="font-mono text-xs text-ink-muted">@{person.username}</p>
                        )}
                      </div>
                    </button>
                  </div>

                  {(person.city || person.area) && (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-ink-muted">
                      <MapPin className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                      {[person.area, person.city].filter(Boolean).join(', ')}
                    </p>
                  )}

                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                    {person.bio || 'Active PlanMate community member.'}
                  </p>

                  {person.interests.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {person.interests.map((interest) => (
                        <span
                          key={interest}
                          className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-ink"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                  <p className="font-mono text-xs text-ink-muted">
                    {person.hosted_count} Hosted • {person.attended_count} Attended
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setReportTarget({ id: person.id, name })}
                      aria-label={`Report or block ${name}`}
                      className="text-ink-muted transition-colors hover:text-accent"
                      title="Report / Block"
                    >
                      <Flag className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => viewHostPlans(person.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      Hosted plans
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>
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
