import { Component, EventEmitter, Input, Output, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
  FormArray,
  ValidatorFn,
  AbstractControl
} from '@angular/forms';
import { PropertyService } from '@core/services/property.service';
import { Property } from '@core/models/property.models';
import { guessLocationName } from '@core/utils/geo.utils';

export interface PolygonData {
  coordinates: [number, number][];
  areaSqm: number;
  perimeterM: number;
  areaFormatted: string;
  perimeterFormatted: string;
}

function minArrayLength(min: number): ValidatorFn {
  return (control: AbstractControl) => {
    const arr = control as FormArray;
    return arr.length >= min ? null : { minArrayLength: { required: min, actual: arr.length } };
  };
}

@Component({
  selector: 'app-property-creation-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './property-creation-modal.component.html',
  styleUrl: './property-creation-modal.component.scss'
})
export class PropertyCreationModalComponent implements OnInit {
  @Input() polygonData: PolygonData | null = null;
  @Output() close = new EventEmitter<void>();
  @Output() created = new EventEmitter<Property>();

  form!: FormGroup;
  isSubmitting = signal(false);
  submitError = signal<string | null>(null);

  propertyTypes = ['residential', 'commercial', 'land', 'luxury'] as const;
  propertyStatuses = ['available', 'sold', 'pending'] as const;
  featureCategories = ['size', 'amenity', 'architectural', 'investment'] as const;

  constructor(
    private fb: FormBuilder,
    private propertyService: PropertyService
  ) {}

  ngOnInit(): void {
    const guessed = this.polygonData
      ? guessLocationName(this.polygonData.coordinates[0][0], this.polygonData.coordinates[0][1])
      : { city: '', province: '' };

    this.form = this.fb.group({
      title: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(120)]],
      description: ['', [Validators.required, Validators.minLength(20)]],
      type: ['residential', Validators.required],
      status: ['available', Validators.required],
      price: [0, [Validators.required, Validators.min(1)]],
      currency: ['ZAR'],

      // Location
      address: ['', [Validators.required, Validators.minLength(5)]],
      city: [guessed.city, Validators.required],
      province: [guessed.province, Validators.required],
      country: ['South Africa', Validators.required],
      postalCode: [''],

      // Features array
      features: this.fb.array([
        this.createFeatureGroup('Bedrooms', 0, 'size'),
        this.createFeatureGroup('Bathrooms', 0, 'size'),
        this.createFeatureGroup('Garages', 0, 'amenity'),
        this.createFeatureGroup('Swimming Pool', false, 'amenity'),
        this.createFeatureGroup('Security', false, 'amenity'),
      ]),

      // Images (at least one required)
      images: this.fb.array(
        [this.fb.control('https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800')],
        [minArrayLength(1)]
      )
    });
  }

  get features(): FormArray {
    return this.form.get('features') as FormArray;
  }

  get images(): FormArray {
    return this.form.get('images') as FormArray;
  }

  private createFeatureGroup(name: string, value: string | number | boolean, category: string): FormGroup {
    return this.fb.group({
      name: [name, Validators.required],
      value: [value, Validators.required],
      category: [category]
    });
  }

  addFeature(): void {
    this.features.push(this.createFeatureGroup('', '', 'amenity'));
  }

  removeFeature(index: number): void {
    if (this.features.length > 1) {
      this.features.removeAt(index);
    }
  }

  addImage(): void {
    this.images.push(this.fb.control('', [Validators.required]));
  }

  removeImage(index: number): void {
    if (this.images.length > 1) {
      this.images.removeAt(index);
    }
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.submitError.set(null);

    const formValue = this.form.value;

    const propertyData = {
      title: formValue.title,
      description: formValue.description,
      location: {
        address: formValue.address,
        city: formValue.city,
        province: formValue.province,
        country: formValue.country,
        postalCode: formValue.postalCode || undefined
      },
      price: Number(formValue.price),
      currency: formValue.currency,
      type: formValue.type,
      status: formValue.status,
      images: formValue.images,
      features: formValue.features,
      coordinates: this.polygonData
        ? {
            lat: this.polygonData.coordinates[0][1],
            lng: this.polygonData.coordinates[0][0]
          }
        : { lat: 0, lng: 0 },
      timeline: []
    };

    this.propertyService.createProperty(propertyData).subscribe({
      next: (property) => {
        this.isSubmitting.set(false);
        this.created.emit(property);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.submitError.set(err.message || 'Failed to create property. Please try again.');
      }
    });
  }

  onClose(): void {
    this.close.emit();
  }

  // Helper for template
  hasError(controlName: string, error: string): boolean {
    const ctrl = this.form.get(controlName);
    return !!ctrl && ctrl.touched && ctrl.hasError(error);
  }

  hasFeatureError(index: number, field: string, error: string): boolean {
    const group = this.features.at(index) as FormGroup;
    const ctrl = group.get(field);
    return !!ctrl && ctrl.touched && ctrl.hasError(error);
  }
}
