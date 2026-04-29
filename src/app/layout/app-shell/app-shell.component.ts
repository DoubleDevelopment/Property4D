import { Component, inject, HostBinding } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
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

  get isGlobePage(): boolean { return this.router.url.startsWith('/globe'); }
  get showFooter(): boolean { return !this.isGlobePage; }

  @HostBinding('class.fullscreen-mode')
  get fullscreenMode(): boolean { return this.isGlobePage; }
}
