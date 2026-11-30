import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { GeoPoint } from '../models/servicehub.models';

export interface GeocodingResult {
  displayName: string;
  address: string;
  district?: string;
  location: GeoPoint;
}

export interface GeocodingProvider {
  search(query: string, city?: string): Promise<GeocodingResult[]>;
  reverse(point: GeoPoint): Promise<GeocodingResult | null>;
}

interface NominatimAddress {
  road?: string;
  house_number?: string;
  suburb?: string;
  city_district?: string;
  neighbourhood?: string;
  town?: string;
  municipality?: string;
  city?: string;
}

interface NominatimItem {
  display_name: string;
  lat: string;
  lon: string;
  address?: NominatimAddress;
}

/**
 * Proveedor OpenStreetMap Nominatim:
 * - Respeta política de uso: máximo 1 petición por segundo.
 * - Caché en memoria por consulta y por coordenadas redondeadas.
 * - Cabecera Accept-Language: es.
 */
export class NominatimGeocodingProvider implements GeocodingProvider {
  private readonly searchCache = new Map<string, GeocodingResult[]>();
  private readonly reverseCache = new Map<string, GeocodingResult | null>();
  private lastRequestAt = 0;
  private queue: Promise<void> = Promise.resolve();

  private enqueueRateLimited<T>(task: () => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const now = Date.now();
      const waitMs = Math.max(0, 1000 - (now - this.lastRequestAt));
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
      this.lastRequestAt = Date.now();
      return task();
    };
    const result = this.queue.then(run, run);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private extractDistrict(addr?: NominatimAddress): string | undefined {
    if (!addr) return undefined;
    return (
      addr.suburb ||
      addr.city_district ||
      addr.neighbourhood ||
      addr.town ||
      addr.municipality ||
      undefined
    );
  }

  private buildShortAddress(item: NominatimItem): string {
    const addr = item.address;
    if (addr?.road) {
      return addr.house_number ? `${addr.road} ${addr.house_number}` : addr.road;
    }
    return item.display_name.split(',').slice(0, 2).join(',').trim();
  }

  async search(query: string, city = 'Lima'): Promise<GeocodingResult[]> {
    const clean = query.trim();
    if (clean.length < 3) return [];

    const fullQuery = clean.toLowerCase().includes('per')
      ? clean
      : `${clean}, ${city || 'Lima'}, Perú`;
    const cacheKey = fullQuery.toLowerCase();

    if (this.searchCache.has(cacheKey)) {
      return this.searchCache.get(cacheKey)!;
    }

    return this.enqueueRateLimited(async () => {
      const url =
        `https://nominatim.openstreetmap.org/search?format=jsonv2` +
        `&q=${encodeURIComponent(fullQuery)}&countrycodes=pe&limit=5&addressdetails=1`;

      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'es',
        },
      });
      if (!res.ok) {
        throw new Error(`Error al consultar Nominatim (${res.status})`);
      }
      const data = (await res.json()) as NominatimItem[];
      const mapped: GeocodingResult[] = data
        .map((item) => ({
          displayName: item.display_name,
          address: this.buildShortAddress(item),
          district: this.extractDistrict(item.address),
          location: {
            lat: Math.round(Number(item.lat) * 1_000_000) / 1_000_000,
            lng: Math.round(Number(item.lon) * 1_000_000) / 1_000_000,
          },
        }))
        .filter((r) => Number.isFinite(r.location.lat) && Number.isFinite(r.location.lng));

      this.searchCache.set(cacheKey, mapped);
      return mapped;
    });
  }

  async reverse(point: GeoPoint): Promise<GeocodingResult | null> {
    const key = `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
    if (this.reverseCache.has(key)) {
      return this.reverseCache.get(key) ?? null;
    }

    return this.enqueueRateLimited(async () => {
      const url =
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
        `&lat=${encodeURIComponent(point.lat)}&lon=${encodeURIComponent(point.lng)}&addressdetails=1`;

      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'es',
        },
      });
      if (!res.ok) {
        return null;
      }
      const item = (await res.json()) as NominatimItem & { error?: string };
      if (!item || item.error || !item.display_name) {
        this.reverseCache.set(key, null);
        return null;
      }
      const result: GeocodingResult = {
        displayName: item.display_name,
        address: this.buildShortAddress(item),
        district: this.extractDistrict(item.address),
        location: {
          lat: Math.round(point.lat * 1_000_000) / 1_000_000,
          lng: Math.round(point.lng * 1_000_000) / 1_000_000,
        },
      };
      this.reverseCache.set(key, result);
      return result;
    });
  }
}

interface GoogleGeocodeComponent {
  long_name: string;
  types: string[];
}

interface GoogleGeocodeResult {
  formatted_address: string;
  address_components: GoogleGeocodeComponent[];
  geometry: { location: { lat: number; lng: number } };
}

interface GoogleGeocodeResponse {
  status: string;
  results: GoogleGeocodeResult[];
}

/**
 * Proveedor Google Geocoding API para producción (seleccionable desde environment.ts).
 */
export class GoogleGeocodingProvider implements GeocodingProvider {
  private readonly cache = new Map<string, GeocodingResult[]>();

  constructor(private readonly apiKey: string) {}

  private mapResult(item: GoogleGeocodeResult): GeocodingResult {
    const districtComp = item.address_components.find(
      (c) =>
        c.types.includes('locality') ||
        c.types.includes('sublocality') ||
        c.types.includes('administrative_area_level_3'),
    );
    const route = item.address_components.find((c) => c.types.includes('route'))?.long_name;
    const number = item.address_components.find((c) => c.types.includes('street_number'))?.long_name;
    const shortAddr = route
      ? number
        ? `${route} ${number}`
        : route
      : item.formatted_address.split(',')[0].trim();

    return {
      displayName: item.formatted_address,
      address: shortAddr,
      district: districtComp?.long_name,
      location: {
        lat: Math.round(item.geometry.location.lat * 1_000_000) / 1_000_000,
        lng: Math.round(item.geometry.location.lng * 1_000_000) / 1_000_000,
      },
    };
  }

  async search(query: string, city = 'Lima'): Promise<GeocodingResult[]> {
    const clean = query.trim();
    if (clean.length < 3) return [];
    const fullQuery = `${clean}, ${city || 'Lima'}, Perú`;
    const key = fullQuery.toLowerCase();
    if (this.cache.has(key)) return this.cache.get(key)!;

    const url =
      `https://maps.googleapis.com/maps/api/geocode/json` +
      `?address=${encodeURIComponent(fullQuery)}&components=country:PE&language=es&key=${encodeURIComponent(this.apiKey)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Error al consultar Google Geocoding (${res.status})`);
    const data = (await res.json()) as GoogleGeocodeResponse;
    const mapped = (data.results ?? []).slice(0, 5).map((r) => this.mapResult(r));
    this.cache.set(key, mapped);
    return mapped;
  }

  async reverse(point: GeoPoint): Promise<GeocodingResult | null> {
    const url =
      `https://maps.googleapis.com/maps/api/geocode/json` +
      `?latlng=${point.lat},${point.lng}&language=es&key=${encodeURIComponent(this.apiKey)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as GoogleGeocodeResponse;
    const first = data.results?.[0];
    return first ? this.mapResult(first) : null;
  }
}

@Injectable({ providedIn: 'root' })
export class GeocodingService implements GeocodingProvider {
  private readonly provider: GeocodingProvider;

  constructor() {
    this.provider =
      environment.geocodingProvider === 'google' && environment.googleMapsApiKey
        ? new GoogleGeocodingProvider(environment.googleMapsApiKey)
        : new NominatimGeocodingProvider();
  }

  search(query: string, city?: string): Promise<GeocodingResult[]> {
    return this.provider.search(query, city);
  }

  reverse(point: GeoPoint): Promise<GeocodingResult | null> {
    return this.provider.reverse(point);
  }
}
