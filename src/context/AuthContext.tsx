import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase, supabaseConfigError } from '../lib/supabase';
import type { ApprovedCategory, Profile } from '../types/planmate';

export interface ProfileUpdatePayload {
  full_name: string;
  username: string;
  bio: string;
  interests: ApprovedCategory[];
  city: string;
  area: string;
}

interface AuthResult {
  error: string | null;
  needsOnboarding?: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isConfigured: boolean;
  configError: string | null;
  isOnboarded: boolean;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signUpWithEmail: (email: string, password: string, fullName?: string) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<Profile | null>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function computeIsOnboarded(profile: Profile | null): boolean {
  if (!profile) return false;
  return Boolean(
    profile.full_name?.trim() &&
      profile.city?.trim() &&
      profile.area?.trim() &&
      Array.isArray(profile.interests) &&
      profile.interests.length > 0
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const fetchProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      return null;
    }
    const typed = (data as Profile | null) ?? null;
    setProfile(typed);
    return typed;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const currentSession = data.session ?? null;
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      if (currentSession?.user) {
        await fetchProfile(currentSession.user.id);
      }
      if (active) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        await fetchProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!user) return null;
    return fetchProfile(user.id);
  }, [fetchProfile, user]);

  const signInWithEmail = async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) {
      return {
        error: supabaseConfigError ?? 'Supabase is not configured. Add your .env credentials first.',
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      return { error: error.message };
    }

    const loadedProfile = data.user ? await fetchProfile(data.user.id) : null;
    return {
      error: null,
      needsOnboarding: !computeIsOnboarded(loadedProfile),
    };
  };

  const signUpWithEmail = async (
    email: string,
    password: string,
    fullName?: string
  ): Promise<AuthResult> => {
    if (!supabase) {
      return {
        error: supabaseConfigError ?? 'Supabase is not configured. Add your .env credentials first.',
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName?.trim() || '',
        },
      },
    });

    if (error) {
      return { error: error.message };
    }

    if (data.user) {
      await fetchProfile(data.user.id);
    }

    return {
      error: null,
      needsOnboarding: true,
    };
  };

  const signInWithGoogle = async (): Promise<AuthResult> => {
    if (!supabase) {
      return {
        error: supabaseConfigError ?? 'Supabase is not configured. Add your .env credentials first.',
      };
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/onboarding`,
      },
    });

    if (error) {
      return { error: error.message };
    }

    return { error: null };
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
  };

  const updateProfile = async (payload: ProfileUpdatePayload): Promise<AuthResult> => {
    if (!supabase || !user) {
      return {
        error: !supabase
          ? supabaseConfigError ?? 'Supabase is not configured.'
          : 'You must be signed in to update your profile.',
      };
    }

    const cleanUsername = payload.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          full_name: payload.full_name.trim(),
          username: cleanUsername || null,
          bio: payload.bio.trim() || null,
          interests: payload.interests,
          city: payload.city.trim(),
          area: payload.area.trim() || null,
        },
        { onConflict: 'id' }
      )
      .select()
      .single();

    if (error) {
      return { error: error.message };
    }

    setProfile(data as Profile);
    return { error: null };
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        isConfigured: isSupabaseConfigured,
        configError: supabaseConfigError,
        isOnboarded: computeIsOnboarded(profile),
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        signOut,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
