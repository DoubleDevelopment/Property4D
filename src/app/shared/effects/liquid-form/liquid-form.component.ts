import { AfterViewInit, Component, ElementRef, Input, OnDestroy, ViewChild } from '@angular/core';
import { VELOX_FRAGMENT_SHADER, VELOX_VERTEX_SHADER } from './liquid-form.shaders';

/**
 * ThreeUI "Liquid Form" — silver ray-marched liquid, pointer-responsive.
 * Source: threeui.com liquid-form bundle (shaders sha256 5ec6722aa75a…,
 * host sha256 95e43ab2c531…). Renderer, uniforms, pointer smoothing, adaptive
 * DPR, visibility pausing and teardown are the authored behaviour; only the
 * React lifecycle wrapper has been replaced with an Angular one.
 */
export const LIQUID_FORM_DEFAULTS = { speed: 1, morph: 1, noiseScale: 1, mouseAmount: 0.15, metal: 1, camera: 5.5, tintHue: 220, tintAmount: 0 } as const;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to create Velox shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Velox shader compilation failed');
  return shader;
}

@Component({
  selector: 'app-liquid-form',
  standalone: true,
  template: `<div #host class="threeui-background liquid-form"><canvas #canvas [style.filter]="tintFilter"></canvas></div>`,
  styles: [`
    :host { display: block; width: 100%; height: 100%; }
    .threeui-background { position: relative; isolation: isolate; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden; background: #030304; }
    .threeui-background > canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
  `]
})
export class LiquidFormComponent implements AfterViewInit, OnDestroy {
  @ViewChild('host', { static: true }) hostRef!: ElementRef<HTMLDivElement>;
  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() speed: number = LIQUID_FORM_DEFAULTS.speed;
  @Input() morph: number = LIQUID_FORM_DEFAULTS.morph;
  @Input() noiseScale: number = LIQUID_FORM_DEFAULTS.noiseScale;
  @Input() mouseAmount: number = LIQUID_FORM_DEFAULTS.mouseAmount;
  @Input() metal: number = LIQUID_FORM_DEFAULTS.metal;
  @Input() camera: number = LIQUID_FORM_DEFAULTS.camera;
  @Input() tintHue: number = LIQUID_FORM_DEFAULTS.tintHue;
  @Input() tintAmount: number = LIQUID_FORM_DEFAULTS.tintAmount;

  private teardown: (() => void) | null = null;

  /** Authored tint: sepia → saturate → hue-rotate on the final canvas; amount 0 is source-exact silver. */
  get tintFilter(): string | null {
    return this.tintAmount > 0 ? `sepia(${this.tintAmount}) saturate(${1 + this.tintAmount * 5}) hue-rotate(${this.tintHue - 35}deg)` : null;
  }

  ngAfterViewInit(): void {
    const host = this.hostRef.nativeElement;
    const canvas = this.canvasRef.nativeElement;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return;
    const vertex = compile(gl, gl.VERTEX_SHADER, VELOX_VERTEX_SHADER);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, VELOX_FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Velox program link failed');
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniforms = {
      resolution: gl.getUniformLocation(program, 'u_res'), time: gl.getUniformLocation(program, 'u_time'), mouse: gl.getUniformLocation(program, 'u_mouse'),
      morph: gl.getUniformLocation(program, 'u_morph'), noiseScale: gl.getUniformLocation(program, 'u_noise_scale'), mouseAmount: gl.getUniformLocation(program, 'u_mouse_amount'),
      metal: gl.getUniformLocation(program, 'u_metal'), camera: gl.getUniformLocation(program, 'u_camera'),
    };
    let targetX = 0, targetY = 0, mouseX = 0, mouseY = 0, frame = 0, visible = true;
    const startedAt = performance.now();
    const resize = () => {
      const bounds = host.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio)); canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    const pointer = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect();
      targetX = ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 2 - 1;
      targetY = -(((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 2 - 1);
    };
    const render = (now: number) => {
      mouseX += (targetX - mouseX) * 0.05; mouseY += (targetY - mouseY) * 0.05;
      gl.uniform2f(uniforms.resolution, canvas.width, canvas.height); gl.uniform1f(uniforms.time, (now - startedAt) * 0.001 * this.speed); gl.uniform2f(uniforms.mouse, mouseX, mouseY);
      gl.uniform1f(uniforms.morph, this.morph); gl.uniform1f(uniforms.noiseScale, this.noiseScale); gl.uniform1f(uniforms.mouseAmount, this.mouseAmount); gl.uniform1f(uniforms.metal, this.metal); gl.uniform1f(uniforms.camera, this.camera);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      frame = visible && !document.hidden ? requestAnimationFrame(render) : 0;
    };
    const resizeObserver = new ResizeObserver(resize);
    const intersection = new IntersectionObserver(([entry]) => { visible = entry?.isIntersecting ?? true; if (visible && !frame) frame = requestAnimationFrame(render); if (!visible && frame) { cancelAnimationFrame(frame); frame = 0; } });
    const onVisibility = () => { if (!document.hidden && visible && !frame) frame = requestAnimationFrame(render); };
    resizeObserver.observe(host); intersection.observe(host); canvas.addEventListener('pointermove', pointer, { passive: true }); document.addEventListener('visibilitychange', onVisibility); resize(); frame = requestAnimationFrame(render);
    this.teardown = () => { if (frame) cancelAnimationFrame(frame); resizeObserver.disconnect(); intersection.disconnect(); canvas.removeEventListener('pointermove', pointer); document.removeEventListener('visibilitychange', onVisibility); gl.deleteBuffer(buffer); gl.deleteShader(vertex); gl.deleteShader(fragment); gl.deleteProgram(program); };
  }

  ngOnDestroy(): void {
    this.teardown?.();
    this.teardown = null;
  }
}
