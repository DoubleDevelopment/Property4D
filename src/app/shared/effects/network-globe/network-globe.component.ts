import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/**
 * ThreeUI "Network Globe" — a dusk network world with live flight arcs.
 * The authored document (assets/threeui/network-globe.html, sha256
 * 7a88f26e4d8d…) is kept byte-for-byte and run inside a sandboxed iframe with
 * `allow-scripts` as its only permission, exactly as GlobeCollection.tsx does.
 * Speed/scale/pause reach it through the same postMessage adapter; opacity and
 * palette are graded only at the iframe boundary.
 */
const CONTROLS_SCRIPT = `<script data-globe-collection-controls>
(function () {
  var nativeFrame = window.requestAnimationFrame.bind(window);
  var clock = { real: null, virtual: null };
  var controls = window.__GLOBE_COLLECTION_CONTROLS = { speed: 1, scale: 1, paused: false };
  window.__GLOBE_COLLECTION_NOW = function () {
    return clock.virtual === null ? performance.now() : clock.virtual;
  };
  window.requestAnimationFrame = function (callback) {
    function tick(realTime) {
      if (clock.real === null) {
        clock.real = realTime;
        clock.virtual = realTime;
      } else {
        if (!controls.paused) clock.virtual += (realTime - clock.real) * controls.speed;
        clock.real = realTime;
      }
      if (controls.paused) return nativeFrame(tick);
      callback(clock.virtual);
    }
    return nativeFrame(tick);
  };
  window.addEventListener('message', function (event) {
    if (!event.data || event.data.type !== 'globe-collection-controls') return;
    var next = event.data.controls || {};
    if (Number.isFinite(next.speed)) controls.speed = Math.max(0, Math.min(3, next.speed));
    if (Number.isFinite(next.scale)) controls.scale = Math.max(0.65, Math.min(1.35, next.scale));
    controls.paused = Boolean(next.paused);
    document.documentElement.style.setProperty('--globe-collection-scale', String(controls.scale));
    window.dispatchEvent(new Event('resize'));
  });
})();
</script>`;

const FOCUS_STYLES = `<style data-globe-collection-focus>
:root { --globe-collection-scale: 1; }
html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; }
canvas { transform: scale(var(--globe-collection-scale)); transform-origin: 50% 50%; }
</style>`;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

@Component({
  selector: 'app-network-globe',
  standalone: true,
  template: `
    <div class="threeui-background globe-collection globe-collection--network-globe">
      @if (srcdoc()) {
        <iframe #frame title="Interactive network globe" [srcdoc]="srcdoc()" sandbox="allow-scripts" (load)="postControls()"
                [style.opacity]="opacityValue" [style.filter]="filterValue"></iframe>
      }
    </div>`,
  styles: [`
    :host { display: block; width: 100%; height: 100%; }
    .threeui-background { position: relative; isolation: isolate; width: 100%; height: 100%; overflow: hidden; background: #272727; pointer-events: auto; }
    iframe { position: absolute; inset: 0; display: block; width: 100%; height: 100%; border: 0; background: #272727; }
  `]
})
export class NetworkGlobeComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('frame') frameRef?: ElementRef<HTMLIFrameElement>;
  @Input() speed = 1;
  @Input() scale = 1;
  @Input() opacity = 1;
  @Input() hue = 0;
  @Input() saturation = 1;
  @Input() brightness = 1;

  readonly srcdoc = signal<SafeHtml | null>(null);
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private hostVisible = true;
  private observer?: IntersectionObserver;
  private onVisibility = () => this.postControls();

  get opacityValue(): number { return clamp(this.opacity, 0.05, 1); }
  get filterValue(): string { return `hue-rotate(${clamp(this.hue, -180, 180)}deg) saturate(${clamp(this.saturation, 0, 2)}) brightness(${clamp(this.brightness, 0.35, 1.65)})`; }

  ngAfterViewInit(): void {
    this.http.get('assets/threeui/network-globe.html', { responseType: 'text' }).subscribe(source => {
      const adapted = source
        .replaceAll('performance.now()', 'window.__GLOBE_COLLECTION_NOW()')
        .replace(/<script[^>]+cloudflareinsights\.com[^>]*><\/script>/gi, '')
        .replace('</head>', `${FOCUS_STYLES}${CONTROLS_SCRIPT}</head>`);
      // Angular sanitises [srcdoc] as HTML and would strip the document's scripts.
      // This is our own verified asset (sha256 checked at import) running under
      // sandbox="allow-scripts", so bypassing the sanitiser here is the intended path.
      this.srcdoc.set(this.sanitizer.bypassSecurityTrustHtml(adapted));
      queueMicrotask(() => this.observe());
    });
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  ngOnChanges(): void { this.postControls(); }

  private observe(): void {
    const el = this.frameRef?.nativeElement;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    this.observer?.disconnect();
    this.observer = new IntersectionObserver(([entry]) => { this.hostVisible = entry?.isIntersecting ?? true; this.postControls(); });
    this.observer.observe(el);
  }

  postControls(): void {
    const safeSpeed = clamp(this.speed, 0, 3);
    const paused = !this.hostVisible || document.hidden || safeSpeed === 0;
    this.frameRef?.nativeElement.contentWindow?.postMessage({
      type: 'globe-collection-controls',
      controls: { speed: safeSpeed, scale: clamp(this.scale, 0.65, 1.35), paused }
    }, '*');
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
  }
}
