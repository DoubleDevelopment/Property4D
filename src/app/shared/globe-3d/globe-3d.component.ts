import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  Output,
  ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface Globe3dMarker {
  id: string;
  lat: number;
  lng: number;
  label?: string;
  color?: number;   // hex 0xRRGGBB
  /** Extra payload passed back on click (any domain data) */
  data?: unknown;
}

/**
 * Custom Three.js 3D Earth — Property4D's own globe.
 *
 * Renders:
 *  - Textured Earth sphere (day map + optional normal / specular / clouds)
 *  - Atmospheric fresnel glow shader
 *  - Directional sun + ambient fill lighting
 *  - Auto-rotation until user interacts
 *  - OrbitControls: drag to spin, wheel to zoom
 *  - Glowing lat/lng markers (country pin + property pins)
 *
 * Textures are expected at /assets/earth/. If they're missing, the globe
 * falls back to a procedural blue sphere so the UI still works.
 */
@Component({
  selector: 'app-globe-3d',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="globe-3d-host" #host>
      <canvas #canvas class="globe-canvas"></canvas>
      <div class="globe-3d-vignette"></div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      position: relative;
      background: radial-gradient(ellipse at center, #0a0e17 0%, #04060a 70%, #000 100%);
    }
    .globe-3d-host {
      position: absolute;
      inset: 0;
      overflow: hidden;
    }
    .globe-canvas {
      display: block;
      width: 100%;
      height: 100%;
      cursor: grab;
    }
    .globe-canvas:active { cursor: grabbing; }
    .globe-3d-vignette {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(ellipse at center, transparent 60%, rgba(0, 0, 0, 0.5) 100%);
    }
  `]
})
export class Globe3dComponent implements AfterViewInit, OnDestroy {
  @ViewChild('host', { static: true })   hostRef!: ElementRef<HTMLDivElement>;
  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  /** Markers to render on the sphere. Hot — setter re-syncs the scene. */
  @Input()
  set markers(value: Globe3dMarker[]) {
    this._markers = value ?? [];
    if (this.isInitialized) this.rebuildMarkers();
  }
  get markers(): Globe3dMarker[] { return this._markers; }
  private _markers: Globe3dMarker[] = [];

  @Input() autoRotate = true;
  @Input() autoRotateSpeed = 0.15; // radians per second (clouds drift at this pace)
  /** The place the globe opens on and keeps in view while idle (South Africa, the flagship market). */
  @Input() focusLat = -29;
  @Input() focusLng = 25;

  /**
   * When false, OrbitControls are disabled so the page can scroll over the
   * canvas (a scroll-driven section must not hijack the wheel). Toggling at
   * runtime is supported.
   */
  @Input()
  set interactive(value: boolean) {
    this._interactive = value;
    if (this.controls) this.controls.enabled = value;
  }
  get interactive(): boolean { return this._interactive; }
  private _interactive = true;

  /** Emits a marker's id when the user clicks its pin on the sphere. */
  @Output() markerClick = new EventEmitter<Globe3dMarker>();

  /**
   * Fires once when the user zooms in close enough to "enter the atmosphere".
   * The parent can then transition to street-level (MapLibre) at these coords.
   * Payload is the lat/lng the camera is pointed at.
   */
  @Output() atmosphereEntered = new EventEmitter<{ lat: number; lng: number }>();

  /** Distance at which atmosphereEntered fires (camera-from-origin, radius=1 units). */
  @Input() atmosphereEntryDistance = 1.18;

  // --- Three.js primitives ---
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private controls!: OrbitControls;

  private earth!: THREE.Mesh;
  private clouds?: THREE.Mesh;
  private cloudsMat?: THREE.MeshPhongMaterial;
  private atmosphere?: THREE.Mesh;

  private markerGroup = new THREE.Group();
  private markerMeshes: { mesh: THREE.Mesh; marker: Globe3dMarker }[] = [];

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private animationId = 0;
  private lastTimeMs = 0;
  private isInitialized = false;
  private userInteracting = false;
  /** Earth's Y rotation that puts the focus longitude in front of the camera. */
  private baseRotY = 0;
  /** Idle sway clock: only runs while nobody is dragging, so the sway never jumps. */
  private swayTime = 0;
  private atmosphereEntryFired = false;

  private static readonly EARTH_RADIUS = 1;

  ngAfterViewInit(): void {
    this.initScene();
    this.loadEarthTextures();
    this.initLighting();
    this.initAtmosphere();
    this.initStarfield();
    this.initControls();
    this.scene.add(this.markerGroup);
    this.rebuildMarkers();
    this.isInitialized = true;
    this.startRenderLoop();
    // The frame can change size without the window resizing (layout settling, a page transition, a panel opening):
    // without this the globe keeps its first aspect ratio and draws as an oval.
    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.hostRef.nativeElement);
  }

  private resizeObserver?: ResizeObserver;

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    cancelAnimationFrame(this.animationId);
    this.renderer?.dispose();
    this.controls?.dispose();
    this.scene?.traverse(obj => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (mat) {
        if (Array.isArray(mat)) mat.forEach(m => m.dispose());
        else (mat as THREE.Material).dispose();
      }
    });
  }

  // ==================== SETUP ====================

  private initScene(): void {
    const { clientWidth: w, clientHeight: h } = this.hostRef.nativeElement;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.01, 1000);
    // Look from a little south of the equator so the focus (SA, ~29°S) sits mid-screen, not low on the disc
    const elev = THREE.MathUtils.degToRad(Math.max(-35, Math.min(35, this.focusLat * 0.6)));
    this.camera.position.set(0, 3.2 * Math.sin(elev), 3.2 * Math.cos(elev));

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvasRef.nativeElement,
      antialias: true,
      alpha: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
  }

  private loadEarthTextures(): void {
    // Procedural placeholder material — used while textures load or if missing
    const placeholderMaterial = new THREE.MeshPhongMaterial({
      color: 0x1b4a7a,
      emissive: 0x0a1420,
      specular: 0x334466,
      shininess: 12
    });

    const geometry = new THREE.SphereGeometry(Globe3dComponent.EARTH_RADIUS, 96, 96);
    this.earth = new THREE.Mesh(geometry, placeholderMaterial);
    // Face the focus market exactly (it used to be -PI/2, ~25° off SA, then the spin carried it away)
    const p = this.latLngToVector3(0, this.focusLng, 1);
    this.baseRotY = -Math.atan2(p.x, p.z);
    this.earth.rotation.y = this.baseRotY;
    this.markerGroup.rotation.y = this.baseRotY;
    this.scene.add(this.earth);

    const loader = new THREE.TextureLoader();

    // Day map — try user's filenames first, then the canonical names
    const dayMapCandidates = [
      '/assets/earth/earth4k.jpg',
      '/assets/earth/earth_day.jpg',
      '/assets/earth/earth.png'
    ];
    this.loadFirstAvailable(
      loader,
      dayMapCandidates,
      (tex, url) => {
        // eslint-disable-next-line no-console
        console.info('[Globe3d] Loaded earth texture:', url);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        const mat = new THREE.MeshPhongMaterial({
          map: tex,
          specular: new THREE.Color(0x223344),
          shininess: 22
        });
        this.tryApplyOptionalMap(loader, '/assets/earth/earth_normal.jpg', (t) => mat.normalMap = t);
        this.tryApplyOptionalMap(loader, '/assets/earth/earth_specular.jpg', (t) => mat.specularMap = t);
        this.earth.material = mat;
      },
      () => {
        console.warn(
          '[Globe3d] No earth texture found at any of:',
          dayMapCandidates,
          '— showing procedural blue sphere. Check src/assets/earth/ and restart ng serve.'
        );
      }
    );

    // Cloud layer (slightly larger sphere, transparent)
    loader.load(
      '/assets/earth/earth_clouds.jpg',
      (tex) => {
        const cloudGeo = new THREE.SphereGeometry(Globe3dComponent.EARTH_RADIUS * 1.01, 96, 96);
        this.cloudsMat = new THREE.MeshPhongMaterial({
          map: tex,
          transparent: true,
          opacity: 0.35, // base opacity — ramps up as camera approaches surface
          depthWrite: false
        });
        this.clouds = new THREE.Mesh(cloudGeo, this.cloudsMat);
        this.scene.add(this.clouds);
      }
    );
  }

  private tryApplyOptionalMap(
    loader: THREE.TextureLoader,
    url: string,
    apply: (tex: THREE.Texture) => void
  ): void {
    loader.load(url, (tex) => {
      apply(tex);
      (this.earth.material as THREE.MeshPhongMaterial).needsUpdate = true;
    }, undefined, () => { /* optional, ignore */ });
  }

  /** Walk a list of candidate URLs and use the first one that loads successfully. */
  private loadFirstAvailable(
    loader: THREE.TextureLoader,
    urls: string[],
    onSuccess: (tex: THREE.Texture, url: string) => void,
    onAllFailed?: () => void
  ): void {
    const tryNext = (idx: number) => {
      if (idx >= urls.length) {
        onAllFailed?.();
        return;
      }
      loader.load(
        urls[idx],
        (tex) => onSuccess(tex, urls[idx]),
        undefined,
        () => tryNext(idx + 1)
      );
    };
    tryNext(0);
  }

  private initLighting(): void {
    // Sun — directional light acts as our sun
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    // From behind the viewer's left shoulder, so the focus market (front of the globe) is in daylight and the
    // terminator falls off toward the right edge
    sun.position.copy(this.camera.position).normalize().multiplyScalar(5).add(new THREE.Vector3(-1.3, 0.5, 0));
    this.scene.add(sun);

    // Rim light — from behind/below, catches the Earth's edge toward the camera
    // for that classic "planet-in-space" silhouette highlight.
    const rim = new THREE.DirectionalLight(0x7fb3ff, 1.1);
    rim.position.set(-4, -1, -3);
    this.scene.add(rim);

    // Subtle top rim for a cinematic kicker
    const topRim = new THREE.DirectionalLight(0xffe8c2, 0.35);
    topRim.position.set(0, 5, -2);
    this.scene.add(topRim);

    // Soft fill so the night side isn't pitch black
    const fill = new THREE.AmbientLight(0x4477aa, 0.2);
    this.scene.add(fill);
  }

  private initAtmosphere(): void {
    // Fresnel-style atmosphere via a slightly larger sphere rendered back-faces only
    const atmGeo = new THREE.SphereGeometry(Globe3dComponent.EARTH_RADIUS * 1.12, 96, 96);
    const atmMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        void main() {
          float intensity = pow(0.65 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.0);
          gl_FragColor = vec4(0.35, 0.65, 1.0, 1.0) * intensity;
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false
    });
    this.atmosphere = new THREE.Mesh(atmGeo, atmMat);
    this.scene.add(this.atmosphere);
  }

  private initStarfield(): void {
    // Two layered starfields for parallax depth
    this.scene.add(this.buildStarLayer(4000, 30, 0.045, 0.9));   // distant/small
    this.scene.add(this.buildStarLayer(1500, 50, 0.09,  0.95));  // further/larger
    this.scene.add(this.buildStarLayer(300,  22, 0.14,  1.0));   // bright foreground stars
  }

  private buildStarLayer(count: number, radius: number, baseSize: number, baseOpacity: number): THREE.Points {
    const positions = new Float32Array(count * 3);
    const colors    = new Float32Array(count * 3);
    const sizes     = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Uniform point on sphere
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3]     = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);

      // Vary colour slightly (cool white → warm white → pale blue)
      const warmth = Math.random();
      const r = 0.9 + 0.1 * warmth;
      const g = 0.92 + 0.08 * warmth;
      const b = 1.0 - 0.08 * warmth;
      colors[i * 3]     = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;

      sizes[i] = baseSize * (0.4 + Math.random() * 1.2);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color',    new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: baseSize,
      sizeAttenuation: true,
      transparent: true,
      opacity: baseOpacity,
      vertexColors: true,
      depthWrite: false
    });

    return new THREE.Points(geo, mat);
  }

  private initControls(): void {
    this.controls = new OrbitControls(this.camera, this.canvasRef.nativeElement);
    this.controls.enabled = this._interactive;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    // Allow the camera almost onto the surface so atmosphere entry can fire
    this.controls.minDistance = 1.08;
    this.controls.maxDistance = 8;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.6;
    this.controls.zoomSpeed = 0.8;

    this.controls.addEventListener('start', () => { this.userInteracting = true; });
    this.controls.addEventListener('end',   () => { this.userInteracting = false; });
  }

  // ==================== MARKERS ====================

  private rebuildMarkers(): void {
    // Remove existing
    this.markerMeshes.forEach(({ mesh }) => {
      this.markerGroup.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    this.markerMeshes = [];

    // Add new
    for (const m of this._markers) {
      const color = m.color ?? 0xd4af37;
      const mesh = this.buildMarkerMesh(color);
      const pos = this.latLngToVector3(m.lat, m.lng, Globe3dComponent.EARTH_RADIUS * 1.015);
      mesh.position.copy(pos);
      mesh.lookAt(0, 0, 0);
      mesh.rotateX(Math.PI / 2);
      (mesh as any).userData = { markerId: m.id };
      this.markerGroup.add(mesh);
      this.markerMeshes.push({ mesh, marker: m });
    }
  }

  private buildMarkerMesh(color: number): THREE.Mesh {
    // A gilded pin, not a glowing ball: a hairline needle standing off the surface, a small faceted head and a
    // thin ring on the ground. Sized for the far view and rescaled every frame to keep one size on screen
    // (see scaleMarkers), so the dive never swells them into blobs. Local -Y points away from the globe.
    const group = new THREE.Group() as unknown as THREE.Mesh;
    const gold = new THREE.MeshBasicMaterial({ color });

    const needleGeo = new THREE.CylinderGeometry(0.0009, 0.0009, 0.05, 6);
    const needle = new THREE.Mesh(needleGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 }));
    needle.position.y = -0.025;

    const headGeo = new THREE.OctahedronGeometry(0.0075, 0);
    const head = new THREE.Mesh(headGeo, gold);
    head.position.y = -0.052;

    const ringGeo = new THREE.RingGeometry(0.009, 0.0108, 40);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = Math.PI / 2;

    (group as unknown as THREE.Object3D).add(needle, head, ring);
    // Expose a geometry/material pair so the dispose loop works
    (group as any).geometry = headGeo;
    (group as any).material = gold;
    return group;
  }

  /** Keep every pin the same size on screen whatever the camera distance (far view = designed size). */
  private scaleMarkers(): void {
    const tmp = new THREE.Vector3();
    for (const { mesh } of this.markerMeshes) {
      mesh.getWorldPosition(tmp);
      const d = tmp.distanceTo(this.camera.position);
      mesh.scale.setScalar(THREE.MathUtils.clamp(d / 2.4, 0.04, 1.4));
    }
  }

  private latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
    const phi   = (90 - lat) * (Math.PI / 180);
    const theta = (lng + 180) * (Math.PI / 180);
    const x = -radius * Math.sin(phi) * Math.cos(theta);
    const z =  radius * Math.sin(phi) * Math.sin(theta);
    const y =  radius * Math.cos(phi);
    return new THREE.Vector3(x, y, z);
  }

  // ==================== INTERACTION ====================

  @HostListener('click', ['$event'])
  onCanvasClick(event: MouseEvent): void {
    if (!this.isInitialized) return;
    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    this.pointer.x =  ((event.clientX - rect.left) / rect.width)  * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top)  / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = this.markerMeshes.map(m => m.mesh);
    const intersects = this.raycaster.intersectObjects(meshes, true);
    if (intersects.length === 0) return;

    // Walk up to the marker parent group
    let obj: THREE.Object3D | null = intersects[0].object;
    while (obj && !(obj as any).userData?.markerId) obj = obj.parent;
    if (!obj) return;

    const markerId = (obj as any).userData.markerId as string;
    const hit = this.markerMeshes.find(m => m.marker.id === markerId);
    if (hit) this.markerClick.emit(hit.marker);
  }

  @HostListener('window:resize')
  onResize(): void {
    if (!this.isInitialized) return;
    const { clientWidth: w, clientHeight: h } = this.hostRef.nativeElement;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  // ==================== RENDER LOOP ====================

  private startRenderLoop(): void {
    const tick = (timeMs: number) => {
      const dt = this.lastTimeMs ? (timeMs - this.lastTimeMs) / 1000 : 0;
      this.lastTimeMs = timeMs;

      // Idle: a slow sway around the focus market instead of a full spin (a spin carried SA off to the far side
      // within seconds). Clouds keep drifting on their own.
      if (this.autoRotate && !this.userInteracting && this.earth) {
        this.swayTime += dt;
        this.earth.rotation.y = this.baseRotY + Math.sin(this.swayTime * 0.12) * 0.35;
        if (this.clouds) this.clouds.rotation.y += this.autoRotateSpeed * 0.4 * dt;
        // Rotate markers along with the earth so they stay pinned to geography
        this.markerGroup.rotation.y = this.earth.rotation.y;
      }

      // Distance-driven effects — clouds densify + atmosphere entry event
      const camDist = this.camera.position.length();
      this.updateCloudDensity(camDist);
      this.maybeFireAtmosphereEntry(camDist);

      this.controls.update();
      this.scaleMarkers();
      this.renderer.render(this.scene, this.camera);
      this.animationId = requestAnimationFrame(tick);
    };
    this.animationId = requestAnimationFrame(tick);
  }

  /** Cloud opacity ramps from 0.35 (far) → 0.9 (near), simulating diving into weather. */
  private updateCloudDensity(camDist: number): void {
    if (!this.cloudsMat) return;
    const far = 3.2;
    const near = 1.15;
    const t = THREE.MathUtils.clamp((far - camDist) / (far - near), 0, 1);
    this.cloudsMat.opacity = 0.35 + t * 0.55;
  }

  /** Fire exactly once per entry when camera dives below the threshold. */
  private maybeFireAtmosphereEntry(camDist: number): void {
    if (this.atmosphereEntryFired) return;
    if (camDist > this.atmosphereEntryDistance) return;

    const latLng = this.getFocusedLatLng();
    if (!latLng) return;

    this.atmosphereEntryFired = true;
    this.atmosphereEntered.emit(latLng);
  }

  /** Arm the detector again after the parent has returned to space view. */
  resetAtmosphereEntry(): void {
    this.atmosphereEntryFired = false;
  }

  /**
   * Convert the world point currently under the camera back to lat/lng,
   * accounting for the earth's current rotation around Y.
   * This is the inverse of `latLngToVector3`.
   */
  private getFocusedLatLng(): { lat: number; lng: number } | null {
    if (!this.earth) return null;
    // Camera looks at origin; the surface point closest to the camera is
    // camera.position.normalize() * radius.
    const worldPoint = this.camera.position.clone().normalize()
      .multiplyScalar(Globe3dComponent.EARTH_RADIUS);

    // Undo the earth's current rotation around Y to get the model-space point
    const earthYaw = this.earth.rotation.y;
    const cos = Math.cos(-earthYaw);
    const sin = Math.sin(-earthYaw);
    const lx =  worldPoint.x * cos + worldPoint.z * sin;
    const ly =  worldPoint.y;
    const lz = -worldPoint.x * sin + worldPoint.z * cos;

    const r = Globe3dComponent.EARTH_RADIUS;
    const lat = 90 - (Math.acos(THREE.MathUtils.clamp(ly / r, -1, 1)) * 180 / Math.PI);
    const theta = Math.atan2(lz, -lx); // radians
    let lng = theta * 180 / Math.PI - 180;
    if (lng < -180) lng += 360;
    if (lng > 180)  lng -= 360;
    return { lat, lng };
  }

  // ==================== PUBLIC API ====================

  /**
   * Scroll-driven dive. `progress` 0 = wide orbit, 1 = just above the
   * atmosphere over `lat`/`lng`. Accounts for the planet's current spin so the
   * target stays under the camera even if autoRotate ran before the dive began.
   * Never crosses `atmosphereEntryDistance`, so it won't trigger the entry event.
   */
  setDive(progress: number, lat: number, lng: number, farDistance = 3.4, nearDistance = 1.28): void {
    if (!this.camera || !this.earth) return;
    const t = THREE.MathUtils.clamp(progress, 0, 1);
    const eased = t * t * (3 - 2 * t);
    const distance = THREE.MathUtils.lerp(farDistance, Math.max(nearDistance, this.atmosphereEntryDistance + 0.05), eased);
    const target = this.latLngToVector3(lat, lng, distance).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.earth.rotation.y);
    // Lift the far view slightly so the whole planet reads as a hero object.
    target.y += (1 - eased) * 0.35;
    this.camera.position.copy(target);
    this.camera.lookAt(0, 0, 0);
  }

  /**
   * Smoothly rotate+zoom the camera so the given lat/lng faces the camera.
   * Used by the 'View on Globe' virtual-view flow.
   */
  focusOn(lat: number, lng: number, targetDistance = 1.8): void {
    const target = this.latLngToVector3(lat, lng, targetDistance);
    // Small easing using raf
    const start = this.camera.position.clone();
    const end = target;
    const duration = 1600;
    const t0 = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(start, end, ease);
      this.camera.lookAt(0, 0, 0);
      if (t < 1) requestAnimationFrame(step);
    };
    step();
  }
}
