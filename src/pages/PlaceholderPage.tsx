import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Layers } from 'lucide-react';
import { APPROVED_CATEGORIES } from '../data/samplePlans';

interface PlaceholderPageProps {
  title: string;
  phase: string;
  description: string;
}

export function PlaceholderPage({ title, phase, description }: PlaceholderPageProps) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const category = searchParams.get('category');
  const mode = searchParams.get('mode');

  return (
    <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
        Back to home
      </Link>

      <div className="mt-6 rounded-2xl border border-border bg-card p-8 sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 font-mono text-xs text-ink-muted">
          <Layers className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
          <span>{phase} · Route Scaffold</span>
        </div>

        <h1 className="mt-4 font-serif text-4xl tracking-tight text-ink sm:text-5xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
          {description}
        </p>

        {(id || category || mode) && (
          <div className="mt-6 rounded-xl border border-border bg-surface/60 p-4 font-mono text-xs text-ink">
            {id && <p>planId: {id}</p>}
            {category && <p>category: {category}</p>}
            {mode && <p>discoveryMode: {mode}</p>}
          </div>
        )}

        {title === 'Discover Plans & People' && (
          <div className="mt-6 border-t border-border pt-6">
            <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
              Approved Categories
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {APPROVED_CATEGORIES.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/discover?category=${encodeURIComponent(cat.id)}`}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    category === cat.id
                      ? 'border-primary bg-primary text-primary-ink'
                      : 'border-border bg-canvas text-ink hover:bg-surface'
                  }`}
                >
                  {cat.id}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
