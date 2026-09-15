import { AfterViewInit, Component, ElementRef, Input, OnDestroy, ViewChild } from '@angular/core';
import maplibregl from 'maplibre-gl';

/**
 * A cinematic street-level MapLibre scene — the 3D-buildings look from /globe,
 * framed on one spot and slowly orbiting. Used as a landing showcase, so it's
 * non-interactive, key-free, and pauses when scrolled out of view.
 */
@Component({
  selector: 'app-street-scene',
  standalone: true,
  template: `<div #map class="scene"></div>`,
  styles: [`
    :host { display: block; width: 100%; height: 100%; }
    .scene { width: 100%; height: 100%; }
    :host ::ng-deep .maplibregl-ctrl-attrib { font-size: 10px; opacity: 0.6; }
  `]
})
export class StreetSceneComponent implements AfterViewInit, OnDestroy {
  @ViewChild('map', { static: true }) mapRef!: ElementRef<HTMLDivElement>;

  /** Sandton Central by default — dense, well-mapped, tall. */
  @Input() lng = 28.0545;
  @Input() lat = -26.1055;
  @Input() zoom = 15.6;
  @Input() pitch = 62;
  @Input() orbitDegPerSec = 2.2;

  private map?: maplibregl.Map;
  private frame = 0;
  private last = 0;
  private visible = true;
  private observer?: IntersectionObserver;

  ngAfterViewInit(): void {
    this.map = new maplibregl.Map({
      container: this.mapRef.nativeElement,
      style: {
        version: 8,
        light: { anchor: 'viewport', color: '#f4e4bc', intensity: 0.45, position: [1.4, 120, 55] },
        sources: {
          openfreemap: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenMapTiles © OpenStreetMap contributors' }
        },
        glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#0b0d12' } },
          { id: 'landuse', type: 'fill', source: 'openfreemap', 'source-layer': 'landuse', paint: { 'fill-color': '#0f1219', 'fill-opacity': 0.6 } },
          { id: 'park', type: 'fill', source: 'openfreemap', 'source-layer': 'park', paint: { 'fill-color': '#12201a', 'fill-opacity': 0.7 } },
          { id: 'water', type: 'fill', source: 'openfreemap', 'source-layer': 'water', paint: { 'fill-color': '#0d1523' } },
          { id: 'roads-minor', type: 'line', source: 'openfreemap', 'source-layer': 'transportation',
            filter: ['all', ['!in', 'class', 'motorway', 'trunk', 'primary', 'rail', 'transit', 'path'], ['!has', 'brunnel']],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#2a2a30', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 0.6, 16, 3, 19, 10] } },
          { id: 'roads-major', type: 'line', source: 'openfreemap', 'source-layer': 'transportation',
            filter: ['in', 'class', 'motorway', 'trunk', 'primary'],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#4a3f22', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, 1, 16, 5, 19, 16] } },
          { id: 'buildings', type: 'fill-extrusion', source: 'openfreemap', 'source-layer': 'building', minzoom: 13,
            paint: {
              'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 10], 0, '#2b2618', 20, '#4a3f22', 60, '#8a7332', 150, '#c9a54a'],
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 10],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': 0.92,
              'fill-extrusion-vertical-gradient': true
            } },
          { id: 'road-names', type: 'symbol', source: 'openfreemap', 'source-layer': 'transportation_name', minzoom: 15,
            layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Open Sans Regular'], 'text-size': 11, 'text-letter-spacing': 0.05 },
            paint: { 'text-color': '#9a8b64', 'text-halo-color': '#080c14', 'text-halo-width': 1.2 } }
        ]
      },
      center: [this.lng, this.lat],
      zoom: this.zoom,
      pitch: this.pitch,
      bearing: -20,
      interactive: false,
      attributionControl: false
    });
    this.map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    this.map.on('load', () => this.start());

    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry?.isIntersecting ?? true;
      if (this.visible && !this.frame && this.map?.loaded()) this.start();
      if (!this.visible && this.frame) { cancelAnimationFrame(this.frame); this.frame = 0; }
    });
    this.observer.observe(this.mapRef.nativeElement);
  }

  private start(): void {
    const tick = (now: number) => {
      if (!this.map) return;
      const dt = this.last ? (now - this.last) / 1000 : 0;
      this.last = now;
      this.map.setBearing(this.map.getBearing() + this.orbitDegPerSec * dt);
      this.frame = this.visible && !document.hidden ? requestAnimationFrame(tick) : 0;
    };
    this.last = 0;
    this.frame = requestAnimationFrame(tick);
  }

  ngOnDestroy(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    this.map?.remove();
  }
}
