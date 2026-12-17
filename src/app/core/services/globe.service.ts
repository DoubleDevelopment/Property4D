import { Injectable, signal, computed } from '@angular/core';
import maplibregl from 'maplibre-gl';
import { polygonArea, polygonPerimeter, formatArea, formatLength } from '@core/utils/geo.utils';

export interface PropertyMarker {
  id: string;
  coordinates: [number, number];
  title: string;
  price: number;
  type: string;
}

export interface ProvinceData {
  code: string;
  name: string;
  center: [number, number];
  zoom: number;
}

export type ZoomLevel = 'globe' | 'country' | 'province' | 'city';

export interface DrawingMeasurements {
  areaSqm: number;
  perimeterM: number;
  areaFormatted: string;
  perimeterFormatted: string;
}

/**
 * Country registry — extensible dataset for every market Property4D operates in.
 * South Africa is the flagship market; additional countries are added as we expand.
 */
export interface CountryData {
  code: string;               // ISO Alpha-2
  name: string;
  center: [number, number];   // [lng, lat]
  zoom: number;               // zoom level for country view
  status: 'live' | 'coming-soon';
  accent: string;             // brand hex color for the country dot
}

export const COUNTRIES: CountryData[] = [
  { code: 'ZA', name: 'South Africa',  center: [24.9916, -28.4793], zoom: 5.5, status: 'live',         accent: '#D4AF37' },
  { code: 'NA', name: 'Namibia',       center: [18.4904, -22.9576], zoom: 5.5, status: 'coming-soon', accent: '#7FB3FF' },
  { code: 'BW', name: 'Botswana',      center: [24.6849, -22.3285], zoom: 5.5, status: 'coming-soon', accent: '#7FB3FF' },
  { code: 'MZ', name: 'Mozambique',    center: [35.5296, -18.6657], zoom: 5,   status: 'coming-soon', accent: '#7FB3FF' },
  { code: 'KE', name: 'Kenya',         center: [37.9062, -0.0236],  zoom: 5.5, status: 'coming-soon', accent: '#7FB3FF' },
  { code: 'AE', name: 'United Arab Emirates', center: [53.8478, 23.4241], zoom: 6, status: 'coming-soon', accent: '#7FB3FF' },
  { code: 'GB', name: 'United Kingdom', center: [-3.4360, 55.3781], zoom: 5,   status: 'coming-soon', accent: '#7FB3FF' },
  { code: 'US', name: 'United States', center: [-95.7129, 37.0902], zoom: 3.5, status: 'coming-soon', accent: '#7FB3FF' }
];

// South Africa province centers
export const SA_PROVINCES: ProvinceData[] = [
  { code: 'GP', name: 'Gauteng', center: [28.0473, -26.2041], zoom: 9 },
  { code: 'WC', name: 'Western Cape', center: [19.0, -33.5], zoom: 7.5 },
  { code: 'KZN', name: 'KwaZulu-Natal', center: [30.5, -29.2], zoom: 7.5 },
  { code: 'EC', name: 'Eastern Cape', center: [26.5, -32.3], zoom: 7 },
  { code: 'FS', name: 'Free State', center: [26.2, -29.1], zoom: 7 },
  { code: 'MP', name: 'Mpumalanga', center: [30.2, -25.8], zoom: 8 },
  { code: 'LP', name: 'Limpopo', center: [29.5, -23.5], zoom: 7 },
  { code: 'NW', name: 'North West', center: [25.5, -25.8], zoom: 7 },
  { code: 'NC', name: 'Northern Cape', center: [20.5, -29.0], zoom: 6 }
];

// South Africa center
const SA_CENTER: [number, number] = [24.9916, -28.4793];

@Injectable({
  providedIn: 'root'
})
export class GlobeService {
  private map: maplibregl.Map | null = null;
  private container: HTMLElement | null = null;
  private hoveredProvinceId: string | null = null;

  private markers = signal<PropertyMarker[]>([]);
  private selectedMarker = signal<PropertyMarker | null>(null);
  private hoveredMarker = signal<PropertyMarker | null>(null);
  private isLoaded = signal(false);
  private currentZoom = signal<ZoomLevel>('globe');
  private activeProvince = signal<string | null>(null);

  // Polygon drawing state
  private isDrawingMode = signal(false);
  private drawingVertices = signal<[number, number][]>([]);
  private drawingMeasurements = computed<DrawingMeasurements>(() => {
    const verts = this.drawingVertices();
    const area = polygonArea(verts);
    const perimeter = polygonPerimeter(verts);
    return {
      areaSqm: area,
      perimeterM: perimeter,
      areaFormatted: formatArea(area),
      perimeterFormatted: formatLength(perimeter)
    };
  });

  readonly markers$ = this.markers.asReadonly();
  readonly selectedMarker$ = this.selectedMarker.asReadonly();
  readonly hoveredMarker$ = this.hoveredMarker.asReadonly();
  readonly isLoaded$ = this.isLoaded.asReadonly();
  readonly currentZoom$ = this.currentZoom.asReadonly();
  readonly activeProvince$ = this.activeProvince.asReadonly();
  readonly isDrawingMode$ = this.isDrawingMode.asReadonly();
  readonly drawingVertices$ = this.drawingVertices.asReadonly();
  readonly drawingMeasurements$ = this.drawingMeasurements;

  initializeGlobe(container: HTMLElement): Promise<void> {
    this.container = container;

    return new Promise((resolve, reject) => {
      try {
        const mapOptions: any = {
          container: container,
          style: this.getGlobeStyle(),
          center: [25, 10], // Start looking at Africa from space
          zoom: 2,
          pitch: 0,
          bearing: 0,
          projection: { type: 'globe' },
          maxPitch: 80,
          attributionControl: false
        };
        this.map = new maplibregl.Map(mapOptions);
        // OSM / OpenMapTiles / CARTO all require attribution; compact keeps it out of the way.
        this.map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

        // Remove all bounds — free roam like Civilization
        this.map.setMaxZoom(19);
        this.map.setMinZoom(1.5);

        this.map.on('load', () => {
          this.setupBuildings();
          this.setupGlobeLayers();
          this.setupInteractions();
          this.setupZoomTracking();
          this.isLoaded.set(true);
          resolve();
        });

        this.map.on('error', (e) => {
          console.error('Map error:', e);
        });

      } catch (error) {
        reject(error);
      }
    });
  }

  private getGlobeStyle(): maplibregl.StyleSpecification {
    return {
      version: 8,
      name: 'Property4D Globe',
      sky: {
        'sky-color': '#0a0e17',
        'horizon-color': '#0d1520',
        'fog-color': '#080c14',
        'sky-horizon-blend': 0.5,
        'horizon-fog-blend': 0.5,
        'fog-ground-blend': 0.8
      } as any,
      // Warm low sun so extruded buildings read as solid forms instead of flat slabs.
      light: { anchor: 'viewport', color: '#f4e4bc', intensity: 0.45, position: [1.4, 120, 55] },
      sources: {
        // OpenMapTiles-schema vector tiles (no API key). Only the building layer is
        // drawn from it; the CARTO raster stays as the base so the from-space look
        // is unchanged.
        openfreemap: {
          type: 'vector',
          url: 'https://tiles.openfreemap.org/planet',
          attribution: '© OpenMapTiles © OpenStreetMap contributors'
        },
        'carto-dark': {
          type: 'raster',
          tiles: [
            'https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}@2x.png',
            'https://b.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}@2x.png',
            'https://c.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}@2x.png'
          ],
          tileSize: 256
        },
        'carto-labels': {
          type: 'raster',
          tiles: [
            'https://a.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}@2x.png',
            'https://b.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}@2x.png',
            'https://c.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}@2x.png'
          ],
          tileSize: 256
        }
      },
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': '#080c14' }
        },
        {
          id: 'carto-dark-tiles',
          type: 'raster',
          source: 'carto-dark',
          minzoom: 0,
          maxzoom: 19,
          // CARTO's free tiles watermark "API KEY REQUIRED" at street zoom, so the
          // raster hands over to the vector basemap between z12.5 and z14.
          paint: {
            'raster-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0.85, 14, 0],
            'raster-brightness-max': 0.7
          }
        },
        {
          id: 'carto-labels-tiles',
          type: 'raster',
          source: 'carto-labels',
          minzoom: 4,
          maxzoom: 19,
          paint: { 'raster-opacity': 0.6 }
        }
      ],
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
    };
  }

  /**
   * 3D buildings from OpenStreetMap, visible from street-ish zoom. Heights come
   * from OSM where mapped; unmapped buildings get a modest default so a
   * neighbourhood still reads as a neighbourhood rather than a few lone towers.
   * Colour ramps with height so tall stock picks up the gold accent.
   */
  private setupBuildings(): void {
    if (!this.map) return;

    // Street-level vector basemap. Takes over from the CARTO raster (which fades
    // out by z14) so close-ups stay key-free and match the building palette.
    const streetLayers: maplibregl.LayerSpecification[] = [
      {
        id: 'ofm-landuse',
        type: 'fill',
        source: 'openfreemap',
        'source-layer': 'landuse',
        minzoom: 12,
        paint: { 'fill-color': '#0f1219', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 0.6] }
      },
      {
        id: 'ofm-park',
        type: 'fill',
        source: 'openfreemap',
        'source-layer': 'park',
        minzoom: 12,
        paint: { 'fill-color': '#12201a', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 0.7] }
      },
      {
        id: 'ofm-water',
        type: 'fill',
        source: 'openfreemap',
        'source-layer': 'water',
        minzoom: 12,
        paint: { 'fill-color': '#0d1523', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 1] }
      },
      {
        id: 'ofm-roads-minor',
        type: 'line',
        source: 'openfreemap',
        'source-layer': 'transportation',
        minzoom: 13,
        filter: ['all', ['!in', 'class', 'motorway', 'trunk', 'primary', 'rail', 'transit', 'path'], ['!has', 'brunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#2a2a30',
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 0.6, 16, 3, 19, 10],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1]
        }
      },
      {
        id: 'ofm-roads-major',
        type: 'line',
        source: 'openfreemap',
        'source-layer': 'transportation',
        minzoom: 12,
        filter: ['in', 'class', 'motorway', 'trunk', 'primary'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#4a3f22',
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, 1, 16, 5, 19, 16],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 14, 1]
        }
      },
      {
        id: 'ofm-road-names',
        type: 'symbol',
        source: 'openfreemap',
        'source-layer': 'transportation_name',
        minzoom: 15,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-letter-spacing': 0.05
        },
        paint: { 'text-color': '#9a8b64', 'text-halo-color': '#080c14', 'text-halo-width': 1.2 }
      }
    ];
    for (const layer of streetLayers) this.map.addLayer(layer);

    this.map.addLayer({
      id: 'osm-buildings-3d',
      type: 'fill-extrusion',
      source: 'openfreemap',
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-extrusion-color': [
          'interpolate', ['linear'],
          ['coalesce', ['get', 'render_height'], 10],
          0, '#2b2618',
          20, '#4a3f22',
          60, '#8a7332',
          150, '#c9a54a'
        ],
        'fill-extrusion-height': [
          'interpolate', ['linear'], ['zoom'],
          13, 0,
          14.5, ['coalesce', ['get', 'render_height'], 10]
        ],
        'fill-extrusion-base': [
          'interpolate', ['linear'], ['zoom'],
          13, 0,
          14.5, ['coalesce', ['get', 'render_min_height'], 0]
        ],
        'fill-extrusion-opacity': 0.9,
        'fill-extrusion-vertical-gradient': true
      }
    });
  }

  setBuildingsVisible(visible: boolean): void {
    if (!this.map?.getLayer('osm-buildings-3d')) return;
    this.map.setLayoutProperty('osm-buildings-3d', 'visibility', visible ? 'visible' : 'none');
  }

  private setupGlobeLayers(): void {
    if (!this.map) return;

    // World-wide country markers — dots for every market Property4D operates in.
    // Live markets use the gold accent; coming-soon markets use cool blue.
    this.map.addSource('countries', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: COUNTRIES.map(c => ({
          type: 'Feature',
          properties: {
            code: c.code,
            name: c.name,
            status: c.status,
            accent: c.accent,
            isLive: c.status === 'live' ? 1 : 0
          },
          geometry: { type: 'Point', coordinates: c.center }
        }))
      }
    });

    // Pulsing glow (live markets pulse larger)
    this.map.addLayer({
      id: 'country-glow',
      type: 'circle',
      source: 'countries',
      maxzoom: 5,
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          1.5, ['case', ['==', ['get', 'isLive'], 1], 24, 14],
          4,   ['case', ['==', ['get', 'isLive'], 1], 48, 26],
          5,   0
        ],
        'circle-color': ['get', 'accent'],
        'circle-opacity': ['case', ['==', ['get', 'isLive'], 1], 0.2, 0.12],
        'circle-blur': 1
      }
    });

    // Core dot
    this.map.addLayer({
      id: 'country-dot',
      type: 'circle',
      source: 'countries',
      maxzoom: 5,
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          1.5, ['case', ['==', ['get', 'isLive'], 1], 7, 4],
          4,   ['case', ['==', ['get', 'isLive'], 1], 13, 8],
          5,   0
        ],
        'circle-color': ['get', 'accent'],
        'circle-opacity': 0.95,
        'circle-stroke-width': 2,
        'circle-stroke-color': '#FFFFFF'
      }
    });

    // Country label
    this.map.addLayer({
      id: 'country-label',
      type: 'symbol',
      source: 'countries',
      maxzoom: 5,
      layout: {
        'text-field': ['get', 'name'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 1.5, 10, 4, 15],
        'text-offset': [0, 1.8],
        'text-font': ['Noto Sans Regular'],
        'text-allow-overlap': false
      },
      paint: {
        'text-color': ['get', 'accent'],
        'text-halo-color': '#0a0e17',
        'text-halo-width': 2,
        'text-opacity': ['case', ['==', ['get', 'isLive'], 1], 1, 0.7]
      }
    });

    // Province boundaries (loaded from GeoJSON file)
    this.map.addSource('sa-provinces', {
      type: 'geojson',
      data: '/assets/geo/sa-provinces.geojson'
    });

    // Province fills — hidden at globe level, visible on zoom
    this.map.addLayer({
      id: 'sa-provinces-fill',
      type: 'fill',
      source: 'sa-provinces',
      minzoom: 4,
      paint: {
        'fill-color': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          '#D4AF37',
          '#D4AF37'
        ],
        'fill-opacity': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          0.25,
          0.08
        ]
      }
    });

    // Province borders
    this.map.addLayer({
      id: 'sa-provinces-border',
      type: 'line',
      source: 'sa-provinces',
      minzoom: 4,
      paint: {
        'line-color': '#D4AF37',
        'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.5, 6, 1.5, 8, 2],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.3, 6, 0.7, 8, 0.9]
      }
    });

    // Province labels
    this.map.addLayer({
      id: 'sa-provinces-labels',
      type: 'symbol',
      source: 'sa-provinces',
      minzoom: 5,
      maxzoom: 10,
      layout: {
        'text-field': ['get', 'name'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 7, 15],
        'text-font': ['Noto Sans Regular'],
        'text-allow-overlap': false
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': '#0a0e17',
        'text-halo-width': 2,
        'text-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 6, 1]
      }
    });
  }

  private setupInteractions(): void {
    if (!this.map) return;

    // Click any country dot → fly to that country (only live markets zoom in for now)
    this.map.on('click', 'country-dot', (e) => {
      if (!e.features || !e.features[0]) return;
      const props = e.features[0].properties;
      if (!props) return;
      const country = COUNTRIES.find(c => c.code === props['code']);
      if (!country) return;
      if (country.status === 'live') {
        this.flyToCountry(country.code);
      } else {
        // Coming-soon: gentle nudge toward the region so user sees it
        this.map!.flyTo({
          center: country.center,
          zoom: Math.max(3, country.zoom - 2),
          duration: 1800,
          essential: true
        });
      }
    });

    // Hover on country dot
    this.map.on('mouseenter', 'country-dot', () => {
      if (this.map) this.map.getCanvas().style.cursor = 'pointer';
    });
    this.map.on('mouseleave', 'country-dot', () => {
      if (this.map) this.map.getCanvas().style.cursor = '';
    });

    // Province hover effect using feature-state
    this.map.on('mousemove', 'sa-provinces-fill', (e) => {
      if (!this.map || !e.features || !e.features[0]) return;
      
      this.map.getCanvas().style.cursor = 'pointer';
      
      const featureId = e.features[0].id;
      if (this.hoveredProvinceId !== null && this.hoveredProvinceId !== String(featureId)) {
        this.map.setFeatureState(
          { source: 'sa-provinces', id: this.hoveredProvinceId },
          { hover: false }
        );
      }
      this.hoveredProvinceId = String(featureId);
      this.map.setFeatureState(
        { source: 'sa-provinces', id: this.hoveredProvinceId },
        { hover: true }
      );
    });

    this.map.on('mouseleave', 'sa-provinces-fill', () => {
      if (!this.map) return;
      this.map.getCanvas().style.cursor = '';
      if (this.hoveredProvinceId !== null) {
        this.map.setFeatureState(
          { source: 'sa-provinces', id: this.hoveredProvinceId },
          { hover: false }
        );
        this.hoveredProvinceId = null;
      }
    });

    // Click province → zoom in
    this.map.on('click', 'sa-provinces-fill', (e) => {
      if (!e.features || !e.features[0]) return;
      const props = e.features[0].properties;
      if (props) {
        const province = SA_PROVINCES.find(p => p.name === props['name']);
        if (province) {
          this.flyToProvince(province.code);
        }
      }
    });

    // Drawing mode: click on empty map to add vertices
    this.map.on('click', (e) => {
      if (!this.isDrawingMode()) return;
      // Don't add vertex if clicking on an existing interactive layer
      const features = this.map!.queryRenderedFeatures(e.point, {
        layers: ['country-dot', 'country-glow', 'sa-provinces-fill', 'property-dot']
      });
      if (features && features.length > 0) return;

      this.addDrawingVertex([e.lngLat.lng, e.lngLat.lat]);
    });
  }

  private setupZoomTracking(): void {
    if (!this.map) return;

    this.map.on('zoom', () => {
      if (!this.map) return;
      const z = this.map.getZoom();

      if (z < 4) {
        this.currentZoom.set('globe');
        this.activeProvince.set(null);
      } else if (z < 7) {
        this.currentZoom.set('country');
        this.activeProvince.set(null);
      } else if (z < 11) {
        this.currentZoom.set('province');
      } else {
        this.currentZoom.set('city');
      }
    });
  }

  /** 
   * Add or update property markers on the map using MapLibre layer sources.
   * Markers are proper map-linked circles/symbols that scale with zoom.
   */
  addPropertyNode(propertyId: string, lat: number, lng: number, title = '', price = 0, type = 'residential'): void {
    const marker: PropertyMarker = {
      id: propertyId,
      coordinates: [lng, lat],
      title,
      price,
      type
    };

    this.markers.update(m => {
      const idx = m.findIndex(x => x.id === propertyId);
      if (idx >= 0) {
        // Update existing
        const updated = [...m];
        updated[idx] = marker;
        return updated;
      }
      return [...m, marker];
    });

    this.refreshPropertyLayer();
  }

  removePropertyNode(propertyId: string): void {
    this.markers.update(m => m.filter(x => x.id !== propertyId));
    this.refreshPropertyLayer();
  }

  clearPropertyNodes(): void {
    this.markers.set([]);
    this.refreshPropertyLayer();
  }

  /** Build / rebuild the property markers GeoJSON source + layers */
  private refreshPropertyLayer(): void {
    if (!this.map) return;

    const allMarkers = this.markers();

    const geojson: any = {
      type: 'FeatureCollection',
      features: allMarkers.map(m => ({
        type: 'Feature',
        id: m.id,
        properties: {
          id: m.id,
          title: m.title,
          price: m.price,
          type: m.type,
          priceLabel: this.formatPrice(m.price)
        },
        geometry: {
          type: 'Point',
          coordinates: m.coordinates
        }
      }))
    };

    // Create or update source
    const source = this.map.getSource('properties') as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(geojson);
    } else {
      this.map.addSource('properties', { type: 'geojson', data: geojson });
      this.addPropertyLayers();
    }
  }

  private addPropertyLayers(): void {
    if (!this.map) return;

    // Outer glow (visible at mid zoom)
    this.map.addLayer({
      id: 'property-glow',
      type: 'circle',
      source: 'properties',
      minzoom: 6,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 8, 10, 14, 14, 22],
        'circle-color': '#D4AF37',
        'circle-opacity': 0.15,
        'circle-blur': 1
      }
    });

    // Core dot with type-based color
    this.map.addLayer({
      id: 'property-dot',
      type: 'circle',
      source: 'properties',
      minzoom: 6,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 4, 10, 7, 14, 10],
        'circle-color': [
          'match',
          ['get', 'type'],
          'luxury', '#FFD700',
          'commercial', '#64B4FF',
          'land', '#4CAF50',
          '#D4AF37'
        ],
        'circle-opacity': 0.9,
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 7, 1, 10, 2],
        'circle-stroke-color': '#FFFFFF'
      }
    });

    // Labels with price (visible at closer zoom)
    this.map.addLayer({
      id: 'property-labels',
      type: 'symbol',
      source: 'properties',
      minzoom: 9,
      layout: {
        'text-field': ['get', 'priceLabel'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 9, 10, 12, 13],
        'text-offset': [0, 1.2],
        'text-anchor': 'top',
        'text-font': ['Noto Sans Regular'],
        'text-allow-overlap': false
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': '#0a0e17',
        'text-halo-width': 2
      }
    });

    // Click handler
    this.map.on('click', 'property-dot', (e) => {
      if (!e.features || !e.features[0]) return;
      const props = e.features[0].properties;
      if (!props) return;
      const id = props['id'];
      const marker = this.markers().find(m => m.id === id);
      if (marker) {
        this.selectedMarker.set(marker);
        this.map!.flyTo({
          center: marker.coordinates,
          zoom: 14,
          pitch: 55,
          duration: 1200
        });
      }
    });

    // Hover cursor
    this.map.on('mouseenter', 'property-dot', () => {
      if (this.map) this.map.getCanvas().style.cursor = 'pointer';
    });
    this.map.on('mouseleave', 'property-dot', () => {
      if (this.map) this.map.getCanvas().style.cursor = '';
    });
  }

  private formatPrice(price: number): string {
    if (price >= 1000000) return `R${(price / 1000000).toFixed(1)}M`;
    if (price >= 1000) return `R${(price / 1000).toFixed(0)}K`;
    return `R${price}`;
  }

  // Navigation methods
  flyToSouthAfrica(): void {
    if (!this.map) return;
    this.map.flyTo({
      center: SA_CENTER,
      zoom: 5.5,
      pitch: 35,
      bearing: 0,
      duration: 3000,
      essential: true
    });
  }

  flyToProvince(provinceCode: string): void {
    const province = SA_PROVINCES.find(p => p.code === provinceCode);
    if (province && this.map) {
      this.activeProvince.set(provinceCode);
      this.map.flyTo({
        center: province.center,
        zoom: province.zoom,
        pitch: 50,
        bearing: -10,
        duration: 2000,
        essential: true
      });
    }
  }

  flyToLocation(lng: number, lat: number, zoom = 14): void {
    if (this.map) {
      this.map.flyTo({
        center: [lng, lat],
        zoom,
        pitch: 60,
        bearing: -20,
        duration: 1500,
        essential: true
      });
    }
  }

  /** Fly to any registered country by ISO code. */
  flyToCountry(countryCode: string): void {
    const country = COUNTRIES.find(c => c.code === countryCode);
    if (!country || !this.map) return;
    this.map.flyTo({
      center: country.center,
      zoom: country.zoom,
      pitch: 35,
      bearing: 0,
      duration: 3000,
      essential: true
    });
  }

  /**
   * Cinematic two-stage fly-in to a specific property for the "virtual view"
   * experience launched from the properties list.
   * Stage 1: swing past the country, Stage 2: drop into the property at street level.
   */
  focusOnProperty(lng: number, lat: number): void {
    if (!this.map) return;

    // Stage 1 – country-level swoop
    this.map.flyTo({
      center: [lng, lat],
      zoom: 5,
      pitch: 20,
      bearing: 0,
      duration: 1400,
      essential: true
    });

    // Stage 2 – drop in to property level
    window.setTimeout(() => {
      if (!this.map) return;
      this.map.flyTo({
        center: [lng, lat],
        zoom: 16,
        pitch: 65,
        bearing: -25,
        duration: 2200,
        essential: true
      });
    }, 1500);
  }

  /** Exposed to templates/components so they can wait before requesting focus. */
  isMapReady(): boolean {
    return this.isLoaded();
  }

  resetView(): void {
    if (this.map) {
      this.activeProvince.set(null);
      this.map.flyTo({
        center: [25, 10],
        zoom: 2,
        pitch: 0,
        bearing: 0,
        duration: 2500
      });
    }
  }

  zoomIn(): void {
    if (this.map) this.map.zoomIn({ duration: 300 });
  }

  zoomOut(): void {
    if (this.map) this.map.zoomOut({ duration: 300 });
  }

  togglePitch(): void {
    if (this.map) {
      const currentPitch = this.map.getPitch();
      this.map.easeTo({
        pitch: currentPitch > 0 ? 0 : 60,
        duration: 500
      });
    }
  }

  // ==================== POLYGON DRAWING ====================

  startDrawingMode(): void {
    if (!this.map) return;
    this.isDrawingMode.set(true);
    this.drawingVertices.set([]);
    this.map.getCanvas().style.cursor = 'crosshair';
    this.refreshDrawingLayers();
  }

  stopDrawingMode(): void {
    this.isDrawingMode.set(false);
    this.drawingVertices.set([]);
    if (this.map) {
      this.map.getCanvas().style.cursor = '';
      this.removeDrawingLayers();
    }
  }

  finishDrawing(): [number, number][] | null {
    const verts = this.drawingVertices();
    if (verts.length < 3) return null;
    const closed = [...verts, verts[0]];
    this.stopDrawingMode();
    return closed;
  }

  undoLastVertex(): void {
    const verts = this.drawingVertices();
    if (verts.length > 0) {
      this.drawingVertices.set(verts.slice(0, -1));
      this.refreshDrawingLayers();
    }
  }

  addDrawingVertex(coord: [number, number]): void {
    if (!this.isDrawingMode()) return;
    this.drawingVertices.update(v => [...v, coord]);
    this.refreshDrawingLayers();
  }

  private refreshDrawingLayers(): void {
    if (!this.map) return;

    const verts = this.drawingVertices();
    const geojson: any = {
      type: 'FeatureCollection',
      features: []
    };

    // Polygon fill + line (only when 2+ vertices)
    if (verts.length >= 2) {
      const ring = [...verts];
      if (verts.length >= 3) ring.push(verts[0]); // close polygon

      geojson.features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: ring }
      });
    }

    if (verts.length >= 3) {
      const ring = [...verts, verts[0]];
      geojson.features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [ring] }
      });
    }

    // Vertex points
    geojson.features.push(...verts.map((v, i) => ({
      type: 'Feature',
      properties: { index: i + 1 },
      geometry: { type: 'Point', coordinates: v }
    })));

    const source = this.map.getSource('drawing') as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(geojson);
    } else {
      this.map.addSource('drawing', { type: 'geojson', data: geojson });
      this.addDrawingLayers();
    }
  }

  private addDrawingLayers(): void {
    if (!this.map) return;

    // Fill
    this.map.addLayer({
      id: 'draw-polygon-fill',
      type: 'fill',
      source: 'drawing',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: {
        'fill-color': '#D4AF37',
        'fill-opacity': 0.15
      }
    });

    // Line
    this.map.addLayer({
      id: 'draw-polygon-line',
      type: 'line',
      source: 'drawing',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: {
        'line-color': '#D4AF37',
        'line-width': 2,
        'line-dasharray': [2, 2]
      }
    });

    // Vertices
    this.map.addLayer({
      id: 'draw-vertex-points',
      type: 'circle',
      source: 'drawing',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': 6,
        'circle-color': '#D4AF37',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#FFFFFF'
      }
    });

    // Vertex labels (index numbers)
    this.map.addLayer({
      id: 'draw-vertex-labels',
      type: 'symbol',
      source: 'drawing',
      filter: ['==', ['geometry-type'], 'Point'],
      layout: {
        'text-field': ['get', 'index'],
        'text-size': 11,
        'text-offset': [0, -1.2],
        'text-anchor': 'bottom',
        'text-font': ['Noto Sans Regular']
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': '#0a0e17',
        'text-halo-width': 2
      }
    });
  }

  private removeDrawingLayers(): void {
    if (!this.map) return;
    ['draw-polygon-fill', 'draw-polygon-line', 'draw-vertex-points', 'draw-vertex-labels'].forEach(id => {
      if (this.map!.getLayer(id)) this.map!.removeLayer(id);
    });
    if (this.map.getSource('drawing')) this.map.removeSource('drawing');
  }

  dispose(): void {
    if (this.map) {
      // Remove drawing layers
      this.removeDrawingLayers();
      // Remove property layers
      ['property-glow', 'property-dot', 'property-labels'].forEach(id => {
        if (this.map!.getLayer(id)) this.map!.removeLayer(id);
      });
      if (this.map.getSource('properties')) this.map.removeSource('properties');
      this.map.remove();
      this.map = null;
    }
  }

  onResize(): void {
    if (this.map) this.map.resize();
  }
}
