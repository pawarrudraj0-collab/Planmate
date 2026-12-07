import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

function validateSupabaseEnv(
  url: string | undefined,
  anonKey: string | undefined
): { valid: boolean; error: string | null } {
  const trimmedUrl = url?.trim();
  const trimmedKey = anonKey?.trim();

  if (!trimmedUrl || !trimmedKey) {
    return {
      valid: false,
      error:
        'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured. Running in local preview mode.',
    };
  }

  try {
    const parsed = new URL(trimmedUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        error: 'VITE_SUPABASE_URL must be a valid HTTP or HTTPS URL.',
      };
    }
  } catch {
    return {
      valid: false,
      error: 'VITE_SUPABASE_URL is not a valid URL.',
    };
  }

  return { valid: true, error: null };
}

const validation = validateSupabaseEnv(rawUrl, rawAnonKey);

export const isSupabaseConfigured: boolean = validation.valid;
export const supabaseConfigError: string | null = validation.error;

export const supabase: SupabaseClient | null =
  validation.valid && rawUrl && rawAnonKey
    ? createClient(rawUrl.trim(), rawAnonKey.trim(), {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;
