import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PropertyService, isSampleListing } from '@core/services/property.service';
import { Property } from '@core/models/property.models';
import { IconComponent } from '@shared/museum/icon.component';
import { RevealDirective, SoundCueDirective, SpotlightDirective } from '@shared/museum/museum.directives';
import { catalogueNo, compactRand, dimensions } from '@shared/museum/catalogue';

type PropertyType = 'all' | Property['type'];
type Hang = 'salon' | 'index';
type Order = 'catalogue' | 'price-desc' | 'price-asc';

const VIEW_KEY = 'property4d_hang';

@Component({
  selector: 'app-properties',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, IconComponent, RevealDirective, SpotlightDirective, SoundCueDirective],
  templateUrl: './properties.component.html',
  styleUrl: './properties.component.scss'
})
export class PropertiesComponent implements OnInit {
  private propertyService = inject(PropertyService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  properties = signal<Property[]>([]);
  isLoading = signal<boolean>(false);

  searchTerm = signal<string>('');
  activeType = signal<PropertyType>('all');
  order = signal<Order>('catalogue');
  hang = signal<Hang>(this.readHang());

  typeFilters: { key: PropertyType; label: string }[] = [
    { key: 'all',         label: 'All works' },
    { key: 'residential', label: 'Residential' },
    { key: 'luxury',      label: 'Luxury' },
    { key: 'commercial',  label: 'Commercial' },
    { key: 'land',        label: 'Land' }
  ];

  /** Filter + search applied to the source properties, then ordered */
  filteredProperties = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const type = this.activeType();
    const list = this.properties().filter(p => {
      if (type !== 'all' && p.type !== type) return false;
      if (!term) return true;
      return (
        p.title.toLowerCase().includes(term) ||
        p.location.city.toLowerCase().includes(term) ||
        p.location.province.toLowerCase().includes(term) ||
        p.location.country.toLowerCase().includes(term)
      );
    });
    const o = this.order();
    if (o === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (o === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    return list;
  });

  /** Wall-label figures for the room: all computed from the listings, nothing asserted */
  stats = computed(() => {
    const list = this.properties();
    const prices = list.map(p => p.price).sort((a, b) => a - b);
    const mid = Math.floor(prices.length / 2);
    const median = prices.length === 0 ? 0 : prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
    return {
      total: list.length,
      provinces: new Set(list.map(p => p.location.province)).size,
      median
    };
  });

  readonly no = catalogueNo;
  readonly dims = dimensions;
  readonly rand = compactRand;
  readonly isSample = isSampleListing;

  /** Salon hang: a repeating rhythm of large, tall and small frames, so the wall never reads as a grid. */
  frameClass(i: number, p: Property): string {
    if (!p.images.length) return 'f-plate';
    return ['f-large', 'f-tall', 'f-std', 'f-std', 'f-wide', 'f-std', 'f-tall', 'f-std', 'f-std'][i % 9];
  }

  ngOnInit(): void {
    // ?q=Gauteng (e.g. the breadcrumb on a listing) pre-fills the search
    const q = this.route.snapshot.queryParamMap.get('q');
    if (q) this.searchTerm.set(q);
    this.loadProperties();
  }

  loadProperties(): void {
    this.isLoading.set(true);
    this.propertyService.getProperties().subscribe({
      next: (properties) => {
        this.properties.set(properties);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }

  setType(type: PropertyType): void {
    this.activeType.set(type);
  }

  setHang(h: Hang): void {
    this.hang.set(h);
    try { localStorage.setItem(VIEW_KEY, h); } catch { /* private mode */ }
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.activeType.set('all');
  }

  /**
   * Launch the globe with this property focused — triggers the cinematic
   * virtual-view fly-in on the Globe page.
   */
  viewOnGlobe(property: Property, event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    this.router.navigate(['/globe'], { queryParams: { focus: property.id } });
  }

  formatPrice(price: number, currency = 'ZAR'): string {
    try {
      return new Intl.NumberFormat('en-ZA', { style: 'currency', currency, maximumFractionDigits: 0 }).format(price);
    } catch {
      return `${currency} ${price.toLocaleString()}`;
    }
  }

  private readHang(): Hang {
    try { return localStorage.getItem(VIEW_KEY) === 'index' ? 'index' : 'salon'; } catch { return 'salon'; }
  }
}
