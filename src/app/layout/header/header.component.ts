import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { ThemeService } from '@core/services/theme.service';
import { IconComponent } from '@shared/museum/icon.component';
import { SoundCueDirective } from '@shared/museum/museum.directives';
import { SoundService } from '@shared/museum/sound.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent, SoundCueDirective],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent {
  private authService = inject(AuthService);
  private router = inject(Router);
  private themeService = inject(ThemeService);
  readonly sound = inject(SoundService);

  /** The museum's rooms, numbered like a floor plan. Plain names so a buyer never has to decode them. */
  readonly galleries = [
    { no: '01', label: 'Collection', link: '/properties', desc: 'Every listing, framed and labelled' },
    { no: '02', label: 'Observatory', link: '/globe', desc: 'The globe, from orbit to street level' },
    { no: '03', label: 'Appraisal', link: '/tools/feasibility', desc: 'Duty, bonds, yields — the numbers' },
    { no: '04', label: 'About', link: '/about', desc: 'The house, and the philosophy' }
  ];

  isMenuOpen = signal(false);
  scrolled = signal(false);
  private url = signal(this.router.url);
  /** Over the night-lit atrium (landing, not yet scrolled) the header always uses light ink. */
  onDark = computed(() => this.url().split('?')[0] === '/' && !this.scrolled() && !this.isMenuOpen());

  constructor() {
    this.router.events.subscribe(e => { if (e instanceof NavigationEnd) this.url.set(e.urlAfterRedirects); });
  }
  user = computed(() => this.authService.user());
  isAuthenticated = computed(() => this.authService.isAuthenticated());
  isAgent = computed(() => this.authService.user()?.role === 'agent');
  themeMode = computed(() => this.themeService.mode$());

  @HostListener('window:scroll')
  onScroll(): void {
    const s = window.scrollY > 24;
    if (s !== this.scrolled()) this.scrolled.set(s);
  }

  toggleMenu(): void {
    this.isMenuOpen.update(v => !v);
  }

  closeMenu(): void {
    this.isMenuOpen.set(false);
  }

  navigateTo(path: string): void {
    this.router.navigate([path]);
    this.closeMenu();
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/']);
    this.closeMenu();
  }

  toggleTheme(): void {
    this.themeService.toggle();
  }
}
