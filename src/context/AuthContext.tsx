import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { validateUsername } from '../lib/geocoding';
import { isSupabaseConfigured, supabase, supabaseConfigError } from '../lib/supabase';
import {
  blockUserAccount,
  fetchBlockedUsers,
  unblockUserAccount,
} from '../services/blockService';
import type { ApprovedCategory, Profile, ProfilePrompt } from '../types/planmate';

export interface ProfileUpdatePayload {
  full_name: string;
  username: string;
  bio: string;
  interests: ApprovedCategory[];
  city: string;
  area: string;
  avatar_url?: string | null;
  banner_url?: string | null;
  preset_banner?: string | null;
  date_of_birth?: string | null;
  occupation_or_college?: string | null;
  instagram_handle?: string | null;
  linkedin_url?: string | null;
  twitter_handle?: string | null;
  website_url?: string | null;
  languages?: string[];
  prompts?: ProfilePrompt[];
  latitude?: number | null;
  longitude?: number | null;
}

interface AuthResult {
  error: string | null;
  needsOnboarding?: boolean;
  requiresEmailConfirmation?: boolean;
  email?: string;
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
  blockedUserIds: string[];
  isUserBlocked: (targetUserId?: string | null) => boolean;
  blockHost: (targetUserId: string) => Promise<{ error: string | null }>;
  unblockHost: (targetUserId: string) => Promise<{ error: string | null }>;
  refreshBlockedUsers: () => Promise<void>;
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

function formatAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Double-check your credentials, confirm your email if you just signed up, or switch to Sign Up.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Switch to the Sign In tab to log in.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address is not confirmed yet. Check your inbox for the confirmation link.';
  }
  if (lower.includes('unsupported provider') || lower.includes('provider is not enabled')) {
    return 'Google OAuth is not enabled yet. Enable Google in Supabase Authentication → Providers → Google and add your Supabase callback URL.';
  }
  return rawMessage;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const refreshBlockedUsers = useCallback(async () => {
    const uid = user?.id ?? (!isSupabaseConfigured ? 'preview-user' : null);
    if (!uid) {
      setBlockedUserIds([]);
      return;
    }
    const rows = await fetchBlockedUsers(uid);
    setBlockedUserIds(rows.map((r) => r.blocked_id));
  }, [user?.id]);

  useEffect(() => {
    void refreshBlockedUsers();
  }, [refreshBlockedUsers]);

  const isUserBlocked = useCallback(
    (targetUserId?: string | null) =>
      Boolean(targetUserId && blockedUserIds.includes(targetUserId)),
    [blockedUserIds]
  );

  const blockHost = useCallback(
    async (targetUserId: string) => {
      const uid = user?.id ?? (!isSupabaseConfigured ? 'preview-user' : null);
      if (!uid) return { error: 'Please sign in to block a host.' };
      const res = await blockUserAccount(uid, targetUserId);
      if (!res.error) {
        setBlockedUserIds((prev) =>
          prev.includes(targetUserId) ? prev : [...prev, targetUserId]
        );
      }
      return res;
    },
    [user?.id]
  );

  const unblockHost = useCallback(
    async (targetUserId: string) => {
      const uid = user?.id ?? (!isSupabaseConfigured ? 'preview-user' : null);
      if (!uid) return { error: 'Please sign in to unblock a host.' };
      const res = await unblockUserAccount(uid, targetUserId);
      if (!res.error) {
        setBlockedUserIds((prev) => prev.filter((id) => id !== targetUserId));
      }
      return res;
    },
    [user?.id]
  );

  const fetchOrCreateProfile = useCallback(async (authUser: User): Promise<Profile | null> => {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      if (!error && data) {
        const typed = data as Profile;
        setProfile(typed);
        return typed;
      }

      // Fallback: if handle_new_user() trigger hasn't created the profile row yet, upsert it cleanly
      const metaName =
        (authUser.user_metadata?.full_name as string | undefined) ||
        (authUser.user_metadata?.name as string | undefined) ||
        '';
      const metaAvatar =
        (authUser.user_metadata?.avatar_url as string | undefined) || null;

      const { data: created, error: upsertError } = await supabase
        .from('profiles')
        .upsert(
          {
            id: authUser.id,
            full_name: metaName.trim(),
            username: null,
            avatar_url: metaAvatar,
          },
          { onConflict: 'id' }
        )
        .select()
        .maybeSingle();

      if (!upsertError && created) {
        const typedCreated = created as Profile;
        setProfile(typedCreated);
        return typedCreated;
      }

      return null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    const safetyTimer = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 5000);

    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        const currentSession = data.session ?? null;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        if (currentSession?.user) {
          await fetchOrCreateProfile(currentSession.user);
        }
      } catch {
        // Never block the app on session initialization error
      } finally {
        window.clearTimeout(safetyTimer);
        if (active) setLoading(false);
      }
    })();

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!active) return;
      try {
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        if (nextSession?.user) {
          await fetchOrCreateProfile(nextSession.user);
        } else {
          setProfile(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      listener.subscription.unsubscribe();
    };
  }, [fetchOrCreateProfile]);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!user) return null;
    return fetchOrCreateProfile(user);
  }, [fetchOrCreateProfile, user]);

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
      return { error: formatAuthError(error.message) };
    }

    const loadedProfile = data.user ? await fetchOrCreateProfile(data.user) : null;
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

    const cleanEmail = email.trim();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: fullName?.trim() || '',
        },
      },
    });

    if (error) {
      return { error: formatAuthError(error.message) };
    }

    // If email confirmation is enabled in Supabase, user is created with session === null
    if (data.user && !data.session) {
      return {
        error: null,
        requiresEmailConfirmation: true,
        email: cleanEmail,
        needsOnboarding: true,
      };
    }

    const loadedProfile = data.user ? await fetchOrCreateProfile(data.user) : null;
    return {
      error: null,
      requiresEmailConfirmation: false,
      needsOnboarding: !computeIsOnboarded(loadedProfile),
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
      return { error: formatAuthError(error.message) };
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

    const trimmedUsername = payload.username.trim();
    if (trimmedUsername) {
      const usernameErr = validateUsername(trimmedUsername);
      if (usernameErr) {
        return { error: usernameErr };
      }
    }

    const coreFields = {
      id: user.id,
      full_name: payload.full_name.trim(),
      username: trimmedUsername || null,
      avatar_url: payload.avatar_url !== undefined ? payload.avatar_url : profile?.avatar_url ?? null,
      bio: payload.bio.trim() || null,
      interests: payload.interests,
      city: payload.city.trim(),
      area: payload.area.trim() || null,
    };

    const v2Fields = {
      ...coreFields,
      date_of_birth: payload.date_of_birth?.trim() || null,
      occupation_or_college: payload.occupation_or_college?.trim() || null,
      instagram_handle: payload.instagram_handle?.trim().replace(/^@/, '') || null,
      linkedin_url: payload.linkedin_url?.trim() || null,
      languages: payload.languages ?? [],
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
    };

    const v3Fields = {
      ...v2Fields,
      banner_url: payload.banner_url !== undefined ? payload.banner_url : profile?.banner_url ?? null,
      preset_banner:
        payload.preset_banner !== undefined ? payload.preset_banner : profile?.preset_banner ?? null,
      twitter_handle: payload.twitter_handle?.trim().replace(/^@/, '') || null,
      website_url: payload.website_url?.trim() || null,
      prompts: payload.prompts ?? [],
    };

    let { data, error } = await supabase
      .from('profiles')
      .upsert(v3Fields, { onConflict: 'id' })
      .select()
      .single();

    // Graceful fallback if 010 hasn't been applied yet
    if (error && error.message.toLowerCase().includes('schema cache')) {
      const v2Retry = await supabase
        .from('profiles')
        .upsert(v2Fields, { onConflict: 'id' })
        .select()
        .single();
      data = v2Retry.data;
      error = v2Retry.error;
    }

    // Graceful fallback if 006 hasn't been applied to Supabase yet
    if (error && error.message.toLowerCase().includes('schema cache')) {
      const retry = await supabase
        .from('profiles')
        .upsert(coreFields, { onConflict: 'id' })
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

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
        blockedUserIds,
        isUserBlocked,
        blockHost,
        unblockHost,
        refreshBlockedUsers,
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
