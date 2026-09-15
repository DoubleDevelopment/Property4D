import { Injectable, inject } from '@angular/core';
import { Property } from '@core/models/property.models';
import { PropertyService } from './property.service';

export interface AreaStats {
  label: string;
  scope: 'city' | 'province';
  listings: number;
  medianPrice: number;
  minPrice: number;
  maxPrice: number;
  medianPricePerSqm: number | null;
  typeMix: { type: Property['type']; count: number }[];
}

/**
 * Market context derived from the listings Property4D itself holds. This is
 * honest about its basis — "of N listings on Property4D" — until a valuation
 * feed (Lightstone / deeds data) is connected.
 */
@Injectable({ providedIn: 'root' })
export class MarketService {
  private readonly properties = inject(PropertyService);

  forProperty(p: Property): { city: AreaStats | null; province: AreaStats | null } {
    const all = this.properties.properties$().length ? this.properties.properties$() : [];
    const cityPool = all.filter(x => x.location.city === p.location.city);
    const provPool = all.filter(x => x.location.province === p.location.province);
    return {
      city: cityPool.length >= 2 ? this.stats(p.location.city, 'city', cityPool) : null,
      province: provPool.length >= 2 ? this.stats(p.location.province, 'province', provPool) : null
    };
  }

  /** Percentile position of a price inside a pool, 0–100. */
  percentile(price: number, pool: Property[]): number {
    if (!pool.length) return 50;
    const below = pool.filter(x => x.price < price).length;
    return Math.round((below / pool.length) * 100);
  }

  private stats(label: string, scope: AreaStats['scope'], pool: Property[]): AreaStats {
    const prices = pool.map(x => x.price).sort((a, b) => a - b);
    const perSqm = pool
      .map(x => {
        // Floor area only (stand size would understate price/m² for houses), and
        // read just the leading number so the "2" in "450 m2" isn't swallowed.
        const area = x.features.find(f => /floor area/i.test(f.name));
        const match = area ? String(area.value).match(/^\s*([\d.,]+)/) : null;
        const sqm = match ? parseFloat(match[1].replace(/,/g, '')) : NaN;
        return sqm > 0 ? x.price / sqm : NaN;
      })
      .filter(v => Number.isFinite(v))
      .sort((a, b) => a - b);
    const mix = new Map<Property['type'], number>();
    for (const x of pool) mix.set(x.type, (mix.get(x.type) ?? 0) + 1);
    return {
      label,
      scope,
      listings: pool.length,
      medianPrice: median(prices),
      minPrice: prices[0],
      maxPrice: prices[prices.length - 1],
      medianPricePerSqm: perSqm.length ? median(perSqm) : null,
      typeMix: [...mix.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count)
    };
  }
}

function median(sorted: number[]): number {
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
