import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, ViewChildren, QueryList, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Globe3dComponent, Globe3dMarker } from '@shared/globe-3d/globe-3d.component';
import { NetworkGlobeComponent } from '@shared/effects/network-globe/network-globe.component';
import { MaquetteComponent } from '@shared/museum/maquette.component';
import { KintsugiFieldComponent } from '@shared/museum/kintsugi-field.component';
import { IconComponent } from '@shared/museum/icon.component';
import { RevealDirective, SoundCueDirective, SpotlightDirective } from '@shared/museum/museum.directives';
import { SoundService } from '@shared/museum/sound.service';
import { catalogueNo, compactRand, dimensions } from '@shared/museum/catalogue';
import { COUNTRIES } from '@core/services/globe.service';
import { PropertyService } from '@core/services/property.service';
import { Property } from '@core/models/property.models';

gsap.registerPlugin(ScrollTrigger);

/** South Africa's centroid — where the scroll dive lands. */
const DIVE_TARGET = { lat: -28.48, lng: 24.99 };

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, Globe3dComponent, NetworkGlobeComponent, MaquetteComponent,
    KintsugiFieldComponent, IconComponent, RevealDirective, SpotlightDirective, SoundCueDirective],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss'
})
export class LandingComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly properties = inject(PropertyService);
  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly sound = inject(SoundService);

  @ViewChild(Globe3dComponent) globe?: Globe3dComponent;
  @ViewChildren(KintsugiFieldComponent) fields?: QueryList<KintsugiFieldComponent>;
  @ViewChild('rail') rail?: ElementRef<HTMLElement>;

  readonly liveMarkets = COUNTRIES.filter(c => c.status === 'live');
  readonly comingMarkets = COUNTRIES.filter(c => c.status === 'coming-soon');
  /** The Kintsukuroi field starts mostly broken; scrolling through the section mends it. */
  mendRepair = 0.12;

  /** The street-level maquettes: real listings, real streets. */
  readonly maquettes = [
    { id: 'prop-001', no: 'Nº 001', place: 'Sandton', name: 'Sandton Skye Penthouse', lat: -26.1068, lng: 28.0527, radius: 420 },
    { id: 'prop-007', no: 'Nº 007', place: 'Camps Bay', name: 'Camps Bay Atlantic Villa', lat: -33.9503, lng: 18.3800, radius: 360 },
    { id: 'prop-012', no: 'Nº 012', place: 'Umhlanga', name: 'Umhlanga Pearls Penthouse', lat: -29.7290, lng: 31.0850, radius: 380 },
  ];
  readonly maquette = signal(this.maquettes[0]);

  readonly dimensions = [
    { n: '01', title: 'Space', copy: 'Start in orbit. Land on a street. Every piece hangs on one round Earth, with the buildings, roads and neighbourhood drawn around it.' },
    { n: '02', title: 'Time', copy: 'Development phases, owners, renovations — a property\'s provenance laid out as a timeline, not a footnote.' },
    { n: '03', title: 'Value', copy: 'Median prices for the suburb and province, price per square metre, where a piece sits in the spread — computed, not asserted.' },
    { n: '04', title: 'Experience', copy: 'Slow transitions, formal type, a quiet hall — the calm of a place that expects you to look closely.' }
  ];

  readonly instruments = [
    { no: 'Instrument 01', icon: 'globe', title: 'The observatory', copy: 'From orbit to street level with real building heights. Every piece, every province, one round Earth.', cta: 'Open the globe', link: '/globe' },
    { no: 'Instrument 02', icon: 'calculator', title: 'The appraisal desk', copy: 'Transfer duty, bond repayments, yields and a ten-year projection — in rand, on SARS brackets.', cta: 'Run the numbers', link: '/tools/feasibility' },
    { no: 'Instrument 03', icon: 'layers', title: 'The curator\'s office', copy: 'Hang a property: photos, coordinates and its story. Watch the visits come in and answer viewing requests.', cta: 'List a property', link: '/auth/register' }
  ];

  readonly heroMarkers = computed<Globe3dMarker[]>(() => [
    ...COUNTRIES.map(c => ({ id: `country-${c.code}`, lat: c.center[1], lng: c.center[0], label: c.name, color: c.status === 'live' ? 0xd4af37 : 0x7fb3ff, data: { kind: 'country' } })),
    ...this.properties.properties$().map(p => ({ id: p.id, lat: p.coordinates.lat, lng: p.coordinates.lng, label: p.title, color: 0xffd97a, data: { kind: 'property' } }))
  ]);

  readonly listingCount = computed(() => this.properties.properties$().length);
  readonly provinceCount = computed(() => new Set(this.properties.properties$().map(p => p.location.province)).size);
  /** Pieces with a photo, most valuable first: the room's opening wall. */
  readonly featured = computed(() => this.properties.properties$()
    .filter(p => p.images.length > 0 && p.status !== 'sold')
    .sort((a, b) => b.price - a.price)
    .slice(0, 8));

  readonly no = catalogueNo;
  readonly dims = dimensions;
  readonly rand = compactRand;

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

  scrollShowing(dir: number): void {
    const el = this.rail?.nativeElement;
    if (!el) return;
    const card = el.querySelector<HTMLElement>('.exhibit');
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 360) + 32) * 2, behavior: 'smooth' });
  }

  private buildTimelines(): void {
    const root = this.host.nativeElement;
    const q = gsap.utils.selector(root);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const [atriumField, mendField] = this.fields?.toArray() ?? [];

    if (reducedMotion) {
      this.globe?.setDive(0.55, DIVE_TARGET.lat, DIVE_TARGET.lng);
      root.querySelector('.dive-step')?.classList.add('is-active');
      if (mendField) mendField.repair = 1;
      return;
    }

    // --- Atrium entrance: the title rises out of its line, the gold starts to flow ---
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .from(q('.title .line > span'), { yPercent: 115, duration: 1.6, stagger: 0.14 }, 0.25)
      .from(q('.atrium .reveal'), { y: 24, opacity: 0, filter: 'blur(8px)', duration: 1.3, stagger: 0.12 }, 0.8)
      .from(q('.atrium-top'), { opacity: 0, duration: 1.2 }, 0.4);

    // --- Scrolling out of the atrium mends the floor ---
    ScrollTrigger.create({
      trigger: q('.atrium')[0], start: 'top top', end: 'bottom top', scrub: true,
      onUpdate: self => { if (atriumField) atriumField.repair = 0.42 + self.progress * 0.6; }
    });
    gsap.to(q('.atrium-copy'), {
      yPercent: -14, opacity: 0, ease: 'none',
      scrollTrigger: { trigger: q('.atrium')[0], start: 'top top', end: 'bottom top', scrub: true }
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

    // --- Kintsukuroi: the break is mended as you read about it ---
    ScrollTrigger.create({
      trigger: q('.mend')[0], start: 'top 85%', end: 'center center', scrub: true,
      onUpdate: self => { if (mendField) mendField.repair = 0.12 + self.progress * 0.95; }
    });

    gsap.from(q('.market-chip'), { scale: 0.85, opacity: 0, duration: 0.6, stagger: 0.06, ease: 'back.out(1.6)', scrollTrigger: { trigger: q('.markets')[0], start: 'top 70%', once: true } });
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
