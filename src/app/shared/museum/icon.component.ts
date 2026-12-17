import { ChangeDetectionStrategy, Component, Input, computed, signal } from '@angular/core';

/**
 * Property4D's own icon set: hairline drawings, each mended with one small gold seam (kintsukuroi),
 * so even a bed or a share arrow reads as a piece from the same collection.
 * `line` = the drawing (currentColor), `seam` = the gold repair.
 */
const ICONS: Record<string, { line: string; seam?: string }> = {
  globe: { line: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h7M14 12h7M12 3c-3 3.2-3 14.8 0 18M12 3c3 3.2 3 14.8 0 18', seam: 'M10 12l1.2-1.1l1.1 1.6l1.7-.5' },
  pin: { line: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z', seam: 'M9.6 9.4l1.5 1l.9-1.6l1.4 1.2l1-.8' },
  arrow: { line: 'M4 12h9M15 12h5M14 6l6 6l-6 6', seam: 'M13 12l.8-.9l.6 1.1' },
  'arrow-up-right': { line: 'M7 17L13 11M14.5 9.5L17 7M9 7h8v8', seam: 'M13 11l.3-1.4l1.2-.1' },
  back: { line: 'M20 12h-9M9 12H4M10 6l-6 6l6 6', seam: 'M11 12l-.8.9l-.6-1.1' },
  play: { line: 'M8 5.5v13l10-6.5z', seam: 'M8 11l1.3.7l-.5 1.2l1.4.4' },
  pause: { line: 'M8 5v14M16 5v14', seam: 'M8 11.2l.9.7l-.9.8M16 9l-.9.7l.9.8' },
  sound: { line: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4z', seam: 'M15.5 9c1.2 1.6 1.2 4.4 0 6M18 6.8c2.4 2.8 2.4 7.6 0 10.4' },
  mute: { line: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 9.5l5 5', seam: 'M21 9.5l-1.7 1.6l.4 1l-1.2.8l-.1 1.1l-2.4 1.5' },
  share: { line: 'M12 3v11M8 7l4-4l4 4M5 13v6.5h14V13', seam: 'M12 9l.9.6l-.8.9l.8.8' },
  search: { line: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5L20 20', seam: 'M6.8 9.2l1.5.4l.6-1.3l1.5.9' },
  bed: { line: 'M3 18V7M3 13h18v5M21 13v-2a3 3 0 0 0-3-3h-7v5M6.5 10.5a1.5 1.5 0 1 0 0 .01', seam: 'M14 13l.8 1.1l1-.9l.9 1.2' },
  bath: { line: 'M4 12h16v2.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 14.5zM6 12V6.5A2.5 2.5 0 0 1 10.5 5M7 19l-1 2M17 19l1 2', seam: 'M9 15.5l1.3-.7l.7 1.1l1.4-.6' },
  area: { line: 'M4 4h6M14 4h6v6M20 14v6h-6M10 20H4v-6M4 10V4', seam: 'M10 4l1.2.8l1.3-.9l1.5.1' },
  car: { line: 'M4 16v-4l2-5h12l2 5v4H4zM4 12h16M7.5 16v2.5M16.5 16v2.5', seam: 'M10 9.5l1 .9l1-.9l1 .9' },
  grid: { line: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z', seam: 'M10.5 7l1.5.8l1.5-.8' },
  close: { line: 'M6 6l12 12M18 6L6 18', seam: 'M11 11l.6 1.4l1.4-.4' },
  user: { line: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4.5 20.5a7.5 7.5 0 0 1 15 0', seam: 'M9.6 7.6l1.4.6l.8-1.1l1.6.8' },
  sun: { line: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4', seam: 'M10 11l1.2.9l1-1l1.3.8' },
  moon: { line: 'M20 13.4A8 8 0 1 1 10.6 4a6.3 6.3 0 0 0 9.4 9.4z', seam: 'M8.5 11l1.6.5l.4 1.5l1.5.3' },
  layers: { line: 'M12 4l9 5l-9 5l-9-5zM3 14l9 5l9-5', seam: 'M8 11.2l1.6-.6l1 1l1.5-.6' },
  calculator: { line: 'M6 3h12v18H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 14.5h.01M12 14.5h.01M15 14.5h.01M9 18h.01M12 18h.01M15 18h.01', seam: 'M6 9l1.3.6L8.6 9l1.5.7l1.4-.7' },
  compass: { line: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18', seam: 'M15.5 8.5l-2 5l-5 2l2-5z' },
  chevronL: { line: 'M15 5l-7 7l7 7' }, chevronR: { line: 'M9 5l7 7l-7 7' },
  menu: { line: 'M4 7h16M4 12h7M14 12h6M4 17h16', seam: 'M11 12l1.4-.9l1.6.9' },
  headphones: { line: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z', seam: 'M9 6.2l1.4 1l1.6-.9l1.4 1l1.4-.8' },
  eye: { line: 'M2.5 12S6 5.5 12 5.5S21.5 12 21.5 12S18 18.5 12 18.5S2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5', seam: 'M5 9l1.4.9l.4-1.4' },
  calendar: { line: 'M4 6h16v14H4zM4 10h16M8 3.5v4M16 3.5v4', seam: 'M9 14l1.4.8l1.3-.9l1.4.8l1.3-.7' },
  plus: { line: 'M12 5v14M5 12h14', seam: 'M12 10l.8 1l-.8 1' }
};

@Component({
  selector: 'p4d-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="size" [attr.height]="size" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path [attr.d]="icon().line" stroke="currentColor" [attr.stroke-width]="weight" stroke-linecap="round" stroke-linejoin="round" />
      @if (icon().seam && seam) {
        <path class="seam" [attr.d]="icon().seam" [attr.stroke-width]="weight + 0.35" stroke-linecap="round" stroke-linejoin="round" />
      }
    </svg>
  `,
  styles: [`
    :host { display: inline-flex; line-height: 0; flex-shrink: 0; }
    .seam { stroke: #D8B45A; filter: drop-shadow(0 0 1.5px rgba(246, 222, 150, 0.55)); }
  `]
})
export class IconComponent {
  private readonly nameSig = signal('globe');
  @Input() set name(v: string) { this.nameSig.set(v); }
  @Input() size = 18;
  @Input() weight = 1.25;
  /** Show the gold repair line (off for tiny chrome icons if it gets busy). */
  @Input() seam = true;
  readonly icon = computed(() => ICONS[this.nameSig()] ?? ICONS['globe']);
}
