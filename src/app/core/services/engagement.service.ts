import { Injectable, computed, signal } from '@angular/core';

export type ViewingStatus = 'requested' | 'confirmed' | 'declined' | 'completed';

export interface ViewingRequest {
  id: string;
  propertyId: string;
  propertyTitle: string;
  agentId?: string;
  name: string;
  email: string;
  phone: string;
  preferredDate: string;
  message: string;
  status: ViewingStatus;
  createdAt: string;
}

interface EngagementState {
  views: Record<string, number>;
  viewings: ViewingRequest[];
}

const LS_KEY = 'property4d_engagement';
const SESSION_KEY = 'property4d_viewed_this_session';

/**
 * Listing views and viewing requests. Local-first (localStorage) until the
 * API exists; the shape mirrors what the backend will eventually serve so the
 * agent dashboard doesn't change when it does.
 */
@Injectable({ providedIn: 'root' })
export class EngagementService {
  private state = signal<EngagementState>(this.load());

  readonly viewings$ = computed(() => this.state().viewings);

  views(propertyId: string): number {
    return this.state().views[propertyId] ?? 0;
  }

  totalViews(propertyIds: string[]): number {
    const v = this.state().views;
    return propertyIds.reduce((sum, id) => sum + (v[id] ?? 0), 0);
  }

  /** Counts once per property per browser session, so refreshes don't inflate it. */
  recordView(propertyId: string): void {
    let seen: string[] = [];
    try { seen = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? '[]'); } catch { /* ignore */ }
    if (seen.includes(propertyId)) return;
    seen.push(propertyId);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(seen));

    this.state.update(s => ({ ...s, views: { ...s.views, [propertyId]: (s.views[propertyId] ?? 0) + 1 } }));
    this.save();
  }

  requestViewing(input: Omit<ViewingRequest, 'id' | 'status' | 'createdAt'>): ViewingRequest {
    const req: ViewingRequest = {
      ...input,
      id: 'vw-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      status: 'requested',
      createdAt: new Date().toISOString()
    };
    this.state.update(s => ({ ...s, viewings: [req, ...s.viewings] }));
    this.save();
    return req;
  }

  viewingsForProperties(propertyIds: string[]): ViewingRequest[] {
    const set = new Set(propertyIds);
    return this.state().viewings.filter(v => set.has(v.propertyId));
  }

  setViewingStatus(id: string, status: ViewingStatus): void {
    this.state.update(s => ({ ...s, viewings: s.viewings.map(v => v.id === id ? { ...v, status } : v) }));
    this.save();
  }

  private load(): EngagementState {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* fall through */ }
    return { views: {}, viewings: [] };
  }

  private save(): void {
    try { localStorage.setItem(LS_KEY, JSON.stringify(this.state())); } catch { /* quota */ }
  }
}
