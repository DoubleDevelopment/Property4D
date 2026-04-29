import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-globe-loader',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="loader-container" [class.fade-out]="!isLoading">
      <div class="loader-content">
        <!-- Animated globe rings -->
        <div class="globe-animation">
          <div class="ring ring-1"></div>
          <div class="ring ring-2"></div>
          <div class="ring ring-3"></div>
          <div class="core"></div>
          <div class="pulse"></div>
        </div>
        
        <!-- Loading text -->
        <div class="loader-text">
          <span class="loader-title">{{ title }}</span>
          <span class="loader-status">{{ status }}</span>
          <div class="progress-bar" *ngIf="showProgress">
            <div class="progress-fill" [style.width.%]="progress"></div>
          </div>
        </div>
      </div>
      
      <!-- Decorative grid lines -->
      <div class="grid-overlay"></div>
    </div>
  `,
  styles: [`
    .loader-container {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: var(--p4d-bg);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 9999;
      transition: opacity 0.8s ease, visibility 0.8s ease;
    }

    .loader-container.fade-out {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }

    .loader-content {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3rem;
      z-index: 2;
    }

    .globe-animation {
      position: relative;
      width: 200px;
      height: 200px;
    }

    .ring {
      position: absolute;
      border: 1px solid var(--p4d-accent);
      border-radius: 50%;
      opacity: 0.3;
    }

    .ring-1 {
      width: 100%;
      height: 100%;
      top: 0;
      left: 0;
      animation: rotate3d-1 8s linear infinite;
      transform-style: preserve-3d;
    }

    .ring-2 {
      width: 80%;
      height: 80%;
      top: 10%;
      left: 10%;
      animation: rotate3d-2 6s linear infinite;
      border-color: var(--p4d-accent);
      opacity: 0.5;
    }

    .ring-3 {
      width: 60%;
      height: 60%;
      top: 20%;
      left: 20%;
      animation: rotate3d-3 4s linear infinite;
      border-color: var(--p4d-accent);
      opacity: 0.7;
    }

    .core {
      position: absolute;
      width: 20px;
      height: 20px;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: var(--p4d-accent);
      border-radius: 50%;
      box-shadow: 
        0 0 20px var(--p4d-accent),
        0 0 40px var(--p4d-accent),
        0 0 60px rgba(212, 175, 55, 0.3);
    }

    .pulse {
      position: absolute;
      width: 40px;
      height: 40px;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      border: 2px solid var(--p4d-accent);
      border-radius: 50%;
      animation: pulse 2s ease-out infinite;
    }

    @keyframes rotate3d-1 {
      0% { transform: rotateX(60deg) rotateZ(0deg); }
      100% { transform: rotateX(60deg) rotateZ(360deg); }
    }

    @keyframes rotate3d-2 {
      0% { transform: rotateX(70deg) rotateY(20deg) rotateZ(0deg); }
      100% { transform: rotateX(70deg) rotateY(20deg) rotateZ(-360deg); }
    }

    @keyframes rotate3d-3 {
      0% { transform: rotateX(80deg) rotateY(-30deg) rotateZ(0deg); }
      100% { transform: rotateX(80deg) rotateY(-30deg) rotateZ(360deg); }
    }

    @keyframes pulse {
      0% {
        transform: translate(-50%, -50%) scale(1);
        opacity: 1;
      }
      100% {
        transform: translate(-50%, -50%) scale(4);
        opacity: 0;
      }
    }

    .loader-text {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
    }

    .loader-title {
      font-size: 1.5rem;
      font-weight: 300;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--p4d-text);
    }

    .loader-status {
      font-size: 0.875rem;
      color: var(--p4d-text-muted);
      letter-spacing: 0.05em;
    }

    .progress-bar {
      width: 200px;
      height: 2px;
      background: var(--p4d-border);
      border-radius: 1px;
      overflow: hidden;
      margin-top: 0.5rem;
    }

    .progress-fill {
      height: 100%;
      background: linear-gradient(90deg, var(--p4d-accent), var(--p4d-accent-strong));
      transition: width 0.3s ease;
    }

    .grid-overlay {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background-image: 
        linear-gradient(var(--p4d-border) 1px, transparent 1px),
        linear-gradient(90deg, var(--p4d-border) 1px, transparent 1px);
      background-size: 50px 50px;
      opacity: 0.1;
      z-index: 1;
    }
  `]
})
export class GlobeLoaderComponent {
  @Input() isLoading = true;
  @Input() title = 'Property 4D';
  @Input() status = 'Initializing globe...';
  @Input() progress = 0;
  @Input() showProgress = false;
}
