import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';

/**
 * A live kintsukuroi surface, drawn on the GPU: lacquered ceramic (night) or porcelain (day) broken into
 * an irregular crack network, with gold flowing into the cracks as `repair` rises, glints travelling
 * along the seams and a museum spotlight that follows the cursor. Resolution-free, no image assets.
 * Pauses off-screen; draws one still frame under prefers-reduced-motion.
 */
@Component({
  selector: 'p4d-kintsugi-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #c></canvas>`,
  styles: [`
    :host { display: block; position: absolute; inset: 0; overflow: hidden; }
    canvas { width: 100%; height: 100%; display: block; }
  `]
})
export class KintsugiFieldComponent implements AfterViewInit, OnDestroy {
  @ViewChild('c', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  /** 0 = broken, 1 = every crack gilded. Can be driven by scroll. */
  @Input() repair = 0.55;
  /** Crack density: cells across the short side. */
  @Input() scale = 3.2;
  /** 'night' lacquer or 'day' porcelain; 'auto' follows the site theme. */
  @Input() tone: 'night' | 'day' | 'auto' = 'auto';
  /** Overall brightness of the glaze (0..1), to sit behind text. */
  @Input() glaze = 1;
  /** Seed: a different break per page. */
  @Input() seed = 1;

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly zone = inject(NgZone);
  private gl?: WebGLRenderingContext;
  private prog?: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private raf = 0;
  private t0 = performance.now();
  private visible = true;
  private io?: IntersectionObserver;
  private ro?: ResizeObserver;
  private mouse = { x: 0.62, y: 0.38, tx: 0.62, ty: 0.38 };
  private repairShown = 0;
  private offMove?: () => void;
  private still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, alpha: true });
    if (!gl) return; // no WebGL: the page background shows through, which is fine
    this.gl = gl;
    this.prog = this.build(gl);
    if (!this.prog) return;
    for (const n of ['uRes', 'uTime', 'uMouse', 'uRepair', 'uScale', 'uDay', 'uGlaze', 'uSeed']) this.u[n] = gl.getUniformLocation(this.prog, n);

    this.zone.runOutsideAngular(() => {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(this.host.nativeElement);
      this.io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible && !this.raf && !this.still) this.raf = requestAnimationFrame(this.frame);
      });
      this.io.observe(this.host.nativeElement);
      const move = (e: PointerEvent) => {
        const r = this.host.nativeElement.getBoundingClientRect();
        this.mouse.tx = (e.clientX - r.left) / Math.max(1, r.width);
        this.mouse.ty = (e.clientY - r.top) / Math.max(1, r.height);
      };
      window.addEventListener('pointermove', move, { passive: true });
      this.offMove = () => window.removeEventListener('pointermove', move);
      this.resize();
      this.repairShown = this.still ? this.repair : 0;
      this.raf = requestAnimationFrame(this.frame);
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.raf);
    this.io?.disconnect();
    this.ro?.disconnect();
    this.offMove?.();
    const ext = this.gl?.getExtension('WEBGL_lose_context');
    ext?.loseContext();
  }

  private resize(): void {
    const gl = this.gl, c = this.canvasRef.nativeElement;
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
    if (this.still) this.draw((performance.now() - this.t0) / 1000);
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.visible) return;
    this.draw((now - this.t0) / 1000);
    if (!this.still) this.raf = requestAnimationFrame(this.frame);
  };

  private draw(t: number): void {
    const gl = this.gl, p = this.prog;
    if (!gl || !p) return;
    const m = this.mouse;
    m.x += (m.tx - m.x) * 0.06; m.y += (m.ty - m.y) * 0.06;
    this.repairShown += (this.repair - this.repairShown) * (this.still ? 1 : 0.03); // gold flows in, never snaps
    const day = this.tone === 'day' || (this.tone === 'auto' && !document.documentElement.classList.contains('theme-dark'));
    gl.useProgram(p);
    gl.uniform2f(this.u['uRes'], gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(this.u['uTime'], t);
    gl.uniform2f(this.u['uMouse'], m.x, 1 - m.y);
    gl.uniform1f(this.u['uRepair'], this.repairShown);
    gl.uniform1f(this.u['uScale'], this.scale);
    gl.uniform1f(this.u['uDay'], day ? 1 : 0);
    gl.uniform1f(this.u['uGlaze'], this.glaze);
    gl.uniform1f(this.u['uSeed'], this.seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private build(gl: WebGLRenderingContext): WebGLProgram | undefined {
    const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('kintsugi shader', gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!v || !f) return undefined;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return undefined;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return prog;
  }
}

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uRepair;
uniform float uScale; uniform float uDay; uniform float uGlaze; uniform float uSeed;

vec2 hash2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))) + uSeed * 17.13; return fract(sin(p) * 43758.5453); }
float hash1(vec2 p){ return fract(sin(dot(p + uSeed, vec2(41.3, 289.1))) * 45758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash1(i), hash1(i + vec2(1, 0)), u.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }

// distance to the nearest cell border (Inigo Quilez), plus the id of the edge we are nearest to
vec4 crack(vec2 x){
  vec2 n = floor(x), f = fract(x); vec2 mg, mr; float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 g = vec2(float(i), float(j)); vec2 r = g + hash2(n + g) - f; float d = dot(r, r);
    if (d < md){ md = d; mr = r; mg = g; }
  }
  md = 8.0; vec2 other = vec2(0.0);
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){
    vec2 g = mg + vec2(float(i), float(j)); vec2 r = g + hash2(n + g) - f;
    if (dot(mr - r, mr - r) > 0.00001){
      float d = dot(0.5 * (mr + r), normalize(r - mr));
      if (d < md){ md = d; other = n + g; }
    }
  }
  return vec4(md, (n + mg) + other, 0.0); // border distance, a seed for this edge (same from both sides)
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes;
  float s = min(uRes.x, uRes.y);
  vec2 p = (frag - 0.5 * uRes) / s * uScale;

  // warp the plane so the breaks wander like real ceramic, not like a honeycomb
  vec2 w = vec2(fbm(p * 0.9 + 3.1), fbm(p * 0.9 - 7.4)) - 0.5;
  vec2 q = p + w * 0.95;
  vec4 c = crack(q);
  float d = c.x;
  float px = uScale / s * 1.6; // one screen pixel in plane units, for crisp edges

  // seams vary in width along their length
  float width = (0.006 + 0.012 * noise(q * 3.0)) * (0.65 + 0.7 * hash1(c.yz));
  float seam = 1.0 - smoothstep(width, width + px, d);
  float halo = exp(-d * d / (width * width * 5.0));

  // fine crazing in the glaze, never gilded
  vec4 c2 = crack(q * 3.4 + 5.0);
  float craze = (1.0 - smoothstep(0.004, 0.004 + px * 3.4, c2.x)) * 0.35;

  // which seams are mended so far: gold floods in along a slow noise front
  float front = fbm(q * 0.55 + 2.0) * 0.9 + hash1(c.yz) * 0.25;
  float mended = smoothstep(front - 0.06, front + 0.06, uRepair * 1.18);

  // ---- glaze ----
  float body = fbm(p * 1.6) * 0.6 + fbm(p * 6.0) * 0.15;
  vec3 night = vec3(0.028, 0.027, 0.031) + body * vec3(0.022, 0.020, 0.018);
  vec3 day = vec3(0.925, 0.905, 0.862) - body * vec3(0.05, 0.05, 0.055);
  vec3 col = mix(night, day, uDay) * mix(0.6, 1.0, uGlaze);

  // the spotlight: a warm pool where the visitor's cursor is, and a soft key light top-right
  vec2 m = uMouse - uv; m.x *= uRes.x / uRes.y;
  float pool = exp(-dot(m, m) * 5.5);
  float key = exp(-dot(uv - vec2(0.78, 0.85), uv - vec2(0.78, 0.85)) * 3.0);
  col += mix(vec3(0.075, 0.062, 0.042), vec3(0.03, 0.025, 0.015), uDay) * (pool * 1.2 + key * 0.6) * uGlaze;

  // unmended cracks: dark, with crazing
  vec3 crackCol = mix(vec3(0.0), vec3(0.42, 0.40, 0.37), uDay);
  col = mix(col, crackCol, craze * mix(0.6, 0.35, uDay));
  col = mix(col, crackCol, seam * (1.0 - mended));

  // ---- gold ----
  // a rounded bead of lacquer: brighter in the middle of the seam, darker at the lips
  float bead = 1.0 - clamp(d / max(width, 1e-4), 0.0, 1.0);
  float along = dot(q, vec2(0.63, 0.77)) * 2.2 + hash1(c.yz) * 6.0;
  float glint = pow(max(0.0, sin(along - uTime * 0.55)), 18.0);
  vec3 goldDeep = vec3(0.46, 0.31, 0.08), goldMid = vec3(0.85, 0.65, 0.26), goldHi = vec3(1.0, 0.92, 0.66);
  vec3 gold = mix(goldDeep, goldMid, bead);
  gold = mix(gold, goldHi, clamp(pow(bead, 3.0) * (0.35 + pool * 1.4 + key * 0.5) + glint * 0.9, 0.0, 1.0));
  col = mix(col, gold, seam * mended);
  col += vec3(0.85, 0.62, 0.22) * halo * mended * (0.05 + pool * 0.22 + glint * 0.18) * mix(1.0, 0.45, uDay);

  // vignette like a lit room
  float vig = smoothstep(1.25, 0.25, length((uv - 0.5) * vec2(1.1, 1.3)));
  col *= mix(1.0, mix(0.55, 0.92, uDay), 1.0 - vig);

  gl_FragColor = vec4(col, 1.0);
}
`;
