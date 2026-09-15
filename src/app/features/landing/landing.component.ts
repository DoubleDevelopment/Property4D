import { Component, OnInit, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Globe3dComponent, Globe3dMarker } from '@shared/globe-3d/globe-3d.component';
import { COUNTRIES } from '@core/services/globe.service';
import { PropertyService } from '@core/services/property.service';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, Globe3dComponent],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss'
})
export class LandingComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly properties = inject(PropertyService);

  /** Real markets from the globe registry, plus every listing, on the hero planet. */
  readonly heroMarkers = computed<Globe3dMarker[]>(() => {
    const markets: Globe3dMarker[] = COUNTRIES.map(c => ({
      id: `country-${c.code}`,
      lat: c.center[1],
      lng: c.center[0],
      label: c.name,
      color: c.status === 'live' ? 0xd4af37 : 0x7fb3ff,
      data: { kind: 'country', code: c.code }
    }));
    const listings: Globe3dMarker[] = this.properties.properties$().map(p => ({
      id: p.id,
      lat: p.coordinates.lat,
      lng: p.coordinates.lng,
      label: p.title,
      color: 0xffd97a,
      data: { kind: 'property' }
    }));
    return [...markets, ...listings];
  });

  // Honest numbers, derived from what the platform actually holds.
  readonly listingCount = computed(() => this.properties.properties$().length);
  readonly provinceCount = computed(() => new Set(this.properties.properties$().map(p => p.location.province)).size);
  readonly liveMarkets = COUNTRIES.filter(c => c.status === 'live').length;
  readonly comingMarkets = COUNTRIES.filter(c => c.status === 'coming-soon').length;

  ngOnInit(): void {
    if (this.properties.properties$().length === 0) {
      this.properties.getProperties().subscribe();
    }
  }

  onMarkerClick(m: Globe3dMarker): void {
    const data = m.data as { kind: string } | undefined;
    if (data?.kind === 'property') this.router.navigate(['/globe'], { queryParams: { focus: m.id } });
    else this.router.navigate(['/globe']);
  }

  onAtmosphereEntered(): void {
    this.router.navigate(['/globe']);
  }
}
