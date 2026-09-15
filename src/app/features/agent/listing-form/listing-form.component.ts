import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { PropertyService } from '@core/services/property.service';
import { SA_PROVINCES } from '@core/services/globe.service';
import { Property } from '@core/models/property.models';

interface ListingDraft {
  title: string;
  description: string;
  type: Property['type'];
  status: Property['status'];
  price: number;
  address: string;
  city: string;
  province: string;
  postalCode: string;
  lat: number | null;
  lng: number | null;
  bedrooms: string;
  bathrooms: string;
  floorArea: string;
  standSize: string;
  parking: string;
  extras: string;
  images: string[];
}

const MAX_EDGE = 1400;
const JPEG_QUALITY = 0.82;

@Component({
  selector: 'app-listing-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './listing-form.component.html',
  styleUrl: './listing-form.component.scss'
})
export class ListingFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly properties = inject(PropertyService);

  readonly provinces = SA_PROVINCES.map(p => p.name);
  readonly editingId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly uploading = signal(0);

  readonly draft = signal<ListingDraft>({
    title: '', description: '', type: 'residential', status: 'available', price: 0,
    address: '', city: '', province: 'Gauteng', postalCode: '',
    lat: null, lng: null,
    bedrooms: '', bathrooms: '', floorArea: '', standSize: '', parking: '', extras: '',
    images: []
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.editingId.set(id);
    this.properties.getPropertyById(id).subscribe(p => this.draft.set(this.fromProperty(p)));
  }

  set<K extends keyof ListingDraft>(key: K, value: ListingDraft[K]): void {
    this.draft.update(d => ({ ...d, [key]: value }));
  }

  setNumber(key: 'price' | 'lat' | 'lng', raw: string): void {
    const n = Number(String(raw).replace(/[^\d.-]/g, ''));
    this.set(key, (Number.isFinite(n) && raw !== '' ? n : (key === 'price' ? 0 : null)) as never);
  }

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).filter(f => f.type.startsWith('image/'));
    input.value = '';
    if (!files.length) return;
    this.uploading.set(files.length);
    for (const file of files) {
      try {
        const dataUrl = await this.downscale(file);
        this.draft.update(d => ({ ...d, images: [...d.images, dataUrl] }));
      } catch {
        this.error.set(`Couldn't read ${file.name}.`);
      } finally {
        this.uploading.update(n => n - 1);
      }
    }
  }

  removeImage(i: number): void {
    this.draft.update(d => ({ ...d, images: d.images.filter((_, idx) => idx !== i) }));
  }

  moveImage(i: number, dir: -1 | 1): void {
    this.draft.update(d => {
      const imgs = [...d.images];
      const j = i + dir;
      if (j < 0 || j >= imgs.length) return d;
      [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
      return { ...d, images: imgs };
    });
  }

  useMyLocation(): void {
    if (!navigator.geolocation) { this.error.set('Geolocation is not available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(
      pos => this.draft.update(d => ({ ...d, lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) })),
      () => this.error.set('Could not read your location.')
    );
  }

  save(): void {
    const d = this.draft();
    if (!d.title.trim() || !d.price || !d.city.trim() || !d.address.trim()) {
      this.error.set('Title, price, address and city are required.');
      return;
    }
    if (d.lat == null || d.lng == null) {
      this.error.set('Coordinates are required so the listing can appear on the globe.');
      return;
    }
    this.error.set(null);
    this.saving.set(true);

    const payload = this.toProperty(d);
    const id = this.editingId();
    const req = id ? this.properties.updateProperty(id, payload) : this.properties.createProperty(payload);
    req.subscribe({
      next: () => this.router.navigate(['/agent']),
      error: () => { this.saving.set(false); this.error.set('Could not save the listing.'); }
    });
  }

  private toProperty(d: ListingDraft): Omit<Property, 'id' | 'createdAt' | 'updatedAt'> {
    const features: Property['features'] = [];
    if (d.bedrooms) features.push({ name: 'Bedrooms', value: d.bedrooms, category: 'size' });
    if (d.bathrooms) features.push({ name: 'Bathrooms', value: d.bathrooms, category: 'size' });
    if (d.floorArea) features.push({ name: 'Floor Area', value: `${d.floorArea} m2`, category: 'size' });
    if (d.standSize) features.push({ name: 'Stand Size', value: `${d.standSize} m2`, category: 'size' });
    if (d.parking) features.push({ name: 'Parking', value: d.parking, category: 'amenity' });
    for (const extra of d.extras.split(',').map(s => s.trim()).filter(Boolean)) {
      features.push({ name: extra, value: 'Yes', category: 'amenity' });
    }
    return {
      title: d.title.trim(),
      description: d.description.trim(),
      type: d.type,
      status: d.status,
      price: d.price,
      currency: 'ZAR',
      location: { address: d.address.trim(), city: d.city.trim(), province: d.province, country: 'South Africa', postalCode: d.postalCode.trim() || undefined },
      coordinates: { lat: d.lat!, lng: d.lng! },
      images: d.images,
      features,
      timeline: [],
      agentId: this.auth.user()?.id
    };
  }

  private fromProperty(p: Property): ListingDraft {
    const f = (name: RegExp) => String(p.features.find(x => name.test(x.name))?.value ?? '').replace(/\s*m2$/, '');
    const known = /bedrooms|bathrooms|floor area|stand size|parking/i;
    return {
      title: p.title, description: p.description, type: p.type, status: p.status, price: p.price,
      address: p.location.address, city: p.location.city, province: p.location.province, postalCode: p.location.postalCode ?? '',
      lat: p.coordinates.lat, lng: p.coordinates.lng,
      bedrooms: f(/bedrooms/i), bathrooms: f(/bathrooms/i), floorArea: f(/floor area/i), standSize: f(/stand size/i), parking: f(/parking/i),
      extras: p.features.filter(x => !known.test(x.name)).map(x => x.name).join(', '),
      images: p.images
    };
  }

  /** Resize on the client so a phone photo becomes ~150 KB instead of 4 MB. */
  private downscale(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { URL.revokeObjectURL(url); reject(new Error('canvas')); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }
}
