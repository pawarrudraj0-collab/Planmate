export const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;

export function validateUsername(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'Username is required.';
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'Username must be 3–24 characters using only letters, numbers, and underscores (no spaces or special characters).';
  }
  return null;
}

export interface ReverseGeocodeResult {
  city: string;
  area: string;
  displayName: string;
}

export interface PlaceSuggestion {
  placeId: string;
  placeName: string;
  displayName: string;
  city: string;
  area: string;
  lat: number;
  lng: number;
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function buildGoogleMapsEmbedUrl(lat: number, lng: number): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}&z=15&output=embed`;
}

export async function reverseGeocodeCoordinates(
  lat: number,
  lon: number
): Promise<ReverseGeocodeResult> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
    String(lat)
  )}&lon=${encodeURIComponent(String(lon))}&addressdetails=1`;

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'en',
    },
  });

  if (!response.ok) {
    throw new Error('Could not resolve address from coordinates.');
  }

  const data = (await response.json()) as {
    display_name?: string;
    address?: {
      city?: string;
      town?: string;
      village?: string;
      state_district?: string;
      state?: string;
      suburb?: string;
      neighbourhood?: string;
      quarter?: string;
      city_district?: string;
      road?: string;
    };
  };

  const addr = data.address ?? {};
  const city =
    addr.city || addr.town || addr.village || addr.state_district || addr.state || '';
  const area =
    addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district || addr.road || '';

  return {
    city,
    area,
    displayName: data.display_name ?? '',
  };
}

export async function searchPlacesNominatim(
  query: string,
  signal?: AbortSignal
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
    trimmed
  )}&addressdetails=1&limit=5`;

  const response = await fetch(url, {
    signal,
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'en',
    },
  });

  if (!response.ok) {
    return [];
  }

  const rows = (await response.json()) as Array<{
    place_id: number | string;
    display_name: string;
    name?: string;
    lat: string;
    lon: string;
    address?: {
      amenity?: string;
      building?: string;
      road?: string;
      suburb?: string;
      neighbourhood?: string;
      quarter?: string;
      city_district?: string;
      city?: string;
      town?: string;
      village?: string;
      state_district?: string;
      state?: string;
    };
  }>;

  return rows.map((row) => {
    const addr = row.address ?? {};
    const city =
      addr.city || addr.town || addr.village || addr.state_district || addr.state || '';
    const area =
      addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district || '';
    const placeName =
      row.name ||
      addr.amenity ||
      addr.building ||
      addr.road ||
      row.display_name.split(',')[0]?.trim() ||
      trimmed;

    return {
      placeId: String(row.place_id),
      placeName,
      displayName: row.display_name,
      city,
      area,
      lat: Number(row.lat),
      lng: Number(row.lon),
    };
  });
}
