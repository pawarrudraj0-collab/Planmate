import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Compass, Flag, Loader2, MapPin, Search, Users } from 'lucide-react';
import { PlanCard } from '../components/PlanCard';
import { ReportModal } from '../components/ReportModal';
import { UserProfileModal } from '../components/UserProfileModal';
import { useAuth } from '../context/AuthContext';
import {
  fetchPeople,
  fetchPlans,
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
  const [hostFilterId, setHostFilterId] = useState<string | null>(null);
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
    }
    const urlCat = searchParams.get('category');
    if (urlCat && APPROVED_CATEGORY_LIST.includes(urlCat as ApprovedCategory)) {
      setCategory(urlCat as ApprovedCategory);
    }
  }, [searchParams]);

  useEffect(() => {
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
  }, [mode, category, search, cityArea, dateWindow, pricing, hostFilterId, user?.id]);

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

  const viewHostPlans = (hostId: string) => {
    setHostFilterId(hostId);
    handleModeChange('activity-first');
  };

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
              ? 'Activity-first discovery by default. Every plan shows exact remaining capacity, approval mode, and transparent ticket fees.'
              : 'Optional People-first discovery. Browse active hosts and members by shared interests and neighborhood.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Discovery mode"
          className="inline-grid grid-cols-2 rounded-full border border-border bg-surface p-1 self-start md:self-auto"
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

      {/* Search & Attribute Filters */}
      <div className="mt-5 grid gap-3 rounded-2xl border border-border bg-card p-4 md:grid-cols-12">
        <div className="relative md:col-span-5">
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

        <div className="relative md:col-span-3">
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
            <div className="md:col-span-2">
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

            <div className="md:col-span-2">
              <select
                value={pricing}
                onChange={(e) => setPricing(e.target.value as PricingFilter)}
                aria-label="Filter by pricing"
                className="w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              >
                <option value="all">Free & Paid</option>
                <option value="free">Free only</option>
                <option value="paid">Paid only</option>
              </select>
            </div>
          </>
        )}
      </div>

      {hostFilterId && mode === 'activity-first' && (
        <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-surface/70 px-4 py-2.5 text-xs">
          <span className="text-ink-muted">
            Filtering plans by selected host (<span className="font-mono text-ink">{hostFilterId}</span>)
          </span>
          <button
            type="button"
            onClick={() => setHostFilterId(null)}
            className="font-semibold text-primary hover:underline"
          >
            Clear host filter
          </button>
        </div>
      )}

      {/* Results Area */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-ink-muted">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
          Loading {mode === 'activity-first' ? 'plans' : 'people'}...
        </div>
      ) : mode === 'activity-first' ? (
        plans.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-10 text-center">
            <p className="font-serif text-2xl text-ink">No matching plans found</p>
            <p className="mt-2 text-sm text-ink-muted">
              Try widening your category, area, or date filter—or host the first plan yourself.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  handleCategoryChange('all');
                  setSearch('');
                  setCityArea('');
                  setDateWindow('all');
                  setPricing('all');
                  setHostFilterId(null);
                }}
                className="rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
              >
                Reset filters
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
            {plans
              .filter((p) => !blockedIds.includes(p.host_id))
              .map((plan) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
          </div>
        )
      ) : people.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-border bg-card p-10 text-center">
          <p className="font-serif text-2xl text-ink">No matching people found</p>
          <p className="mt-2 text-sm text-ink-muted">
            Adjust your interest category or city/area search to discover more hosts and members.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {people
            .filter((person) => !blockedIds.includes(person.id))
            .map((person) => {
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
