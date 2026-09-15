import { Routes } from '@angular/router';

export const AGENT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./dashboard/agent-dashboard.component').then(m => m.AgentDashboardComponent)
  },
  {
    path: 'listings/new',
    loadComponent: () => import('./listing-form/listing-form.component').then(m => m.ListingFormComponent)
  },
  {
    path: 'listings/:id/edit',
    loadComponent: () => import('./listing-form/listing-form.component').then(m => m.ListingFormComponent)
  }
];
