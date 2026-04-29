import { Component, OnInit, computed } from '@angular/core';

import { CommonModule } from '@angular/common';

import { RouterLink } from '@angular/router';

import { AuthService } from '@core/auth/auth.service';



@Component({

  selector: 'app-client-dashboard',

  standalone: true,

  imports: [CommonModule, RouterLink],

  templateUrl: './client-dashboard.component.html',

  styleUrl: './client-dashboard.component.scss'

})

export class ClientDashboardComponent implements OnInit {

  user = computed(() => this.authService.user());



  savedProperties = [

    { id: '1', title: 'Villa Serenità', location: 'Tuscany, Italy', image: '/properties/villa1.jpg' },

    { id: '2', title: 'Modern Loft', location: 'New York, USA', image: '/properties/loft1.jpg' }

  ];



  recentlyViewed = [

    { id: '3', title: 'Coastal Estate', location: 'Malibu, USA', viewedAt: new Date() }

  ];



  constructor(private authService: AuthService) {}



  ngOnInit(): void {

  }

}

