import { Component, OnInit, OnDestroy, ElementRef, ViewChild, AfterViewInit, signal, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GlobeService, SA_PROVINCES, ZoomLevel } from '@core/services/globe.service';
import { PropertyService } from '@core/services/property.service';
import { GlobeLoaderComponent } from '@shared/globe-loader/globe-loader.component';
import { PropertyCreationModalComponent, PolygonData } from '@shared/property-creation-modal/property-creation-modal.component';
import { Property } from '@core/models/property.models';

@Component({
  selector: 'app-globe',
  standalone: true,
  imports: [CommonModule, GlobeLoaderComponent, PropertyCreationModalComponent],
  templateUrl: './globe.component.html',
  styleUrl: './globe.component.scss'
})
export class GlobeComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('globeContainer', { static: false }) globeContainer!: ElementRef<HTMLDivElement>;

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

  constructor(
    private globeService: GlobeService,
    private propertyService: PropertyService
  ) {}

  ngOnInit(): void {}

  ngAfterViewInit(): void {
    this.initializeGlobe();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.globeService.onResize();
  }

  private async initializeGlobe(): Promise<void> {
    if (!this.globeContainer) return;

    try {
      this.loadingStatus.set('Initializing 3D globe...');
      this.loadingProgress.set(15);
      await this.delay(200);

      this.loadingStatus.set('Rendering Earth...');
      this.loadingProgress.set(35);
      await this.globeService.initializeGlobe(this.globeContainer.nativeElement);

      this.loadingStatus.set('Loading South Africa boundaries...');
      this.loadingProgress.set(60);
      await this.delay(400);

      this.loadingStatus.set('Placing property markers...');
      this.loadingProgress.set(80);
      this.loadProperties();
      await this.delay(300);

      this.loadingStatus.set('Ready to explore...');
      this.loadingProgress.set(100);
      await this.delay(500);

      this.isLoading.set(false);
    } catch (error) {
      console.error('Globe initialization failed:', error);
      this.loadingStatus.set('Failed to load globe. Please refresh.');
    }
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
    this.globeService.dispose();
  }
}
