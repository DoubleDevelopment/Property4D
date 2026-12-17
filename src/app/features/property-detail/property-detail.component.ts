import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PropertyService, isSampleListing } from '@core/services/property.service';
import { EngagementService } from '@core/services/engagement.service';
import { MarketService, AreaStats } from '@core/services/market.service';
import {
  NeighbourhoodService, NeighbourhoodReport, PlaceCategory, CATEGORY_LABELS, formatDistance
} from '@core/services/neighbourhood.service';
import { Property, PropertyFeature } from '@core/models/property.models';
import { StreetSceneComponent } from '@shared/street-scene/street-scene.component';
import { IconComponent } from '@shared/museum/icon.component';
import { SoundCueDirective } from '@shared/museum/museum.directives';
import { SoundService } from '@shared/museum/sound.service';
import { catalogueNo } from '@shared/museum/catalogue';

const PLACE_ORDER: PlaceCategory[] = ['hospital', 'police', 'school', 'shopping', 'transit', 'park', 'attraction'];

/** Features shown as the big "key facts" under the title, in this order; the rest go to the features grid. */
const KEY_FACTS = ['Bedrooms', 'Bathrooms', 'Floor Area', 'Stand Size', 'Hectares', 'Parking'];

interface ViewingForm { name: string; email: string; phone: string; preferredDate: string; message: string; }

@Component({
  selector: 'app-property-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, StreetSceneComponent, IconComponent, SoundCueDirective],
  templateUrl: './property-detail.component.html',
  styleUrl: './property-detail.component.scss'
})
export class PropertyDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly propertyService = inject(PropertyService);
  private readonly engagement = inject(EngagementService);
  private readonly market = inject(MarketService);
  private readonly neighbourhood = inject(NeighbourhoodService);
  readonly sound = inject(SoundService);

  readonly property = signal<Property | null>(null);
  readonly isLoading = signal(false);
  readonly notFound = signal(false);

  readonly views = computed(() => { const p = this.property(); return p ? this.engagement.views(p.id) : 0; });
  readonly isSample = computed(() => { const p = this.property(); return !!p && isSampleListing(p.id); });
  readonly area = signal<{ city: AreaStats | null; province: AreaStats | null }>({ city: null, province: null });
  readonly report = signal<NeighbourhoodReport | null>(null);
  readonly reportLoading = signal(false);

  /** Up to four headline numbers (beds, baths, size, parking...) and everything else. */
  readonly keyFacts = computed<PropertyFeature[]>(() => {
    const f = this.property()?.features ?? [];
    return KEY_FACTS.map(n => f.find(x => x.name === n)).filter((x): x is PropertyFeature => !!x).slice(0, 4)
      .map(x => ({ ...x, value: String(x.value).replace(/\bm2\b/i, 'm²') }));
  });
  readonly otherFeatures = computed<PropertyFeature[]>(() => {
    const keys = new Set(this.keyFacts().map(k => k.name));
    return (this.property()?.features ?? []).filter(f => !keys.has(f.name))
      .map(x => ({ ...x, value: String(x.value).replace(/\bm2\b/i, 'm²') }));
  });

  readonly placeGroups = computed(() => {
    const r = this.report();
    if (!r) return [];
    return PLACE_ORDER
      .map(cat => ({ cat, label: CATEGORY_LABELS[cat], places: r.places[cat] }))
      .filter(g => g.places.length > 0);
  });

  /** Full-screen photo viewer: index of the photo shown, or null when closed. */
  readonly lightbox = signal<number | null>(null);
  readonly copied = signal(false);

  readonly viewing = signal<ViewingForm>({ name: '', email: '', phone: '', preferredDate: '', message: '' });
  readonly viewingSent = signal(false);
  readonly viewingError = signal<string | null>(null);

  readonly formatDistance = formatDistance;

  readonly catNo = computed(() => { const p = this.property(); return p ? catalogueNo(p) : ''; });
  /** The narrated audio guide (made with ElevenLabs): shown only when this piece has one. */
  readonly hasGuide = computed(() => { const p = this.property(); return !!p && this.sound.guideAvailable()[p.id] === true; });
  readonly guidePlaying = computed(() => this.sound.guidePlaying() && this.sound.guideId() === this.property()?.id);
  readonly guideProgress = computed(() => this.sound.guideId() === this.property()?.id ? this.sound.guideProgress() : 0);
  /** A still waveform for the guide button: a fixed, pleasant shape. */
  readonly bars = [0.35, 0.6, 0.9, 0.55, 0.75, 1, 0.65, 0.4, 0.8, 0.5, 0.95, 0.6, 0.3, 0.7, 0.45];
  readonly today = new Date().toISOString().slice(0, 10);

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
        this.sound.checkGuide(property.id);
        if (this.propertyService.properties$().length < 2) {
          this.propertyService.getProperties().subscribe(() => this.area.set(this.market.forProperty(property)));
        } else {
          this.area.set(this.market.forProperty(property));
        }
        this.loadNeighbourhood(property);
      },
      error: () => { this.isLoading.set(false); this.notFound.set(true); }
    });
  }

  loadNeighbourhood(p: Property): void {
    this.reportLoading.set(true);
    this.neighbourhood.report(p.coordinates.lat, p.coordinates.lng).subscribe(r => {
      this.report.set(r);
      this.reportLoading.set(false);
    });
  }

  // ---- photos ----
  openPhoto(i: number): void { if (this.property()?.images.length) this.lightbox.set(i); }
  closePhoto(): void { this.lightbox.set(null); }
  stepPhoto(d: number): void {
    const n = this.property()?.images.length ?? 0;
    const i = this.lightbox();
    if (i === null || n === 0) return;
    this.lightbox.set((i + d + n) % n);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (this.lightbox() === null) return;
    if (e.key === 'Escape') this.closePhoto();
    else if (e.key === 'ArrowRight') this.stepPhoto(1);
    else if (e.key === 'ArrowLeft') this.stepPhoto(-1);
  }

  async share(): Promise<void> {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch { /* clipboard blocked: nothing to do */ }
  }

  // ---- viewing ----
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

  // ---- formatting ----
  formatPrice(price: number, currency = 'ZAR'): string {
    return new Intl.NumberFormat('en-ZA', { style: 'currency', currency, maximumFractionDigits: 0 }).format(price);
  }

  compact(price: number): string {
    if (price >= 1_000_000) return 'R' + (price / 1_000_000).toFixed(price >= 10_000_000 ? 0 : 1) + 'M';
    if (price >= 1_000) return 'R' + Math.round(price / 1_000) + 'k';
    return 'R' + price;
  }

  /** Price per m² when the listing has a floor area (or a stand size for land). */
  perSqm(): string | null {
    const p = this.property();
    if (!p) return null;
    const f = p.features.find(x => x.name === 'Floor Area') ?? p.features.find(x => x.name === 'Stand Size');
    const m2 = f ? parseFloat(String(f.value).replace(/[^\d.]/g, '')) : NaN;
    return m2 > 0 ? this.formatPrice(Math.round(p.price / m2), p.currency) + ' / m²' : null;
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
