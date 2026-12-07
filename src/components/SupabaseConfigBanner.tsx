import { AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function SupabaseConfigBanner() {
  const { isConfigured, configError } = useAuth();

  if (isConfigured) return null;

  return (
    <div
      role="status"
      className="border-b border-border bg-surface px-4 py-2.5 text-xs text-ink-muted"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2 sm:px-2">
        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={1.75} />
        <span>
          <strong className="font-semibold text-ink">Local Preview Mode:</strong>{' '}
          {configError ?? 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable live auth & database.'}
        </span>
      </div>
    </div>
  );
}
