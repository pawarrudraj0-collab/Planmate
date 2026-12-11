import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Profile } from '../types/planmate';

const MAX_TARGET_BYTES = 380 * 1024;

export const PRESET_BANNERS = [
  { id: 'grid', label: 'Mustard Grid', bg: '#FFE58F' },
  { id: 'botanical', label: 'Botanical Emerald', bg: '#153E35' },
  { id: 'stripes', label: 'Terracotta Stripes', bg: '#D9452B' },
  { id: 'dots', label: 'Alabaster Dots', bg: '#FAF7EE' },
] as const;

export const ICEBREAKER_QUESTIONS = [
  'My ideal weekend plan looks like...',
  'Always down to talk about...',
  'Two truths and a vibe about me...',
  'Best spot in the city I can take people to...',
  'Currently learning or training for...',
] as const;

async function compressImageUnder400Kb(
  file: File,
  maxWidth: number,
  maxHeight: number
): Promise<Blob> {
  if (typeof document === 'undefined') {
    return file;
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = imageUrl;
    });

    const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.86;
    let blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality)
    );

    while (blob && blob.size > MAX_TARGET_BYTES && quality > 0.42) {
      quality -= 0.12;
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    }

    if (blob && blob.size <= MAX_TARGET_BYTES) {
      return blob;
    }

    const jpegFallback = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.72)
    );
    return jpegFallback ?? file;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function uploadProfileImage(
  userId: string,
  kind: 'avatar' | 'banner',
  file: File
): Promise<{ publicUrl: string | null; error: string | null }> {
  if (!file.type.startsWith('image/')) {
    return { publicUrl: null, error: 'Please select a valid image file (PNG, JPG, or WebP).' };
  }

  const maxW = kind === 'avatar' ? 512 : 1200;
  const maxH = kind === 'avatar' ? 512 : 480;
  const compressed = await compressImageUnder400Kb(file, maxW, maxH);

  if (!isSupabaseConfigured || !supabase) {
    // Local Preview Mode: encode a tiny preview data URL from compressed blob
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(compressed);
    });
    return { publicUrl: dataUrl || null, error: null };
  }

  const ext = compressed.type === 'image/jpeg' ? 'jpg' : 'webp';
  const filePath = `${userId}/${kind}-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('profile-media')
    .upload(filePath, compressed, {
      cacheControl: '3600',
      upsert: true,
      contentType: compressed.type || 'image/webp',
    });

  if (uploadError) {
    return { publicUrl: null, error: uploadError.message };
  }

  const { data } = supabase.storage.from('profile-media').getPublicUrl(filePath);
  return { publicUrl: data.publicUrl, error: null };
}

export async function fetchPublicProfileById(userId: string): Promise<Profile | null> {
  if (!userId || userId === 'unknown') return null;

  if (!isSupabaseConfigured || !supabase) {
    return null;
  }

  const { data: profData, error: profErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (profErr || !profData) {
    return null;
  }

  const baseProfile = profData as Profile;

  // Compute live hosted / attended counts as an authoritative safety net
  const [{ count: hostedLive }, { count: attendedLive }] = await Promise.all([
    supabase
      .from('plans')
      .select('id', { count: 'exact', head: true })
      .eq('host_id', userId)
      .neq('status', 'cancelled'),
    supabase
      .from('plan_participants')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('role', 'guest')
      .eq('status', 'confirmed'),
  ]);

  return {
    ...baseProfile,
    hosted_count: Math.max(baseProfile.hosted_count ?? 0, hostedLive ?? 0),
    attended_count: Math.max(baseProfile.attended_count ?? 0, attendedLive ?? 0),
    prompts: Array.isArray(baseProfile.prompts) ? baseProfile.prompts : [],
    interests: Array.isArray(baseProfile.interests) ? baseProfile.interests : [],
    languages: Array.isArray(baseProfile.languages) ? baseProfile.languages : [],
  };
}
