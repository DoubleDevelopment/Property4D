import { Component } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { VantaBackgroundComponent } from '@shared/vanta-background/vanta-background.component';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, VantaBackgroundComponent],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss'
})
export class LandingComponent {
  constructor(private router: Router) {}

  navigateToGlobe(): void {
    this.router.navigate(['/globe']);
  }

  navigateToProperties(): void {
    this.router.navigate(['/properties']);
  }

  navigateToRegister(): void {
    this.router.navigate(['/register']);
  }
}
