import { Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly STORAGE_KEY = 'property4d_theme';
  private modeSignal = signal<ThemeMode>('light');
  readonly mode$ = this.modeSignal.asReadonly();

  constructor() {
    this.initTheme();
  }

  private initTheme(): void {
    const saved = localStorage.getItem(this.STORAGE_KEY) as ThemeMode | null;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const mode: ThemeMode = saved === 'dark' || saved === 'light' ? saved : (prefersDark ? 'dark' : 'light');
    this.setMode(mode);
  }

  private setMode(mode: ThemeMode): void {
    this.modeSignal.set(mode);
    localStorage.setItem(this.STORAGE_KEY, mode);

    if (mode === 'dark') {
      document.documentElement.classList.add('theme-dark');
    } else {
      document.documentElement.classList.remove('theme-dark');
    }
  }

  toggle(): void {
    const newMode: ThemeMode = this.modeSignal() === 'dark' ? 'light' : 'dark';
    this.setMode(newMode);
  }

  setTheme(mode: ThemeMode): void {
    this.setMode(mode);
  }
}
