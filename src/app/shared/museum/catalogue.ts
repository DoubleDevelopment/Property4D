import { Property } from '@core/models/property.models';

/** A listing's catalogue number, as on a museum wall label: prop-007 → "Nº 007". Other ids use their place in the list. */
export function catalogueNo(p: Pick<Property, 'id'>, index = 0): string {
  const m = /^prop-(\d{1,4})$/.exec(p.id);
  return 'Nº ' + (m ? m[1].padStart(3, '0') : String(index + 1).padStart(3, '0'));
}

/** "Floor Area" (or stand size / hectares) as the piece's dimensions line. */
export function dimensions(p: Property): string | null {
  const f = p.features.find(x => x.name === 'Floor Area') ?? p.features.find(x => x.name === 'Stand Size') ?? p.features.find(x => x.name === 'Hectares');
  if (!f) return null;
  const v = String(f.value).replace(/m2\b/i, 'm²');
  return f.name === 'Hectares' && !/ha/i.test(v) ? `${v} ha` : v;
}

export function compactRand(price: number): string {
  if (price >= 1_000_000) return 'R ' + (price / 1_000_000).toFixed(price >= 10_000_000 ? 0 : 1) + ' m';
  if (price >= 1_000) return 'R ' + Math.round(price / 1_000) + ' k';
  return 'R ' + price;
}
