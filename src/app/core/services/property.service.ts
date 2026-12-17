import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, of, delay, map } from 'rxjs';
import { Property, PropertyFilter } from '@core/models/property.models';
import { environment } from '@environments/environment';

/** Real South African property dummy data with verified addresses & coordinates */
/** True for the built-in demo listings (not a real property on the market). */
export function isSampleListing(id: string): boolean {
  return MOCK_PROPERTIES.some(p => p.id === id);
}

const MOCK_PROPERTIES: Property[] = [
  // --- GAUTENG ---
  {
    id: 'prop-001', title: 'Sandton Skye Penthouse', description: 'Ultra-modern penthouse on Sandton Drive with 360-degree city views, private rooftop pool and smart-home automation throughout.',
    location: { address: '158 West Street, Sandton Central', city: 'Sandton', province: 'Gauteng', country: 'South Africa', postalCode: '2196' },
    price: 18500000, currency: 'ZAR', type: 'luxury', status: 'available',
    images: ['https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '4' }, { name: 'Bathrooms', value: '3.5' }, { name: 'Floor Area', value: '450 m2' }, { name: 'Parking', value: '3' }],
    coordinates: { lat: -26.1068, lng: 28.0527 }, createdAt: new Date('2024-01-15'), updatedAt: new Date('2024-03-20')
  },
  {
    id: 'prop-002', title: 'Rosebank Towers Apartment', description: 'Designer apartment in the heart of Rosebank with direct access to the mall, gym and Gautrain station.',
    location: { address: '15 Tyrwhitt Avenue, Rosebank', city: 'Johannesburg', province: 'Gauteng', country: 'South Africa', postalCode: '2196' },
    price: 4200000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '2' }, { name: 'Bathrooms', value: '2' }, { name: 'Floor Area', value: '110 m2' }],
    coordinates: { lat: -26.1467, lng: 28.0403 }, createdAt: new Date('2024-02-10'), updatedAt: new Date('2024-04-05')
  },
  {
    id: 'prop-003', title: 'Waterfall Estate Family Home', description: 'Spacious 5-bedroom home in the award-winning Waterfall Estate with landscaped garden and community amenities.',
    location: { address: '42 Waterfall Avenue, Waterfall Estate', city: 'Midrand', province: 'Gauteng', country: 'South Africa', postalCode: '1685' },
    price: 5800000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '5' }, { name: 'Bathrooms', value: '3' }, { name: 'Stand Size', value: '850 m2' }, { name: 'Pool', value: 'Yes' }],
    coordinates: { lat: -25.9950, lng: 28.1080 }, createdAt: new Date('2024-01-28'), updatedAt: new Date('2024-03-15')
  },
  {
    id: 'prop-004', title: 'Silver Lakes Golf Estate', description: 'Elegant estate home overlooking the fairway with double-volume entrance, chef kitchen and separate cottage.',
    location: { address: '88 Silver Lakes Drive, Silver Lakes', city: 'Pretoria', province: 'Gauteng', country: 'South Africa', postalCode: '0081' },
    price: 9500000, currency: 'ZAR', type: 'luxury', status: 'available',
    images: ['https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '6' }, { name: 'Bathrooms', value: '4.5' }, { name: 'Stand Size', value: '1200 m2' }],
    coordinates: { lat: -25.7920, lng: 28.3450 }, createdAt: new Date('2024-02-20'), updatedAt: new Date('2024-04-18')
  },
  {
    id: 'prop-005', title: 'Menlyn Maine Office Space', description: 'Prime commercial office suite in Menlyn Maine with floor-to-ceiling glass, underground parking and 24-hour security.',
    location: { address: 'Shop 205, Menlyn Maine, Corobay Avenue', city: 'Pretoria', province: 'Gauteng', country: 'South Africa', postalCode: '0181' },
    price: 3200000, currency: 'ZAR', type: 'commercial', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Floor Area', value: '280 m2' }, { name: 'Parking', value: '6' }, { name: 'Reception', value: 'Yes' }],
    coordinates: { lat: -25.7815, lng: 28.2750 }, createdAt: new Date('2024-03-05'), updatedAt: new Date('2024-04-10')
  },
  {
    id: 'prop-006', title: 'Maboneng Warehouse Loft', description: 'Converted industrial warehouse in the Maboneng Precinct with exposed brick, high ceilings and artist studio space.',
    location: { address: '264 Fox Street, Maboneng', city: 'Johannesburg', province: 'Gauteng', country: 'South Africa', postalCode: '2094' },
    price: 2100000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '1' }, { name: 'Bathrooms', value: '1.5' }, { name: 'Floor Area', value: '160 m2' }],
    coordinates: { lat: -26.2041, lng: 28.0575 }, createdAt: new Date('2024-01-08'), updatedAt: new Date('2024-02-25')
  },

  // --- WESTERN CAPE ---
  {
    id: 'prop-007', title: 'Camps Bay Atlantic Villa', description: 'Iconic oceanfront villa on Victoria Road with infinity pool, wine cellar and direct beach access via private path.',
    location: { address: '62 Victoria Road, Camps Bay', city: 'Cape Town', province: 'Western Cape', country: 'South Africa', postalCode: '8005' },
    price: 68000000, currency: 'ZAR', type: 'luxury', status: 'available',
    images: ['https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '5' }, { name: 'Bathrooms', value: '5.5' }, { name: 'Stand Size', value: '850 m2' }, { name: 'Pool', value: 'Infinity' }],
    coordinates: { lat: -33.9503, lng: 18.3800 }, createdAt: new Date('2024-01-20'), updatedAt: new Date('2024-03-30')
  },
  {
    id: 'prop-008', title: 'City Bowl Heritage Apartment', description: 'Recently renovated Victorian apartment on Bree Street with original Oregon pine floors and modern kitchen.',
    location: { address: '127 Bree Street, City Bowl', city: 'Cape Town', province: 'Western Cape', country: 'South Africa', postalCode: '8001' },
    price: 3500000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '2' }, { name: 'Bathrooms', value: '1' }, { name: 'Floor Area', value: '95 m2' }],
    coordinates: { lat: -33.9215, lng: 18.4180 }, createdAt: new Date('2024-02-14'), updatedAt: new Date('2024-04-08')
  },
  {
    id: 'prop-009', title: 'Stellenbosch Wine Farm', description: 'Working wine estate on Helshoogte Pass with 22 hectares of vineyard, Cape Dutch homestead and guest cottages.',
    location: { address: 'Helshoogte Pass, Stellenbosch', city: 'Stellenbosch', province: 'Western Cape', country: 'South Africa', postalCode: '7600' },
    price: 95000000, currency: 'ZAR', type: 'land', status: 'available',
    images: ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'],
    timeline: [],
    features: [{ name: 'Hectares', value: '52' }, { name: 'Vineyards', value: '22 ha' }, { name: 'Cellar', value: 'Yes' }],
    coordinates: { lat: -33.9245, lng: 18.8650 }, createdAt: new Date('2024-01-05'), updatedAt: new Date('2024-02-28')
  },
  {
    id: 'prop-010', title: 'Sea Point Atlantic View', description: 'Sea-facing apartment on Beach Road with panoramic ocean views, newly renovated kitchen and secure underground parking.',
    location: { address: '240 Beach Road, Sea Point', city: 'Cape Town', province: 'Western Cape', country: 'South Africa', postalCode: '8005' },
    price: 6200000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '3' }, { name: 'Bathrooms', value: '2' }, { name: 'Floor Area', value: '145 m2' }],
    coordinates: { lat: -33.9200, lng: 18.3900 }, createdAt: new Date('2024-03-12'), updatedAt: new Date('2024-04-15')
  },
  {
    id: 'prop-011', title: 'Knysna Lagoon Plot', description: 'Rare vacant stand on Thesen Island with approved building plans for a 4-bedroom contemporary home.',
    location: { address: '45 Thesen Island, Knysna', city: 'Knysna', province: 'Western Cape', country: 'South Africa', postalCode: '6571' },
    price: 4800000, currency: 'ZAR', type: 'land', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Stand Size', value: '650 m2' }, { name: 'Waterfront', value: 'Yes' }, { name: 'Approved Plans', value: 'Yes' }],
    coordinates: { lat: -34.0425, lng: 23.0450 }, createdAt: new Date('2024-02-22'), updatedAt: new Date('2024-03-28')
  },

  // --- KWAZULU-NATAL ---
  {
    id: 'prop-012', title: 'Umhlanga Pearls Penthouse', description: 'Triple-story penthouse at The Pearls of Umhlanga with private rooftop pool, direct beach access and 24-hour concierge.',
    location: { address: ' Lagoon Drive, Umhlanga Rocks', city: 'Umhlanga', province: 'KwaZulu-Natal', country: 'South Africa', postalCode: '4320' },
    price: 22000000, currency: 'ZAR', type: 'luxury', status: 'available',
    images: ['https://images.unsplash.com/photo-1600607687644-c7171b42498f?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '4' }, { name: 'Bathrooms', value: '4.5' }, { name: 'Floor Area', value: '520 m2' }],
    coordinates: { lat: -29.7290, lng: 31.0850 }, createdAt: new Date('2024-01-18'), updatedAt: new Date('2024-03-22')
  },
  {
    id: 'prop-013', title: 'Ballito Simbithi Eco-Estate', description: 'Modern 4-bedroom home in the award-winning Simbithi Eco Estate with solar, rainwater harvesting and walking trails.',
    location: { address: '18 Simbithi Drive, Simbithi Eco Estate', city: 'Ballito', province: 'KwaZulu-Natal', country: 'South Africa', postalCode: '4420' },
    price: 6500000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '4' }, { name: 'Bathrooms', value: '3' }, { name: 'Stand Size', value: '750 m2' }],
    coordinates: { lat: -29.5370, lng: 31.2160 }, createdAt: new Date('2024-02-05'), updatedAt: new Date('2024-04-01')
  },
  {
    id: 'prop-014', title: 'Durban Berea Colonial Home', description: 'Grand double-story colonial home on Musgrave Road with wrap-around veranda, original pressed ceilings and mature garden.',
    location: { address: '147 Musgrave Road, Berea', city: 'Durban', province: 'KwaZulu-Natal', country: 'South Africa', postalCode: '4001' },
    price: 4800000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1600585154526-990dced4db0d?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '5' }, { name: 'Bathrooms', value: '3' }, { name: 'Stand Size', value: '900 m2' }],
    coordinates: { lat: -29.8450, lng: 31.0050 }, createdAt: new Date('2024-01-25'), updatedAt: new Date('2024-03-18')
  },
  {
    id: 'prop-015', title: 'Hilton Valley Commercial Park', description: 'Mixed-use commercial park in Hilton with retail frontage, office space and warehousing.',
    location: { address: '18 Hilton Avenue, Hilton', city: 'Pietermaritzburg', province: 'KwaZulu-Natal', country: 'South Africa', postalCode: '3245' },
    price: 12000000, currency: 'ZAR', type: 'commercial', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Floor Area', value: '1800 m2' }, { name: 'Parking', value: '40' }, { name: 'Loading Bay', value: 'Yes' }],
    coordinates: { lat: -29.5420, lng: 30.2980 }, createdAt: new Date('2024-03-08'), updatedAt: new Date('2024-04-12')
  },

  // --- EASTERN CAPE ---
  {
    id: 'prop-016', title: 'Summerstrand Beach House', description: 'Beachfront home on Marine Drive with direct beach access, open-plan living and undercover entertainment area.',
    location: { address: '42 Marine Drive, Summerstrand', city: 'Gqeberha', province: 'Eastern Cape', country: 'South Africa', postalCode: '6013' },
    price: 5800000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1600573472550-8090b5e0745e?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '4' }, { name: 'Bathrooms', value: '2.5' }, { name: 'Stand Size', value: '550 m2' }],
    coordinates: { lat: -33.9830, lng: 25.6550 }, createdAt: new Date('2024-02-18'), updatedAt: new Date('2024-04-06')
  },
  {
    id: 'prop-017', title: 'East London Esplanade Apartment', description: 'Sea-facing apartment on the Esplanade with panoramic Indian Ocean views, recently renovated bathrooms and secure parking.',
    location: { address: '205 Esplanade Road, Esplanade', city: 'East London', province: 'Eastern Cape', country: 'South Africa', postalCode: '5201' },
    price: 3100000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '3' }, { name: 'Bathrooms', value: '2' }, { name: 'Floor Area', value: '125 m2' }],
    coordinates: { lat: -33.0190, lng: 27.9120 }, createdAt: new Date('2024-03-01'), updatedAt: new Date('2024-04-14')
  },

  // --- FREE STATE ---
  {
    id: 'prop-018', title: 'Woodland Hills Estate', description: 'Grand family home in Woodland Hills with wrap-around garden, swimming pool and separate staff quarters.',
    location: { address: '15 Woodland Hills Estate, Woodland Hills', city: 'Bloemfontein', province: 'Free State', country: 'South Africa', postalCode: '9301' },
    price: 4200000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1600585154363-67eb9e2e2099?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '5' }, { name: 'Bathrooms', value: '3' }, { name: 'Stand Size', value: '1100 m2' }],
    coordinates: { lat: -29.1350, lng: 26.2100 }, createdAt: new Date('2024-01-12'), updatedAt: new Date('2024-03-05')
  },
  {
    id: 'prop-019', title: 'Clarens Mountain Retreat', description: 'Boutique guesthouse in the Maluti Mountains with 8 en-suite rooms, restaurant license and established guest base.',
    location: { address: '8 Main Street, Clarens', city: 'Clarens', province: 'Free State', country: 'South Africa', postalCode: '9707' },
    price: 8500000, currency: 'ZAR', type: 'commercial', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Rooms', value: '8' }, { name: 'Restaurant', value: 'Licensed' }, { name: 'Stand Size', value: '2000 m2' }],
    coordinates: { lat: -28.5150, lng: 28.4200 }, createdAt: new Date('2024-02-28'), updatedAt: new Date('2024-04-09')
  },

  // --- MPUMALANGA ---
  {
    id: 'prop-020', title: 'Nelspruit Riverside Estate', description: 'Riverfront estate on the Crocodile River with private boat launch, game-fenced boundary and established indigenous forest.',
    location: { address: '32 Riverside Drive, Nelspruit', city: 'Mbombela', province: 'Mpumalanga', country: 'South Africa', postalCode: '1200' },
    price: 15000000, currency: 'ZAR', type: 'luxury', status: 'available',
    images: ['https://images.unsplash.com/photo-1600566752355-35792bedcfea?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '5' }, { name: 'Bathrooms', value: '4' }, { name: 'Hectares', value: '4.5' }],
    coordinates: { lat: -25.4700, lng: 30.9800 }, createdAt: new Date('2024-01-30'), updatedAt: new Date('2024-03-25')
  },
  {
    id: 'prop-021', title: 'White River Country Lodge', description: 'Established safari lodge on the R40 with 12 en-suite chalets, swimming pool, boma and conference facility.',
    location: { address: 'R40 Road, White River', city: 'White River', province: 'Mpumalanga', country: 'South Africa', postalCode: '1240' },
    price: 14000000, currency: 'ZAR', type: 'commercial', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Chalets', value: '12' }, { name: 'Conference', value: '80 pax' }, { name: 'Hectares', value: '8' }],
    coordinates: { lat: -25.3350, lng: 31.0120 }, createdAt: new Date('2024-03-15'), updatedAt: new Date('2024-04-20')
  },

  // --- LIMPOPO ---
  {
    id: 'prop-022', title: 'Polokwane Office Complex', description: 'Modern A-grade office block in Polokwane CBD with basement parking, generator backup and fibre connectivity.',
    location: { address: '58 Hans van Rensburg Street, Polokwane Central', city: 'Polokwane', province: 'Limpopo', country: 'South Africa', postalCode: '0699' },
    price: 9500000, currency: 'ZAR', type: 'commercial', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Floor Area', value: '2200 m2' }, { name: 'Parking', value: '45' }, { name: 'Generator', value: 'Yes' }],
    coordinates: { lat: -23.9050, lng: 29.4550 }, createdAt: new Date('2024-02-08'), updatedAt: new Date('2024-04-03')
  },
  {
    id: 'prop-023', title: 'Hoedspruit Bush Villa', description: 'Architectural bush villa on a 5-hectare stand within the Hoedspruit Wildlife Estate with regular game sightings.',
    location: { address: '14 R527, Hoedspruit Wildlife Estate', city: 'Hoedspruit', province: 'Limpopo', country: 'South Africa', postalCode: '1380' },
    price: 7200000, currency: 'ZAR', type: 'luxury', status: 'available',
    images: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '4' }, { name: 'Bathrooms', value: '3.5' }, { name: 'Hectares', value: '5' }],
    coordinates: { lat: -24.3500, lng: 30.9500 }, createdAt: new Date('2024-03-22'), updatedAt: new Date('2024-04-16')
  },

  // --- NORTH WEST ---
  {
    id: 'prop-024', title: 'Sun City Presidential Suite', description: 'Presidential suite in the Sun City Hotel complex with private golf cart access, butler service and VIP pool access.',
    location: { address: 'Sun City Resort, R556', city: 'Sun City', province: 'North West', country: 'South Africa', postalCode: '0316' },
    price: 12000000, currency: 'ZAR', type: 'luxury', status: 'available',
    images: ['https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '4' }, { name: 'Bathrooms', value: '4' }, { name: 'Golf Access', value: 'Gary Player' }],
    coordinates: { lat: -25.3350, lng: 27.0900 }, createdAt: new Date('2024-01-22'), updatedAt: new Date('2024-03-10')
  },
  {
    id: 'prop-025', title: 'Rustenburg Platinum Belt Warehouse', description: 'Industrial warehouse in the Rustenburg Platinum Belt with 8m height, 3-phase power and truck turnaround.',
    location: { address: '25 Ferro Road, Rustenburg Industrial', city: 'Rustenburg', province: 'North West', country: 'South Africa', postalCode: '0299' },
    price: 8500000, currency: 'ZAR', type: 'commercial', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Floor Area', value: '3500 m2' }, { name: 'Height', value: '8m' }, { name: 'Yard', value: '2000 m2' }],
    coordinates: { lat: -25.6650, lng: 27.2450 }, createdAt: new Date('2024-03-18'), updatedAt: new Date('2024-04-11')
  },

  // --- NORTHERN CAPE ---
  {
    id: 'prop-026', title: 'Kimberley Big Hole Heritage House', description: 'Victorian-era home on Du Toitspan Road near the Big Hole with pressed ceilings, original fireplaces and heritage status.',
    location: { address: '77 Du Toitspan Road, Kimberley Central', city: 'Kimberley', province: 'Northern Cape', country: 'South Africa', postalCode: '8301' },
    price: 2800000, currency: 'ZAR', type: 'residential', status: 'available',
    images: ['https://images.unsplash.com/photo-1600585154526-990dced4db0d?w=800'],
    timeline: [],
    features: [{ name: 'Bedrooms', value: '4' }, { name: 'Bathrooms', value: '2' }, { name: 'Erf Size', value: '800 m2' }, { name: 'Heritage', value: 'Grade II' }],
    coordinates: { lat: -28.7350, lng: 24.7650 }, createdAt: new Date('2024-02-12'), updatedAt: new Date('2024-04-07')
  },
  {
    id: 'prop-027', title: 'Upington Orange River Farm', description: 'Irrigated table grape farm on the Orange River with 45 hectares under production, packhouse and export certification.',
    location: { address: 'R360 Road, Upington District', city: 'Upington', province: 'Northern Cape', country: 'South Africa', postalCode: '8800' },
    price: 42000000, currency: 'ZAR', type: 'land', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Hectares', value: '85' }, { name: 'Irrigated', value: '45 ha' }, { name: 'Packhouse', value: 'Yes' }],
    coordinates: { lat: -28.4050, lng: 21.2550 }, createdAt: new Date('2024-01-08'), updatedAt: new Date('2024-03-01')
  },

  // --- NORTHERN CAPE (additional) ---
  {
    id: 'prop-028', title: 'Springbok Karoo Guest Farm', description: 'Off-grid guest farm in the Namaqualand with solar power, 4 guest cottages and spectacular wildflower displays in spring.',
    location: { address: 'R355, Springbok District', city: 'Springbok', province: 'Northern Cape', country: 'South Africa', postalCode: '8240' },
    price: 5500000, currency: 'ZAR', type: 'commercial', status: 'available',
    images: [],
    timeline: [],
    features: [{ name: 'Cottages', value: '4' }, { name: 'Hectares', value: '120' }, { name: 'Solar', value: '25 kW' }],
    coordinates: { lat: -29.6700, lng: 17.8800 }, createdAt: new Date('2024-03-25'), updatedAt: new Date('2024-04-19')
  }
];

const LS_KEY = 'property4d_properties';

/** Deep clone + revive Dates from ISO strings */
function reviveProperties(data: any[]): Property[] {
  return data.map(p => ({
    ...p,
    createdAt: new Date(p.createdAt),
    updatedAt: new Date(p.updatedAt),
    timeline: (p.timeline || []).map((t: any) => ({ ...t, date: new Date(t.date) }))
  }));
}

@Injectable({
  providedIn: 'root'
})
export class PropertyService {
  private properties = signal<Property[]>([]);
  private selectedProperty = signal<Property | null>(null);
  private isLoading = signal<boolean>(false);

  readonly properties$ = this.properties.asReadonly();
  readonly selectedProperty$ = this.selectedProperty.asReadonly();
  readonly isLoading$ = this.isLoading.asReadonly();

  constructor(private http: HttpClient) {
    this.loadFromStorage();
  }

  /** Persist current MOCK_PROPERTIES array to localStorage */
  private saveToStorage(): void {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(MOCK_PROPERTIES));
    } catch (e) {
      console.warn('Failed to save properties to localStorage', e);
    }
  }

  /** Load properties from localStorage, or keep defaults */
  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const revived = reviveProperties(parsed);
        // Replace MOCK_PROPERTIES contents in-place so all existing references stay valid
        MOCK_PROPERTIES.length = 0;
        MOCK_PROPERTIES.push(...revived);
        this.properties.set([...MOCK_PROPERTIES]);
      }
    } catch (e) {
      console.warn('Failed to load properties from localStorage', e);
    }
  }

  /** Export all properties as a downloadable JSON document */
  exportToJSON(filename = 'property4d-listings.json'): void {
    const data = {
      exportedAt: new Date().toISOString(),
      version: '1.0',
      count: MOCK_PROPERTIES.length,
      properties: MOCK_PROPERTIES
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /** Reset to original dummy data (wipes localStorage copy) */
  resetToDefaults(): void {
    localStorage.removeItem(LS_KEY);
    location.reload();
  }

  // ==================== READ ====================

  getProperties(filter?: PropertyFilter): Observable<Property[]> {
    this.isLoading.set(true);

    // Use mock data for development
    if (!environment.production) {
      return this.mockGetProperties(filter);
    }

    return this.http.get<Property[]>(`${environment.apiUrl}/properties`, {
      params: this.buildFilterParams(filter)
    }).pipe(
      tap(properties => {
        this.properties.set(properties);
        this.isLoading.set(false);
      })
    );
  }

  getPropertyById(id: string): Observable<Property> {
    this.isLoading.set(true);

    if (!environment.production) {
      return this.mockGetPropertyById(id);
    }

    return this.http.get<Property>(`${environment.apiUrl}/properties/${id}`).pipe(
      tap(property => {
        this.selectedProperty.set(property);
        this.isLoading.set(false);
      })
    );
  }

  searchProperties(searchTerm: string): Observable<Property[]> {
    if (!environment.production) {
      return of(MOCK_PROPERTIES).pipe(
        delay(300),
        map(props => props.filter(p =>
          p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.location.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.location.province.toLowerCase().includes(searchTerm.toLowerCase())
        )),
        tap(properties => this.properties.set(properties))
      );
    }

    return this.http.get<Property[]>(`${environment.apiUrl}/properties/search`, {
      params: { q: searchTerm }
    }).pipe(
      tap(properties => this.properties.set(properties))
    );
  }

  // ==================== CREATE ====================

  createProperty(property: Omit<Property, 'id' | 'createdAt' | 'updatedAt'>): Observable<Property> {
    const newProperty: Property = {
      ...property,
      id: this.generateId(),
      createdAt: new Date(),
      updatedAt: new Date()
    };

    if (!environment.production) {
      return of(newProperty).pipe(
        delay(400),
        tap(p => {
          MOCK_PROPERTIES.push(p);
          this.properties.set([...MOCK_PROPERTIES]);
          this.saveToStorage();
        })
      );
    }

    return this.http.post<Property>(`${environment.apiUrl}/properties`, newProperty);
  }

  // ==================== UPDATE ====================

  updateProperty(id: string, updates: Partial<Property>): Observable<Property> {
    if (!environment.production) {
      const idx = MOCK_PROPERTIES.findIndex(p => p.id === id);
      if (idx === -1) throw new Error(`Property ${id} not found`);

      const updated: Property = {
        ...MOCK_PROPERTIES[idx],
        ...updates,
        id, // prevent ID change
        updatedAt: new Date()
      };
      MOCK_PROPERTIES[idx] = updated;

      return of(updated).pipe(
        delay(300),
        tap(p => {
          this.properties.set([...MOCK_PROPERTIES]);
          if (this.selectedProperty$()?.id === id) {
            this.selectedProperty.set(p);
          }
          this.saveToStorage();
        })
      );
    }

    return this.http.patch<Property>(`${environment.apiUrl}/properties/${id}`, updates);
  }

  // ==================== DELETE ====================

  deleteProperty(id: string): Observable<void> {
    if (!environment.production) {
      const idx = MOCK_PROPERTIES.findIndex(p => p.id === id);
      if (idx === -1) throw new Error(`Property ${id} not found`);

      MOCK_PROPERTIES.splice(idx, 1);
      return of(undefined).pipe(
        delay(300),
        tap(() => {
          this.properties.set([...MOCK_PROPERTIES]);
          if (this.selectedProperty$()?.id === id) {
            this.selectedProperty.set(null);
          }
          this.saveToStorage();
        })
      );
    }

    return this.http.delete<void>(`${environment.apiUrl}/properties/${id}`);
  }

  // ==================== MOCK HELPERS ====================

  private mockGetProperties(filter?: PropertyFilter): Observable<Property[]> {
    let result = [...MOCK_PROPERTIES];

    if (filter?.type?.length) {
      result = result.filter(p => filter.type!.includes(p.type));
    }
    if (filter?.priceRange) {
      result = result.filter(p => p.price >= filter.priceRange![0] && p.price <= filter.priceRange![1]);
    }
    if (filter?.location) {
      const loc = filter.location.toLowerCase();
      result = result.filter(p =>
        p.location.city.toLowerCase().includes(loc) ||
        p.location.province.toLowerCase().includes(loc)
      );
    }
    if (filter?.status?.length) {
      result = result.filter(p => filter.status!.includes(p.status));
    }
    if (filter?.searchTerm) {
      const term = filter.searchTerm.toLowerCase();
      result = result.filter(p =>
        p.title.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term)
      );
    }

    return of(result).pipe(
      delay(500),
      tap(properties => {
        this.properties.set(properties);
        this.isLoading.set(false);
      })
    );
  }

  private mockGetPropertyById(id: string): Observable<Property> {
    const property = MOCK_PROPERTIES.find(p => p.id === id);
    if (!property) throw new Error(`Property ${id} not found`);

    return of(property).pipe(
      delay(300),
      tap(p => {
        this.selectedProperty.set(p);
        this.isLoading.set(false);
      })
    );
  }

  private generateId(): string {
    return 'prop-' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
  }

  private buildFilterParams(filter?: PropertyFilter): Record<string, string> {
    if (!filter) return {};

    const params: Record<string, string> = {};

    if (filter.type?.length) {
      params['type'] = filter.type.join(',');
    }
    if (filter.priceRange) {
      params['minPrice'] = filter.priceRange[0].toString();
      params['maxPrice'] = filter.priceRange[1].toString();
    }
    if (filter.location) {
      params['location'] = filter.location;
    }
    if (filter.status?.length) {
      params['status'] = filter.status.join(',');
    }
    if (filter.searchTerm) {
      params['search'] = filter.searchTerm;
    }

    return params;
  }

  clearSelection(): void {
    this.selectedProperty.set(null);
  }
}
