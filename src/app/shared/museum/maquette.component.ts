import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { parse } from '@loaders.gl/core';
import { MVTLoader } from '@loaders.gl/mvt';

/**
 * The city as a museum maquette: a disc of real streets cut out of OpenStreetMap and made as an architect's model.
 * Ivory porcelain buildings at their real heights, gold-inlaid roads, a black lacquer plinth with a gold rim,
 * the listing's own building gilded. Gallery light with soft shadows and ambient occlusion; it turns slowly
 * like a model on a turntable. Tiles: OpenFreeMap vector tiles (key-less), parsed with loaders.gl.
 */
@Component({
  selector: 'p4d-maquette',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #c></canvas>
    @if (state() === 'loading') { <span class="note label">Cutting the model…</span> }
    @if (state() === 'failed') { <span class="note label">The map tiles didn't load. The model will be back shortly.</span> }
    <span class="credit">© OpenStreetMap contributors · OpenFreeMap</span>
  `,
  styles: [`
    :host { display: block; position: relative; width: 100%; height: 100%; overflow: hidden; }
    canvas { width: 100%; height: 100%; display: block; outline: none; }
    .note { position: absolute; left: 50%; bottom: 12%; transform: translateX(-50%); color: rgba(236, 229, 211, 0.6); }
    .credit { position: absolute; right: 0.75rem; top: 0.6rem; font-size: 10px; color: rgba(236, 229, 211, 0.35); }
  `]
})
export class MaquetteComponent implements AfterViewInit, OnDestroy {
  @ViewChild('c', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() lat = -26.1068;
  @Input() lng = 28.0527;
  /** Radius of the disc cut from the city, in metres. */
  @Input() radius = 420;
  /** Gild the building at the centre (the listing). */
  @Input() gildCentre = true;
  /** Turntable speed, degrees per second. */
  @Input() turn = 3;
  /** Let the visitor drag the model round. */
  @Input() interactive = true;
  /** Camera height angle in degrees. */
  @Input() elevation = 34;

  readonly state = signal<'loading' | 'ready' | 'failed'>('loading');

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly zone = inject(NgZone);
  private renderer?: THREE.WebGLRenderer;
  private composer?: EffectComposer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 1, 40000);
  private model = new THREE.Group();
  private city = new THREE.Group();
  private controls?: OrbitControls;
  private raf = 0;
  private last = 0;
  private rise = 0;
  private pin?: THREE.Mesh;
  private visible = true;
  private io?: IntersectionObserver;
  private ro?: ResizeObserver;
  private disposed = false;
  private still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.initScene();
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(this.host.nativeElement);
      this.io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible && !this.raf) this.raf = requestAnimationFrame(this.frame);
      }, { rootMargin: '120px' });
      this.io.observe(this.host.nativeElement);
      this.resize();
      this.raf = requestAnimationFrame(this.frame);
      this.build().catch(err => {
        console.warn('maquette', err);
        if (!this.disposed) this.zone.run(() => this.state.set('failed'));
      });
    });
  }

  ngOnDestroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.io?.disconnect();
    this.ro?.disconnect();
    this.controls?.dispose();
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(x => x.dispose()); else mat?.dispose();
    });
    this.composer?.dispose();
    this.renderer?.dispose();
  }

  // ---------------- scene ----------------
  private initScene(): void {
    const canvas = this.canvasRef.nativeElement;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.82;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;

    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;

    const R = this.radius;

    // gallery light: a warm key from high left with soft shadows, a cool fill, a little sky
    const key = new THREE.DirectionalLight(0xfff1dc, 1.9);
    key.position.set(-R * 1.4, R * 2.2, R * 0.9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera as THREE.OrthographicCamera;
    sc.left = sc.bottom = -R * 1.25; sc.right = sc.top = R * 1.25; sc.near = 1; sc.far = R * 6;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 1.2; key.shadow.radius = 4;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xbcd2ff, 0.35);
    fill.position.set(R * 1.6, R * 0.8, -R);
    this.scene.add(fill);
    this.scene.add(new THREE.HemisphereLight(0xfff4e2, 0x0a0a0c, 0.28));

    // the plinth: black lacquer drum with a gold rim
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(R * 1.05, R * 1.09, R * 0.09, 160),
      new THREE.MeshPhysicalMaterial({ color: 0x0b0b0d, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.18 })
    );
    plinth.position.y = -R * 0.045 - 0.4;
    plinth.receiveShadow = true;
    const top = new THREE.Mesh(
      new THREE.CircleGeometry(R * 1.05, 160).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color: 0x121214, roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.4 })
    );
    top.position.y = -0.35;
    top.receiveShadow = true;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(R * 1.05, R * 0.006, 12, 220).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xd8b45a, metalness: 1, roughness: 0.22 })
    );
    rim.position.y = -0.3;
    this.model.add(plinth, top, rim, this.city);
    this.scene.add(this.model);

    if (this.interactive) {
      const c = new OrbitControls(this.camera, canvas);
      c.target.set(0, R * 0.06, 0);
      c.enableDamping = true; c.dampingFactor = 0.07;
      c.enablePan = false;
      c.enableZoom = true; c.zoomSpeed = 0.6;
      c.minDistance = R * 1.4; c.maxDistance = R * 7;
      c.minPolarAngle = THREE.MathUtils.degToRad(18); c.maxPolarAngle = THREE.MathUtils.degToRad(72);
      c.rotateSpeed = 0.5;
      // the canvas should not eat page scrolling: zoom only while a modifier key is held
      canvas.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); }, { capture: true });
      this.controls = c;
    }

    const composer = new EffectComposer(r);
    composer.addPass(new RenderPass(this.scene, this.camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.45, 0.97));
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  private resize(): void {
    const r = this.renderer, el = this.host.nativeElement as HTMLElement;
    if (!r) return;
    const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
    r.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frameModel();
  }

  /** Place the camera so the whole plinth (and the towers on it) fits the frame, whatever its shape. */
  private frameModel(): void {
    const R = this.radius;
    const el = THREE.MathUtils.degToRad(this.elevation);
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const byWidth = (R * 1.18) / (t * this.camera.aspect);
    const byHeight = (R * 1.1 * Math.sin(el) + R * 0.42 * Math.cos(el)) / t;
    const dist = Math.max(byWidth, byHeight) + R * 0.3;
    const target = new THREE.Vector3(0, R * 0.08, 0);
    this.camera.position.set(0, target.y + Math.sin(el) * dist, Math.cos(el) * dist);
    this.camera.lookAt(target);
    this.controls?.target.copy(target);
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.visible || this.disposed) return;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;
    if (!this.still) this.model.rotation.y += THREE.MathUtils.degToRad(this.turn) * dt;
    // the model rises out of the plinth when it arrives
    if (this.state() === 'ready' && this.rise < 1) {
      this.rise = this.still ? 1 : Math.min(1, this.rise + dt / 1.8);
      const e = 1 - Math.pow(1 - this.rise, 3);
      this.city.scale.y = Math.max(0.001, e);
    }
    if (this.pin) this.pin.rotation.y += dt * 0.9;
    this.controls?.update();
    this.composer?.render();
    this.raf = requestAnimationFrame(this.frame);
  };

  // ---------------- the city ----------------
  private async build(): Promise<void> {
    const feats = await loadArea(this.lat, this.lng, this.radius * 1.25);
    if (this.disposed) return;
    const R = this.radius;
    const kx = 111320 * Math.cos(THREE.MathUtils.degToRad(this.lat)), ky = 110574;
    const P = (c: number[]) => new THREE.Vector2((c[0] - this.lng) * kx, (c[1] - this.lat) * ky);

    const porcelain = new THREE.MeshPhysicalMaterial({ color: 0xd9d2c4, roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.32, sheen: 0.2, sheenColor: new THREE.Color(0xfff6e0) });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd8b45a, metalness: 1, roughness: 0.24, emissive: 0x2a1a00, emissiveIntensity: 0.4 });
    const water = new THREE.MeshPhysicalMaterial({ color: 0x1a2e4a, roughness: 0.2, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 });
    const park = new THREE.MeshStandardMaterial({ color: 0x262e22, roughness: 0.95 });
    const roadMajor = new THREE.LineBasicMaterial({ color: 0xe2bf68, transparent: true, opacity: 0.95 });
    const roadMinor = new THREE.LineBasicMaterial({ color: 0xa8873a, transparent: true, opacity: 0.6 });
    for (const m of [water, park, roadMajor, roadMinor]) clipToDisc(m, R * 1.04);

    const blocks: THREE.BufferGeometry[] = [];
    const flats: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
    const major: number[] = [], minor: number[] = [];
    let gilded: { geo: THREE.BufferGeometry; score: number } | null = null;

    for (const f of feats) {
      const layer = f.properties?.layerName;
      const g = f.geometry;
      if (!g) continue;
      if (layer === 'building' && (g.type === 'Polygon' || g.type === 'MultiPolygon')) {
        const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
        const h = Math.max(4, Number(f.properties.render_height ?? f.properties.height ?? 9));
        const base = Math.max(0, Number(f.properties.render_min_height ?? 0));
        for (const rings of polys) {
          const outer = rings[0].map(P);
          const c = centroid(outer);
          if (c.length() > R) continue; // a clean circular cut, building by building
          const shape = new THREE.Shape(outer);
          for (const hole of rings.slice(1)) shape.holes.push(new THREE.Path(hole.map(P)));
          const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1, h - base), bevelEnabled: false, curveSegments: 1 });
          geo.rotateX(-Math.PI / 2);
          geo.translate(0, base, 0);
          // the piece: the building that contains the listing's point, else the tallest within 90 m of it
          const score = contains(outer, new THREE.Vector2(0, 0)) ? 1e9 : c.length() < 90 ? h : -1;
          if (this.gildCentre && score > (gilded?.score ?? 0)) {
            if (gilded) blocks.push(gilded.geo);
            gilded = { geo, score };
          } else {
            blocks.push(geo);
          }
        }
      } else if ((layer === 'water' || layer === 'park') && (g.type === 'Polygon' || g.type === 'MultiPolygon')) {
        const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
        for (const rings of polys) {
          const shape = new THREE.Shape(rings[0].map(P));
          for (const hole of rings.slice(1)) shape.holes.push(new THREE.Path(hole.map(P)));
          const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
          geo.translate(0, layer === 'water' ? 0.05 : 0.02, 0);
          flats.push({ geo, mat: layer === 'water' ? water : park });
        }
      } else if (layer === 'transportation' && (g.type === 'LineString' || g.type === 'MultiLineString')) {
        const cls = String(f.properties.class ?? '');
        if (['rail', 'transit', 'ferry', 'path', 'track'].includes(cls)) continue;
        const big = ['motorway', 'trunk', 'primary', 'secondary'].includes(cls);
        const lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
        for (const line of lines) {
          for (let i = 1; i < line.length; i++) {
            const a = P(line[i - 1]), b = P(line[i]);
            if (a.length() > R * 1.08 && b.length() > R * 1.08) continue;
            (big ? major : minor).push(a.x, 0.25, -a.y, b.x, 0.25, -b.y);
          }
        }
      }
    }

    if (blocks.length) {
      const merged = mergeGeometries(blocks.map(b => b.index ? b.toNonIndexed() : b), false);
      blocks.forEach(b => b.dispose());
      if (merged) {
        merged.computeVertexNormals();
        const mesh = new THREE.Mesh(merged, porcelain);
        mesh.castShadow = mesh.receiveShadow = true;
        this.city.add(mesh);
      }
    }
    if (gilded) {
      const mesh = new THREE.Mesh(gilded.geo, gold);
      mesh.castShadow = mesh.receiveShadow = true;
      this.city.add(mesh);
      // a hairline gold pin standing over the piece, so it reads from across the room
      gilded.geo.computeBoundingBox();
      const bb = gilded.geo.boundingBox!;
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2, top = bb.max.y;
      const len = R * 0.22;
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.0026, R * 0.0026, len, 8),
        new THREE.MeshBasicMaterial({ color: 0xe9c46a }));
      needle.position.set(cx, top + len / 2 + R * 0.01, cz);
      const head = new THREE.Mesh(new THREE.OctahedronGeometry(R * 0.032, 0), gold);
      head.position.set(cx, top + len + R * 0.045, cz);
      this.pin = head;
      this.city.add(needle, head);
    }
    for (const mat of [water, park]) {
      const geos = flats.filter(f => f.mat === mat).map(f => f.geo.index ? f.geo.toNonIndexed() : f.geo);
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      geos.forEach(g => g.dispose());
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.receiveShadow = mat === park; // shadow acne streaks on the glossy water otherwise
      this.city.add(m);
    }
    const lines = (arr: number[], mat: THREE.LineBasicMaterial) => {
      if (!arr.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      this.city.add(new THREE.LineSegments(geo, mat));
    };
    lines(minor, roadMinor);
    lines(major, roadMajor);

    this.city.scale.y = 0.001;
    this.zone.run(() => this.state.set(blocks.length || gilded ? 'ready' : 'failed'));
  }
}

// ---------------- helpers ----------------

/** Discard fragments outside the plinth's disc (water and parks are cut, not drawn to the horizon). */
function clipToDisc(mat: THREE.Material, radius: number): void {
  mat.onBeforeCompile = shader => {
    shader.uniforms['uDisc'] = { value: radius };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDiscXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDiscXZ = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDiscXZ;\nuniform float uDisc;')
      .replace('void main() {', 'void main() {\n  if (length(vDiscXZ) > uDisc) discard;');
  };
}

function centroid(pts: THREE.Vector2[]): THREE.Vector2 {
  const c = new THREE.Vector2();
  pts.forEach(p => c.add(p));
  return c.divideScalar(Math.max(1, pts.length));
}

function contains(poly: THREE.Vector2[], p: THREE.Vector2): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// ---------------- tiles ----------------
const Z = 14;
let tileUrl: Promise<string> | null = null;
const tileCache = new Map<string, Promise<any[]>>();

function tileTemplate(): Promise<string> {
  tileUrl ??= fetch('https://tiles.openfreemap.org/planet').then(r => r.json()).then(j => j.tiles[0] as string);
  return tileUrl;
}

function lngToX(lng: number): number { return Math.floor(((lng + 180) / 360) * 2 ** Z); }
function latToY(lat: number): number {
  const r = THREE.MathUtils.degToRad(lat);
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z);
}

/** Every building, road, water and park feature in the z14 tiles that cover a disc around a point. */
async function loadArea(lat: number, lng: number, radiusM: number): Promise<any[]> {
  const dLat = radiusM / 110574, dLng = radiusM / (111320 * Math.cos(THREE.MathUtils.degToRad(lat)));
  const x0 = lngToX(lng - dLng), x1 = lngToX(lng + dLng), y0 = latToY(lat + dLat), y1 = latToY(lat - dLat);
  const tmpl = await tileTemplate();
  const jobs: Promise<any[]>[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const key = `${x}/${y}`;
    if (!tileCache.has(key)) {
      const url = tmpl.replace('{z}', String(Z)).replace('{x}', String(x)).replace('{y}', String(y));
      tileCache.set(key, fetch(url).then(r => { if (!r.ok) throw new Error(`tile ${r.status}`); return r.arrayBuffer(); })
        .then(buf => parse(buf, MVTLoader, {
          mvt: { shape: 'geojson', coordinates: 'wgs84', tileIndex: { x, y, z: Z }, layers: ['building', 'transportation', 'water', 'park'], layerProperty: 'layerName' }
        } as any) as Promise<any[]>)
        .catch(e => { tileCache.delete(key); throw e; }));
    }
    jobs.push(tileCache.get(key)!);
  }
  return (await Promise.all(jobs)).flat();
}
