import { Component, OnInit, signal } from '@angular/core';

import { CommonModule } from '@angular/common';

import { ActivatedRoute, RouterLink } from '@angular/router';

import { PropertyService } from '@core/services/property.service';

import { Property } from '@core/models/property.models';



@Component({

  selector: 'app-property-detail',

  standalone: true,

  imports: [CommonModule, RouterLink],

  templateUrl: './property-detail.component.html',

  styleUrl: './property-detail.component.scss'

})

export class PropertyDetailComponent implements OnInit {

  property = signal<Property | null>(null);

  isLoading = signal<boolean>(false);

  selectedImageIndex = signal<number>(0);



  constructor(

    private route: ActivatedRoute,

    private propertyService: PropertyService

  ) {}



  ngOnInit(): void {

    const id = this.route.snapshot.paramMap.get('id');

    if (id) {

      this.loadProperty(id);

    }

  }



  loadProperty(id: string): void {

    this.isLoading.set(true);

    this.propertyService.getPropertyById(id).subscribe({

      next: (property) => {

        this.property.set(property);

        this.isLoading.set(false);

      },

      error: () => {

        this.isLoading.set(false);

      }

    });

  }



  selectImage(index: number): void {

    this.selectedImageIndex.set(index);

  }



  formatPrice(price: number, currency: string): string {

    return new Intl.NumberFormat('en-US', {

      style: 'currency',

      currency: currency

    }).format(price);

  }

}

