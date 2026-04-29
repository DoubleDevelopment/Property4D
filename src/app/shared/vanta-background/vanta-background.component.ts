import { Component, ElementRef, Input, OnDestroy, OnInit, ViewChild, AfterViewInit, inject } from '@angular/core';
import { ThemeService } from '@core/services/theme.service';
import * as THREE from 'three';

// Vanta effects are loaded dynamically
declare const VANTA: any;

@Component({
  selector: 'app-vanta-background',
  standalone: true,
  template: `<div class="vanta-canvas" #vantaContainer></div>`,
  styles: [`
    :host {
      display: block;
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: 0;
      pointer-events: none;
    }
    .vanta-canvas {
      width: 100%;
      height: 100%;
    }
  `]
})
export class VantaBackgroundComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('vantaContainer', { static: true }) vantaContainer!: ElementRef<HTMLDivElement>;
  
  @Input() effect: 'globe' | 'net' | 'waves' | 'fog' | 'clouds' = 'globe';
  @Input() minHeight = '100vh';
  
  private themeService = inject(ThemeService);
  private vantaEffect: any = null;

  ngOnInit(): void {
    this.vantaContainer.nativeElement.style.minHeight = this.minHeight;
  }

  ngAfterViewInit(): void {
    this.loadVantaEffect();
  }

  private async loadVantaEffect(): Promise<void> {
    try {
      // Dynamically import the Vanta effect
      const effectModule = await this.getEffectModule();
      
      if (effectModule && this.vantaContainer?.nativeElement) {
        const isDark = this.themeService.mode$() === 'dark';
        const config = this.getEffectConfig(isDark);
        
        this.vantaEffect = effectModule({
          el: this.vantaContainer.nativeElement,
          THREE,
          ...config
        });
      }
    } catch (error) {
      console.warn('Vanta.js effect could not be loaded:', error);
    }
  }

  private async getEffectModule(): Promise<any> {
    switch (this.effect) {
      case 'globe':
        return (await import('vanta/dist/vanta.globe.min')).default;
      case 'net':
        return (await import('vanta/dist/vanta.net.min')).default;
      case 'waves':
        return (await import('vanta/dist/vanta.waves.min')).default;
      case 'fog':
        return (await import('vanta/dist/vanta.fog.min')).default;
      case 'clouds':
        return (await import('vanta/dist/vanta.clouds.min')).default;
      default:
        return (await import('vanta/dist/vanta.globe.min')).default;
    }
  }

  private getEffectConfig(isDark: boolean): Record<string, any> {
    const baseColors = {
      light: {
        backgroundColor: 0xF8F7F4,
        color: 0xD4AF37,
        color2: 0xFFB647
      },
      dark: {
        backgroundColor: 0x0F1112,
        color: 0xD4AF37,
        color2: 0xFFB647
      }
    };

    const colors = isDark ? baseColors.dark : baseColors.light;

    switch (this.effect) {
      case 'globe':
        return {
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          scale: 1.0,
          scaleMobile: 1.0,
          color: colors.color,
          color2: colors.color2,
          backgroundColor: colors.backgroundColor,
          size: 1.2,
          points: 10,
          maxDistance: 25,
          spacing: 18
        };
      case 'net':
        return {
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          scale: 1.0,
          scaleMobile: 1.0,
          color: colors.color,
          backgroundColor: colors.backgroundColor,
          points: 12,
          maxDistance: 22,
          spacing: 16
        };
      case 'waves':
        return {
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          scale: 1.0,
          scaleMobile: 1.0,
          color: colors.color,
          shininess: 35,
          waveHeight: 15,
          waveSpeed: 0.8,
          zoom: 0.85
        };
      case 'fog':
        return {
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          highlightColor: colors.color,
          midtoneColor: colors.color2,
          lowlightColor: isDark ? 0x1a1a2e : 0xe8e6e0,
          baseColor: colors.backgroundColor,
          blurFactor: 0.6,
          speed: 1.5,
          zoom: 1
        };
      case 'clouds':
        return {
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          backgroundColor: colors.backgroundColor,
          skyColor: isDark ? 0x1a1a2e : 0xc8d4e8,
          cloudColor: isDark ? 0x2a2a3e : 0xffffff,
          cloudShadowColor: isDark ? 0x0a0a12 : 0xb8c4d8,
          sunColor: colors.color,
          sunGlareColor: colors.color2,
          sunlightColor: colors.color,
          speed: 1
        };
      default:
        return {};
    }
  }

  ngOnDestroy(): void {
    if (this.vantaEffect) {
      this.vantaEffect.destroy();
      this.vantaEffect = null;
    }
  }
}
