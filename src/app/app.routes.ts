import { Routes } from '@angular/router';
import { authGuard } from '@core/auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/landing/landing.component').then(m => m.LandingComponent)
  },
  {
    path: 'properties',
    loadComponent: () => import('./features/properties/properties.component').then(m => m.PropertiesComponent)
  },
  {
    path: 'properties/:id',
    loadComponent: () => import('./features/property-detail/property-detail.component').then(m => m.PropertyDetailComponent)
  },
  {
    path: 'globe',
    loadComponent: () => import('./features/globe/globe.component').then(m => m.GlobeComponent)
  },
  {
    path: 'tools/feasibility',
    loadComponent: () => import('./features/tools/feasibility/feasibility.component').then(m => m.FeasibilityComponent)
  },
  {
    path: 'about',
    loadComponent: () => import('./features/about/about.component').then(m => m.AboutComponent)
  },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then(m => m.AUTH_ROUTES)
  },
  { path: 'login', redirectTo: 'auth/login' },
  { path: 'register', redirectTo: 'auth/register' },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadChildren: () => import('./features/dashboard/dashboard.routes').then(m => m.DASHBOARD_ROUTES)
  },
  {
    path: 'agent',
    canActivate: [authGuard],
    loadChildren: () => import('./features/agent/agent.routes').then(m => m.AGENT_ROUTES)
  },
  {
    path: '**',
    redirectTo: ''
  }
];
