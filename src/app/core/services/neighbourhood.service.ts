import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of, shareReplay, timeout } from 'rxjs';

export type PlaceCategory = 'hospital' | 'police' | 'school' | 'park' | 'attraction' | 'shopping' | 'transit';

export interface NearbyPlace {
  id: number;
  name: string;
  category: PlaceCategory;
  lat: number;
  lng: number;
  distanceM: number;
  detail?: string;
}

export interface NeighbourhoodReport {
  centre: { lat: number; lng: number };
  places: Record<PlaceCategory, NearbyPlace[]>;
  fetchedAt: string;
  source: 'osm' | 'unavailable';
}

/**
 * Public Overpass servers, tried in order until one gives real JSON. The main one is often busy (hangs or 429/504);
 * mirrors come and go (Dec 2026: mail.ru answered, private.coffee and kumi returned HTML error pages).
 */
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];
const RADIUS_M = 5000;
const CACHE_PREFIX = 'property4d_nbhd_';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export const CATEGORY_LABELS: Record<PlaceCategory, string> = {
  hospital: 'Hospitals & clinics',
  police: 'Police stations',
  school: 'Schools',
  park: 'Parks & green space',
  attraction: 'Places to visit',
  shopping: 'Shopping',
  transit: 'Transport'
};

/**
 * "What's around this property" from OpenStreetMap via the public Overpass
 * API. Free and key-less, but rate-limited: results are cached per location
 * for six hours and every failure degrades to an empty report rather than an
 * error, so the detail page always renders.
 */
@Injectable({ providedIn: 'root' })
export class NeighbourhoodService {
  private readonly http = inject(HttpClient);
  private inflight = new Map<string, Observable<NeighbourhoodReport>>();

  report(lat: number, lng: number): Observable<NeighbourhoodReport> {
    const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached = this.readCache(key);
    if (cached) return of(cached);

    const existing = this.inflight.get(key);
    if (existing) return existing;

    const query = `[out:json][timeout:25];
(
  nwr["amenity"~"^(hospital|clinic)$"](around:${RADIUS_M},${lat},${lng});
  nwr["amenity"="police"](around:${RADIUS_M},${lat},${lng});
  nwr["amenity"~"^(school|college|university)$"](around:3000,${lat},${lng});
  nwr["leisure"~"^(park|nature_reserve|golf_course)$"](around:3000,${lat},${lng});
  nwr["tourism"~"^(attraction|museum|viewpoint|zoo|theme_park|gallery)$"](around:${RADIUS_M},${lat},${lng});
  nwr["shop"="mall"](around:${RADIUS_M},${lat},${lng});
  nwr["railway"="station"](around:${RADIUS_M},${lat},${lng});
);
out center 120;`;

    const ask = (url: string) => this.http.post<any>(url, 'data=' + encodeURIComponent(query), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    }).pipe(timeout(12_000)); // a busy server can hang for a minute; move on instead
    // An HTML error page fails the JSON parse, so it falls through to the next server like any other error
    const req = OVERPASS.slice(1).reduce<Observable<any>>(
      (chain, url) => chain.pipe(catchError(() => ask(url))),
      ask(OVERPASS[0])
    ).pipe(
      map(res => this.toReport(lat, lng, res?.elements ?? [])),
      catchError(() => of(this.emptyReport(lat, lng, 'unavailable'))),
      map(report => { if (report.source === 'osm') this.writeCache(key, report); this.inflight.delete(key); return report; }),
      shareReplay(1)
    );
    this.inflight.set(key, req);
    return req;
  }

  private toReport(lat: number, lng: number, elements: any[]): NeighbourhoodReport {
    const report = this.emptyReport(lat, lng, 'osm');
    for (const el of elements) {
      const tags = el.tags ?? {};
      const name: string | undefined = tags['name:en'] ?? tags['name'];
      if (!name) continue;
      const elat = el.lat ?? el.center?.lat;
      const elng = el.lon ?? el.center?.lon;
      if (elat == null || elng == null) continue;
      const category = this.categorise(tags);
      if (!category) continue;
      report.places[category].push({
        id: el.id,
        name,
        category,
        lat: elat,
        lng: elng,
        distanceM: haversineM(lat, lng, elat, elng),
        detail: tags['amenity'] ?? tags['tourism'] ?? tags['leisure'] ?? tags['shop'] ?? tags['railway']
      });
    }
    for (const cat of Object.keys(report.places) as PlaceCategory[]) {
      const seen = new Set<string>();
      report.places[cat] = report.places[cat]
        .sort((a, b) => a.distanceM - b.distanceM)
        .filter(p => (seen.has(p.name) ? false : (seen.add(p.name), true)))
        .slice(0, 6);
    }
    return report;
  }

  private categorise(tags: Record<string, string>): PlaceCategory | null {
    const amenity = tags['amenity'], leisure = tags['leisure'], tourism = tags['tourism'], shop = tags['shop'], railway = tags['railway'];
    if (amenity === 'hospital' || amenity === 'clinic') return 'hospital';
    if (amenity === 'police') return 'police';
    if (amenity && ['school', 'college', 'university'].includes(amenity)) return 'school';
    if (leisure && ['park', 'nature_reserve', 'golf_course'].includes(leisure)) return 'park';
    if (tourism) return 'attraction';
    if (shop === 'mall') return 'shopping';
    if (railway === 'station') return 'transit';
    return null;
  }

  private emptyReport(lat: number, lng: number, source: NeighbourhoodReport['source']): NeighbourhoodReport {
    return {
      centre: { lat, lng },
      places: { hospital: [], police: [], school: [], park: [], attraction: [], shopping: [], transit: [] },
      fetchedAt: new Date().toISOString(),
      source
    };
  }

  private readCache(key: string): NeighbourhoodReport | null {
    try {
      const raw = sessionStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as NeighbourhoodReport;
      if (Date.now() - new Date(parsed.fetchedAt).getTime() > CACHE_TTL_MS) return null;
      return parsed;
    } catch { return null; }
  }

  private writeCache(key: string, report: NeighbourhoodReport): void {
    try { sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(report)); } catch { /* quota */ }
  }
}

export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}
