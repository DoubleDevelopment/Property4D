import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { PropertyService } from '@core/services/property.service';
import { EngagementService, ViewingRequest, ViewingStatus } from '@core/services/engagement.service';
import { Property } from '@core/models/property.models';

@Component({
  selector: 'app-agent-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './agent-dashboard.component.html',
  styleUrl: './agent-dashboard.component.scss'
})
export class AgentDashboardComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly properties = inject(PropertyService);
  private readonly engagement = inject(EngagementService);

  readonly user = this.auth.user;
  readonly loaded = signal(false);
  readonly showAll = signal(false);

  /** Listings owned by this agent; "show all" reveals the seed data too. */
  readonly listings = computed<Property[]>(() => {
    const all = this.properties.properties$();
    const me = this.user()?.id;
    return this.showAll() ? all : all.filter(p => p.agentId === me);
  });

  readonly listingIds = computed(() => this.listings().map(p => p.id));
  readonly totalViews = computed(() => this.engagement.totalViews(this.listingIds()));
  readonly viewings = computed<ViewingRequest[]>(() => this.engagement.viewingsForProperties(this.listingIds()));
  readonly pendingViewings = computed(() => this.viewings().filter(v => v.status === 'requested').length);
  readonly activeListings = computed(() => this.listings().filter(p => p.status === 'available').length);

  ngOnInit(): void {
    this.properties.getProperties().subscribe(() => this.loaded.set(true));
  }

  viewsFor(id: string): number { return this.engagement.views(id); }
  viewingsFor(id: string): number { return this.viewings().filter(v => v.propertyId === id).length; }

  setStatus(v: ViewingRequest, status: ViewingStatus): void {
    this.engagement.setViewingStatus(v.id, status);
  }

  markStatus(p: Property, status: Property['status']): void {
    this.properties.updateProperty(p.id, { status }).subscribe();
  }

  remove(p: Property): void {
    if (!confirm(`Delete "${p.title}"? This can't be undone.`)) return;
    this.properties.deleteProperty(p.id).subscribe();
  }

  compact(price: number): string {
    return price >= 1_000_000 ? 'R' + (price / 1_000_000).toFixed(price >= 10_000_000 ? 0 : 1) + 'M' : 'R' + Math.round(price / 1_000) + 'k';
  }

  when(iso: string): string {
    return new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
  }
}
