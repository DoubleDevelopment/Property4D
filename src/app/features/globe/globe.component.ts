import { Component, OnInit, OnDestroy, ElementRef, ViewChild, AfterViewInit, signal, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { GlobeService, SA_PROVINCES, ZoomLevel } from '@core/services/globe.service';
import { PropertyService } from '@core/services/property.service';
import { GlobeLoaderComponent } from '@shared/globe-loader/globe-loader.component';
import { PropertyCreationModalComponent, PolygonData } from '@shared/property-creation-modal/property-creation-modal.component';
import { Globe3dComponent, Globe3dMarker } from '@shared/globe-3d/globe-3d.component';
import { Property } from '@core/models/property.models';
import { firstValueFrom } from 'rxjs';

type ViewMode = 'space' | 'ground';

@Component({
  selector: 'app-globe',
  standalone: true,
  imports: [CommonModule, GlobeLoaderComponent, PropertyCreationModalComponent, Globe3dComponent],
  templateUrl: './globe.component.html',
  styleUrl: './globe.component.scss'
})
export class GlobeComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('globeContainer', { static: false }) globeContainer!: ElementRef<HTMLDivElement>;
  @ViewChild(Globe3dComponent)                    globe3d?: Globe3dComponent;

  /** Two-mode globe: 'space' = Three.js 3D Earth, 'ground' = MapLibre street view */
  viewMode = signal<ViewMode>('space');
  /** Tracks whether MapLibre has ever been initialised so we only do it once. */
  private mapLibreInitialised = false;

  /** Space-view markers. Currently ZA only — user scope: "only ZA for now". */
  spaceMarkers: Globe3dMarker[] = [
    { id: 'ZA', lat: -28.4793, lng: 24.9916, label: 'South Africa', color: 0xd4af37 }
  ];

  // Loading state
  isLoading = signal(true);
  loadingStatus = signal('Initializing globe...');
  loadingProgress = signal(0);

  // Province data for template
  provinces = SA_PROVINCES;

  // Reactive zoom level from service
  get zoomLevel(): ZoomLevel { return this.globeService.currentZoom$(); }
  get activeProvince(): string | null { return this.globeService.activeProvince$(); }

  // Drawing mode (read from service signals via getters)
  get isDrawingMode() { return this.globeService.isDrawingMode$(); }
  get drawingMeasurements() { return this.globeService.drawingMeasurements$(); }
  get vertexCount() { return this.globeService.drawingVertices$().length; }

  // Modal state
  showCreationModal = signal(false);
  polygonData: PolygonData | null = null;

  // Focused property from query params (when user clicked "View on Globe")
  focusedProperty = signal<Property | null>(null);

  private route = inject(ActivatedRoute);

  constructor(
    private globeService: GlobeService,
    private propertyService: PropertyService
  ) {}

  ngOnInit(): void {}

  async ngAfterViewInit(): Promise<void> {
    // If the user came in via ?focus=<id>, we go straight to ground mode.
    const focusId = this.route.snapshot.queryParamMap.get('focus');
    if (focusId) {
      this.viewMode.set('ground');
      // Wait a tick so the globeContainer div is rendered
      setTimeout(() => this.initGroundView(focusId), 50);
    } else {
      // Space view is the default — the Globe3dComponent renders itself.
      this.loadingStatus.set('Rendering Earth…');
      this.loadingProgress.set(90);
      await this.delay(600);
      this.loadingProgress.set(100);
      await this.delay(300);
      this.isLoading.set(false);
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.mapLibreInitialised) this.globeService.onResize();
  }

  /**
   * Lazily bring MapLibre online when the user descends from the 3D globe
   * (or lands via ?focus=<id>).
   */
  private async initGroundView(focusPropertyId?: string | null): Promise<void> {
    this.isLoading.set(true);
    this.loadingProgress.set(0);
    this.loadingStatus.set('Entering atmosphere…');

    // Wait one microtask so #globeContainer is in the DOM after mode switch
    await this.delay(30);

    if (!this.globeContainer) {
      console.error('globeContainer not available when entering ground view');
      return;
    }

    try {
      if (!this.mapLibreInitialised) {
        this.loadingStatus.set('Loading street-level map…');
        this.loadingProgress.set(35);
        await this.globeService.initializeGlobe(this.globeContainer.nativeElement);
        this.mapLibreInitialised = true;

        this.loadingStatus.set('Placing property markers…');
        this.loadingProgress.set(75);
        this.loadProperties();
        await this.delay(200);
      }

      this.loadingStatus.set('Ready to explore…');
      this.loadingProgress.set(100);
      await this.delay(350);
      this.isLoading.set(false);

      if (focusPropertyId) {
        await this.focusOnPropertyId(focusPropertyId);
      } else {
        // Default: fly to the flagship market
        this.globeService.flyToSouthAfrica();
      }
    } catch (error) {
      console.error('Ground view init failed:', error);
      this.loadingStatus.set('Failed to load map. Please refresh.');
    }
  }

  /** Switch from the 3D globe to the street-level map. */
  async enterGroundView(): Promise<void> {
    if (this.viewMode() === 'ground') return;
    this.viewMode.set('ground');
    await this.initGroundView();
  }

  /** Return to the 3D space globe. */
  enterSpaceView(): void {
    if (this.viewMode() === 'space') return;
    this.viewMode.set('space');
    this.focusedProperty.set(null);
    // Re-arm the 3D globe's atmosphere-entry detector so the user can dive in again
    setTimeout(() => this.globe3d?.resetAtmosphereEntry(), 100);
  }

  /** Called when user clicks a marker on the 3D globe. */
  onSpaceMarkerClick(marker: Globe3dMarker): void {
    if (marker.id === 'ZA') this.enterGroundView();
  }

  /**
   * Seamless transition: the 3D globe fires this when the user has zoomed in
   * close enough that clouds are dense and we're conceptually "in the atmosphere".
   * We descend into MapLibre, centered on the lat/lng the user was looking at.
   */
  async onAtmosphereEntered(coords: { lat: number; lng: number }): Promise<void> {
    if (this.viewMode() !== 'space') return;
    // Swap to ground view; initGroundView will boot MapLibre + fly to the coords
    this.viewMode.set('ground');
    await this.initGroundView();
    this.globeService.flyToLocation(coords.lng, coords.lat, 9);
  }

  private async focusOnPropertyId(focusId: string): Promise<void> {
    try {
      const property = await firstValueFrom(this.propertyService.getPropertyById(focusId));
      if (!property) return;
      this.focusedProperty.set(property);
      // Small delay so the loader fade-out completes first
      setTimeout(() => {
        this.globeService.focusOnProperty(property.coordinates.lng, property.coordinates.lat);
      }, 250);
    } catch (e) {
      console.warn('Could not focus on property', focusId, e);
    }
  }

  dismissFocusedProperty(): void {
    this.focusedProperty.set(null);
  }

  private loadProperties(): void {
    this.propertyService.getProperties().subscribe(properties => {
      properties.forEach(property => {
        this.globeService.addPropertyNode(
          property.id,
          property.coordinates.lat,
          property.coordinates.lng,
          property.title,
          property.price,
          property.type
        );
      });
    });
  }

  // UI Control methods
  onZoomIn(): void { this.globeService.zoomIn(); }
  onZoomOut(): void { this.globeService.zoomOut(); }
  onResetView(): void { this.globeService.resetView(); }
  onTogglePitch(): void { this.globeService.togglePitch(); }
  onFlyToSA(): void { this.globeService.flyToSouthAfrica(); }
  onProvinceClick(provinceCode: string): void { this.globeService.flyToProvince(provinceCode); }

  // Drawing controls
  onStartDrawing(): void { this.globeService.startDrawingMode(); }
  onCancelDrawing(): void { this.globeService.stopDrawingMode(); }
  onUndoVertex(): void { this.globeService.undoLastVertex(); }

  onFinishDrawing(): void {
    const coords = this.globeService.finishDrawing();
    if (coords) {
      const measurements = this.globeService.drawingMeasurements$();
      this.polygonData = {
        coordinates: coords,
        areaSqm: measurements.areaSqm,
        perimeterM: measurements.perimeterM,
        areaFormatted: measurements.areaFormatted,
        perimeterFormatted: measurements.perimeterFormatted
      };
      this.showCreationModal.set(true);
    }
  }

  onModalClose(): void {
    this.showCreationModal.set(false);
    this.polygonData = null;
  }

  onPropertyCreated(property: Property): void {
    this.showCreationModal.set(false);
    this.polygonData = null;
    // Add the new property to the map
    this.globeService.addPropertyNode(
      property.id,
      property.coordinates.lat,
      property.coordinates.lng,
      property.title,
      property.price,
      property.type
    );
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  ngOnDestroy(): void {
    if (this.mapLibreInitialised) this.globeService.dispose();
  }
}
