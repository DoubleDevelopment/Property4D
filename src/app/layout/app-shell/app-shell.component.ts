import { Component, inject, HostBinding, HostListener } from '@angular/core';
import { NavigationStart, Router, RouterOutlet } from '@angular/router';
import { SoundService } from '@shared/museum/sound.service';
import { HeaderComponent } from '../header/header.component';
import { FooterComponent } from '../footer/footer.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, HeaderComponent, FooterComponent],
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.scss'
})
export class AppShellComponent {
  private router = inject(Router);
  private sound = inject(SoundService);

  constructor() {
    // Moving between rooms: a soft sweep (only when the visitor has sound on), and the audio guide stops
    this.router.events.subscribe(e => {
      if (e instanceof NavigationStart) { this.sound.cue('sweep'); this.sound.stopGuide(); }
    });
  }

  /** Browsers allow audio only after a gesture: the first click anywhere opens the hall if sound was left on. */
  @HostListener('document:pointerdown')
  firstGesture(): void { this.sound.unlock(); }

  get isGlobePage(): boolean { return this.router.url.startsWith('/globe'); }
  get showFooter(): boolean { return !this.isGlobePage; }

  @HostBinding('class.fullscreen-mode')
  get fullscreenMode(): boolean { return this.isGlobePage; }
}
