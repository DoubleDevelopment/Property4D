import { Directive, ElementRef, HostListener, Input, NgZone, OnDestroy, OnInit, inject } from '@angular/core';
import { SoundService } from './sound.service';

/**
 * Fades a piece in out of a soft blur as it enters the room (styles in _museum.scss).
 * `p4dReveal="3"` staggers it as the 4th item of a row.
 */
@Directive({ selector: '[p4dReveal]', standalone: true })
export class RevealDirective implements OnInit, OnDestroy {
  @Input() p4dReveal: string | number = 0;
  private readonly el = inject(ElementRef<HTMLElement>);
  private io?: IntersectionObserver;

  ngOnInit(): void {
    const node = this.el.nativeElement as HTMLElement;
    node.style.setProperty('--reveal-i', String(Number(this.p4dReveal) || 0));
    if (typeof IntersectionObserver === 'undefined') { node.classList.add('is-in'); return; }
    this.io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting) { node.classList.add('is-in'); this.io?.disconnect(); }
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    this.io.observe(node);
  }

  ngOnDestroy(): void { this.io?.disconnect(); }
}

/** Feeds the cursor position to a `.spot` surface so its spotlight follows the visitor. */
@Directive({ selector: '[p4dSpotlight]', standalone: true, host: { class: 'spot' } })
export class SpotlightDirective implements OnInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly zone = inject(NgZone);
  private off?: () => void;

  ngOnInit(): void {
    const node = this.el.nativeElement as HTMLElement;
    const move = (e: PointerEvent) => {
      const r = node.getBoundingClientRect();
      node.style.setProperty('--mx', `${e.clientX - r.left}px`);
      node.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    this.zone.runOutsideAngular(() => node.addEventListener('pointermove', move, { passive: true }));
    this.off = () => node.removeEventListener('pointermove', move);
  }

  ngOnDestroy(): void { this.off?.(); }
}

/** Plays a museum sound cue on hover / press when the visitor has the sound on: `p4dSound` or `p4dSound="chime"`. */
@Directive({ selector: '[p4dSound]', standalone: true })
export class SoundCueDirective {
  @Input() p4dSound: 'tink' | 'chime' | '' = '';
  private readonly sound = inject(SoundService);

  @HostListener('pointerenter') enter(): void { this.sound.cue('tink'); }
  @HostListener('click') press(): void { this.sound.unlock(); if (this.p4dSound === 'chime') this.sound.cue('chime'); }
}
