import { Component, OnInit, signal } from '@angular/core';

import { CommonModule } from '@angular/common';

import { RouterLink } from '@angular/router';

import { PropertyService } from '@core/services/property.service';

import { Property } from '@core/models/property.models';



@Component({

  selector: 'app-properties',

  standalone: true,

  imports: [CommonModule, RouterLink],

  templateUrl: './properties.component.html',

  styleUrl: './properties.component.scss'

})

export class PropertiesComponent implements OnInit {

  properties = signal<Property[]>([]);

  isLoading = signal<boolean>(false);



  constructor(private propertyService: PropertyService) {}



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

      error: () => {

        this.isLoading.set(false);

      }

    });

  }



  formatPrice(price: number, currency: string): string {

    return new Intl.NumberFormat('en-US', {

      style: 'currency',

      currency: currency

    }).format(price);

  }

}

