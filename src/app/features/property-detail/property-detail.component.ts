import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PropertyService } from '@core/services/property.service';
import { EngagementService } from '@core/services/engagement.service';
import { MarketService, AreaStats } from '@core/services/market.service';
import {
  NeighbourhoodService, NeighbourhoodReport, PlaceCategory, CATEGORY_LABELS, formatDistance
} from '@core/services/neighbourhood.service';
import { Property } from '@core/models/property.models';

const PLACE_ORDER: PlaceCategory[] = ['hospital', 'police', 'school', 'shopping', 'transit', 'park', 'attraction'];

interface ViewingForm { name: string; email: string; phone: string; preferredDate: string; message: string; }

@Component({
  selector: 'app-property-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './property-detail.component.html',
  styleUrl: './property-detail.component.scss'
})
export class PropertyDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly propertyService = inject(PropertyService);
  private readonly engagement = inject(EngagementService);
  private readonly market = inject(MarketService);
  private readonly neighbourhood = inject(NeighbourhoodService);

  readonly property = signal<Property | null>(null);
  readonly isLoading = signal(false);
  readonly selectedImageIndex = signal(0);

  readonly views = computed(() => { const p = this.property(); return p ? this.engagement.views(p.id) : 0; });
  readonly area = signal<{ city: AreaStats | null; province: AreaStats | null }>({ city: null, province: null });
  readonly report = signal<NeighbourhoodReport | null>(null);
  readonly reportLoading = signal(false);

  readonly placeGroups = computed(() => {
    const r = this.report();
    if (!r) return [];
    return PLACE_ORDER
      .map(cat => ({ cat, label: CATEGORY_LABELS[cat], places: r.places[cat] }))
      .filter(g => g.places.length > 0);
  });

  readonly viewing = signal<ViewingForm>({ name: '', email: '', phone: '', preferredDate: '', message: '' });
  readonly viewingSent = signal(false);
  readonly viewingError = signal<string | null>(null);

  readonly formatDistance = formatDistance;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.loadProperty(id);
  }

  loadProperty(id: string): void {
    this.isLoading.set(true);
    this.propertyService.getPropertyById(id).subscribe({
      next: (property) => {
        this.property.set(property);
        this.isLoading.set(false);
        this.engagement.recordView(property.id);
        if (this.propertyService.properties$().length < 2) {
          this.propertyService.getProperties().subscribe(() => this.area.set(this.market.forProperty(property)));
        } else {
          this.area.set(this.market.forProperty(property));
        }
        this.loadNeighbourhood(property);
      },
      error: () => this.isLoading.set(false)
    });
  }

  private loadNeighbourhood(p: Property): void {
    this.reportLoading.set(true);
    this.neighbourhood.report(p.coordinates.lat, p.coordinates.lng).subscribe(r => {
      this.report.set(r);
      this.reportLoading.set(false);
    });
  }

  selectImage(index: number): void {
    this.selectedImageIndex.set(index);
  }

  submitViewing(): void {
    const p = this.property();
    const v = this.viewing();
    if (!p) return;
    if (!v.name.trim() || !v.email.trim()) {
      this.viewingError.set('Name and email are required.');
      return;
    }
    this.engagement.requestViewing({
      propertyId: p.id, propertyTitle: p.title, agentId: p.agentId,
      name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim(),
      preferredDate: v.preferredDate, message: v.message.trim()
    });
    this.viewingSent.set(true);
    this.viewingError.set(null);
  }

  updateViewing(key: keyof ViewingForm, value: string): void {
    this.viewing.update(v => ({ ...v, [key]: value }));
  }

  formatPrice(price: number, currency = 'ZAR'): string {
    return new Intl.NumberFormat('en-ZA', { style: 'currency', currency, maximumFractionDigits: 0 }).format(price);
  }

  compact(price: number): string {
    if (price >= 1_000_000) return 'R' + (price / 1_000_000).toFixed(price >= 10_000_000 ? 0 : 1) + 'M';
    if (price >= 1_000) return 'R' + Math.round(price / 1_000) + 'k';
    return 'R' + price;
  }

  pricePosition(): { pct: number; text: string } | null {
    const p = this.property();
    const a = this.area().city ?? this.area().province;
    if (!p || !a) return null;
    const pool = this.propertyService.properties$().filter(x => a.scope === 'city' ? x.location.city === a.label : x.location.province === a.label);
    const pct = this.market.percentile(p.price, pool);
    const text = pct >= 66 ? 'top third' : pct >= 33 ? 'middle third' : 'bottom third';
    return { pct, text };
  }
}
