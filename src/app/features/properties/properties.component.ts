import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PropertyService } from '@core/services/property.service';
import { Property } from '@core/models/property.models';

type PropertyType = 'all' | Property['type'];

@Component({
  selector: 'app-properties',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './properties.component.html',
  styleUrl: './properties.component.scss'
})
export class PropertiesComponent implements OnInit {
  private propertyService = inject(PropertyService);
  private router = inject(Router);

  properties = signal<Property[]>([]);
  isLoading = signal<boolean>(false);

  searchTerm = signal<string>('');
  activeType = signal<PropertyType>('all');

  typeFilters: { key: PropertyType; label: string }[] = [
    { key: 'all',         label: 'All' },
    { key: 'residential', label: 'Residential' },
    { key: 'luxury',      label: 'Luxury' },
    { key: 'commercial',  label: 'Commercial' },
    { key: 'land',        label: 'Land' }
  ];

  /** Filter + search applied to the source properties */
  filteredProperties = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const type = this.activeType();
    return this.properties().filter(p => {
      if (type !== 'all' && p.type !== type) return false;
      if (!term) return true;
      return (
        p.title.toLowerCase().includes(term) ||
        p.location.city.toLowerCase().includes(term) ||
        p.location.province.toLowerCase().includes(term) ||
        p.location.country.toLowerCase().includes(term)
      );
    });
  });

  /** High-level portfolio stats shown in the hero strip */
  stats = computed(() => {
    const list = this.properties();
    const countries = new Set(list.map(p => p.location.country));
    const avg = list.length > 0
      ? list.reduce((s, p) => s + p.price, 0) / list.length
      : 0;
    return {
      total: list.length,
      countries: countries.size,
      avgPrice: avg
    };
  });

  ngOnInit(): void {
    this.loadProperties();
  }

  loadProperties(): void {
    this.isLoading.set(true);
    this.propertyService.getProperties().subscribe({
      next: (properties) => {
        this.properties.set(properties);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }

  setType(type: PropertyType): void {
    this.activeType.set(type);
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.activeType.set('all');
  }

  /**
   * Launch the globe with this property focused — triggers the cinematic
   * virtual-view fly-in on the Globe page.
   */
  viewOnGlobe(property: Property, event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    this.router.navigate(['/globe'], { queryParams: { focus: property.id } });
  }

  formatPrice(price: number, currency = 'ZAR'): string {
    try {
      return new Intl.NumberFormat('en-ZA', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0
      }).format(price);
    } catch {
      return `${currency} ${price.toLocaleString()}`;
    }
  }

  formatCompact(price: number): string {
    if (price >= 1_000_000) return `R${(price / 1_000_000).toFixed(1)}M`;
    if (price >= 1_000)     return `R${(price / 1_000).toFixed(0)}K`;
    return `R${price}`;
  }
}

