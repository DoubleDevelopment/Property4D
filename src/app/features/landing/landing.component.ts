import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Globe3dComponent, Globe3dMarker } from '@shared/globe-3d/globe-3d.component';
import { LiquidFormComponent } from '@shared/effects/liquid-form/liquid-form.component';
import { NetworkGlobeComponent } from '@shared/effects/network-globe/network-globe.component';
import { StreetSceneComponent } from '@shared/street-scene/street-scene.component';
import { COUNTRIES } from '@core/services/globe.service';
import { PropertyService } from '@core/services/property.service';

gsap.registerPlugin(ScrollTrigger);

/** South Africa's centroid — where the scroll dive lands. */
const DIVE_TARGET = { lat: -28.48, lng: 24.99 };

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, Globe3dComponent, LiquidFormComponent, NetworkGlobeComponent, StreetSceneComponent],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss'
})
export class LandingComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly properties = inject(PropertyService);
  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  @ViewChild(Globe3dComponent) globe?: Globe3dComponent;

  readonly liveMarkets = COUNTRIES.filter(c => c.status === 'live');
  readonly comingMarkets = COUNTRIES.filter(c => c.status === 'coming-soon');

  readonly dimensions = [
    { n: '01', title: 'Space', copy: 'Start in orbit. Land on a street. Every listing is a point on one round Earth, with the buildings, roads and neighbourhood drawn around it.' },
    { n: '02', title: 'Time', copy: 'Development phases, ownership changes, renovations — a property\'s history laid out as a timeline, not a footnote.' },
    { n: '03', title: 'Value', copy: 'Median prices for the suburb and province, price per square metre, where a listing sits in the spread — computed, not asserted.' },
    { n: '04', title: 'Experience', copy: 'Slow transitions, editorial type, and the calm of a place that expects you to look closely.' }
  ];

  readonly heroMarkers = computed<Globe3dMarker[]>(() => [
    ...COUNTRIES.map(c => ({ id: `country-${c.code}`, lat: c.center[1], lng: c.center[0], label: c.name, color: c.status === 'live' ? 0xd4af37 : 0x7fb3ff, data: { kind: 'country' } })),
    ...this.properties.properties$().map(p => ({ id: p.id, lat: p.coordinates.lat, lng: p.coordinates.lng, label: p.title, color: 0xffd97a, data: { kind: 'property' } }))
  ]);

  readonly listingCount = computed(() => this.properties.properties$().length);
  readonly provinceCount = computed(() => new Set(this.properties.properties$().map(p => p.location.province)).size);

  private ctx?: gsap.Context;

  ngOnInit(): void {
    if (this.properties.properties$().length === 0) this.properties.getProperties().subscribe();
  }

  ngAfterViewInit(): void {
    // GSAP runs outside Angular so ScrollTrigger's per-frame work doesn't trigger change detection.
    this.zone.runOutsideAngular(() => {
      this.ctx = gsap.context(() => this.buildTimelines(), this.host.nativeElement);
    });
  }

  private buildTimelines(): void {
    const root = this.host.nativeElement;
    const q = gsap.utils.selector(root);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      this.globe?.setDive(0.55, DIVE_TARGET.lat, DIVE_TARGET.lng);
      root.querySelector('.dive-step')?.classList.add('is-active');
      return;
    }

    // --- Hero entrance ---
    gsap.timeline({ defaults: { ease: 'power3.out' } })
      .from(q('.title .line > span'), { yPercent: 110, duration: 1.1, stagger: 0.12 }, 0.2)
      .from(q('.hero .reveal'), { y: 28, opacity: 0, duration: 0.9, stagger: 0.1 }, 0.6);

    // --- Hero parallax out ---
    gsap.to(q('.hero-copy'), {
      yPercent: -18, opacity: 0, ease: 'none',
      scrollTrigger: { trigger: q('.hero')[0], start: 'top top', end: 'bottom top', scrub: true }
    });

    // --- The dive: pinned, scrubbed ---
    const steps = q('.dive-step');
    const setStep = (i: number) => steps.forEach((el, idx) => el.classList.toggle('is-active', idx === i));
    setStep(0);
    ScrollTrigger.create({
      trigger: q('.dive')[0],
      start: 'top top',
      end: '+=320%',
      pin: true,
      scrub: 0.6,
      onUpdate: self => {
        this.globe?.setDive(self.progress, DIVE_TARGET.lat, DIVE_TARGET.lng);
        setStep(Math.min(steps.length - 1, Math.floor(self.progress * steps.length)));
        gsap.set(q('.dive-progress > span'), { scaleX: self.progress });
      }
    });

    // --- Reveals ---
    q('.reveal').filter(el => !el.closest('.hero')).forEach(el => {
      gsap.from(el, { y: 40, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
    });
    gsap.from(q('.tool-card'), { y: 50, opacity: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out', scrollTrigger: { trigger: q('.tools-grid')[0], start: 'top 80%', once: true } });
    gsap.from(q('.market-chip'), { scale: 0.85, opacity: 0, duration: 0.6, stagger: 0.06, ease: 'back.out(1.6)', scrollTrigger: { trigger: q('.markets')[0], start: 'top 70%', once: true } });
    gsap.from(q('.seam-line'), { scaleX: 0, transformOrigin: 'left center', duration: 1.6, ease: 'power2.inOut', scrollTrigger: { trigger: q('.philosophy')[0], start: 'top 70%', once: true } });
  }

  onMarkerClick(m: Globe3dMarker): void {
    const data = m.data as { kind: string } | undefined;
    this.zone.run(() => {
      if (data?.kind === 'property') this.router.navigate(['/globe'], { queryParams: { focus: m.id } });
      else this.router.navigate(['/globe']);
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
