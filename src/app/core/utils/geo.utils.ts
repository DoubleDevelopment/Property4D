/**
 * Geodesic calculations for polygon measurements on the WGS84 sphere.
 * No external dependencies — pure math.
 */

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Haversine distance between two [lng, lat] points in meters.
 */
export function haversineDistance(
  a: [number, number],
  b: [number, number]
): number {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/**
 * Perimeter of a polygon (array of [lng, lat] vertices) in meters.
 * Closes the loop automatically (last → first).
 */
export function polygonPerimeter(coords: [number, number][]): number {
  if (coords.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < coords.length; i++) {
    const next = coords[(i + 1) % coords.length];
    total += haversineDistance(coords[i], next);
  }
  return total;
}

/**
 * Area of a polygon on the unit sphere using the spherical excess
 * (Girard) adapted formula. Returns square meters.
 *
 * Reference: adapted from Turf.js area implementation.
 */
export function polygonArea(coords: [number, number][]): number {
  if (coords.length < 3) return 0;

  let total = 0;
  const len = coords.length;

  for (let i = 0; i < len; i++) {
    const [lon1, lat1] = [toRad(coords[i][0]), toRad(coords[i][1])];
    const [lon2, lat2] = [
      toRad(coords[(i + 1) % len][0]),
      toRad(coords[(i + 1) % len][1]),
    ];
    total += (lon2 - lon1) * (2 + Math.sin(lat1) + Math.sin(lat2));
  }

  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

/**
 * Format a length in meters to a human-readable string.
 * e.g. 1_250 → "1.3 km"  |  45 → "45 m"
 */
export function formatLength(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

/**
 * Format an area in square meters to a human-readable string.
 * e.g. 12_500 → "1.3 ha"  |  450 → "450 m²"
 */
export function formatArea(sqm: number): string {
  if (sqm >= 10000) {
    return `${(sqm / 10000).toFixed(2)} ha`;
  }
  return `${Math.round(sqm).toLocaleString()} m²`;
}

/**
 * Compute a reasonable property title prefix from a lat/lng
 * by looking up rough province / city from a tiny hard-coded lookup.
 * Fallback: "Untitled Property".
 */
export function guessLocationName(lng: number, lat: number): { city: string; province: string } {
  // Hard-coded bounding boxes for major SA metros (rough)
  const regions: { name: string; province: string; minLng: number; maxLng: number; minLat: number; maxLat: number }[] = [
    { name: 'Johannesburg', province: 'Gauteng', minLng: 27.8, maxLng: 28.3, minLat: -26.4, maxLat: -25.9 },
    { name: 'Pretoria',     province: 'Gauteng', minLng: 28.0, maxLng: 28.4, minLat: -25.9, maxLat: -25.6 },
    { name: 'Cape Town',    province: 'Western Cape', minLng: 18.3, maxLng: 18.7, minLat: -34.1, maxLat: -33.8 },
    { name: 'Stellenbosch', province: 'Western Cape', minLng: 18.8, maxLng: 19.0, minLat: -34.0, maxLat: -33.9 },
    { name: 'Durban',       province: 'KwaZulu-Natal', minLng: 30.9, maxLng: 31.1, minLat: -29.9, maxLat: -29.7 },
    { name: 'Umhlanga',     province: 'KwaZulu-Natal', minLng: 31.0, maxLng: 31.1, minLat: -29.8, maxLat: -29.6 },
    { name: 'Port Elizabeth', province: 'Eastern Cape', minLng: 25.5, maxLng: 25.7, minLat: -34.0, maxLat: -33.8 },
    { name: 'East London',  province: 'Eastern Cape', minLng: 27.8, maxLng: 28.0, minLat: -33.1, maxLat: -32.9 },
    { name: 'Bloemfontein', province: 'Free State', minLng: 26.1, maxLng: 26.3, minLat: -29.2, maxLat: -29.0 },
    { name: 'Mbombela',     province: 'Mpumalanga', minLng: 30.9, maxLng: 31.1, minLat: -25.5, maxLat: -25.3 },
    { name: 'Polokwane',    province: 'Limpopo', minLng: 29.4, maxLng: 29.6, minLat: -23.9, maxLat: -23.8 },
    { name: 'Rustenburg',   province: 'North West', minLng: 27.1, maxLng: 27.3, minLat: -25.7, maxLat: -25.5 },
    { name: 'Kimberley',    province: 'Northern Cape', minLng: 24.7, maxLng: 24.9, minLat: -28.8, maxLat: -28.6 },
  ];

  for (const r of regions) {
    if (lng >= r.minLng && lng <= r.maxLng && lat >= r.minLat && lat <= r.maxLat) {
      return { city: r.name, province: r.province };
    }
  }

  // Very rough province guess based on longitude bands
  if (lat > -23) return { city: 'Unknown', province: 'Limpopo' };
  if (lng > 30 && lat < -26) return { city: 'Unknown', province: 'KwaZulu-Natal' };
  if (lng > 28 && lat > -26) return { city: 'Unknown', province: 'Gauteng' };
  if (lng < 24) return { city: 'Unknown', province: 'Northern Cape' };
  if (lat < -31 && lng < 27) return { city: 'Unknown', province: 'Western Cape' };
  if (lat < -30 && lng > 27) return { city: 'Unknown', province: 'Eastern Cape' };
  if (lng > 29) return { city: 'Unknown', province: 'Mpumalanga' };
  return { city: 'Unknown', province: 'Free State' };
}
