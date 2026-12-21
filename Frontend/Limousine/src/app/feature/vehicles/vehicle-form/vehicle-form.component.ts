import { Component, ChangeDetectionStrategy, inject, input, output, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { CurrencyService } from '../../../core/services/currency.service';
import { Vehicle, CreateVehicleRequest, UpdateVehicleRequest } from '../../../core/interfaces/api.models';

@Component({
  selector: 'app-vehicle-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    TranslocoPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vehicle-form.component.html',
  styleUrls: ['./vehicle-form.component.css']
})
export class VehicleFormComponent {
  private readonly fb = inject(FormBuilder);
  readonly currencyService = inject(CurrencyService);

  vehicle = input<Vehicle | null>(null);
  isOpen = input<boolean>(false);
  isSaving = input<boolean>(false);

  saved = output<{ id?: number; payload: CreateVehicleRequest | UpdateVehicleRequest }>();
  closed = output<void>();

  readonly form: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    make: ['', [Validators.required, Validators.maxLength(100)]],
    model: ['', [Validators.required, Validators.maxLength(100)]],
    year: [new Date().getFullYear(), [Validators.required, Validators.min(1900), Validators.max(2100)]],
    licensePlate: ['', [Validators.required, Validators.maxLength(50)]],
    color: ['', [Validators.maxLength(50)]],
    passengerCapacity: [4, [Validators.required, Validators.min(1), Validators.max(100)]],
    luggageCapacity: [3, [Validators.required, Validators.min(0), Validators.max(100)]],
    pricePerKm: [null, [Validators.min(0)]],
    description: ['', [Validators.maxLength(1000)]],
    features: ['', [Validators.maxLength(1000)]],
    isActive: [true],
    isDefault: [false]
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      if (!open) return;

      const v = this.vehicle();
      if (v) {
        this.form.patchValue({
          name: v.name,
          make: v.make,
          model: v.model,
          year: v.year,
          licensePlate: v.licensePlate,
          color: v.color || '',
          passengerCapacity: v.passengerCapacity,
          luggageCapacity: v.luggageCapacity,
          pricePerKm: v.pricePerKm ?? null,
          description: v.description || '',
          features: v.features || '',
          isActive: v.isActive,
          isDefault: v.isDefault
        });
      } else {
        this.form.reset({
          name: '',
          make: '',
          model: '',
          year: new Date().getFullYear(),
          licensePlate: '',
          color: '',
          passengerCapacity: 4,
          luggageCapacity: 3,
          pricePerKm: null,
          description: '',
          features: '',
          isActive: true,
          isDefault: false
        });
      }
    });
  }
  /** Names of the fields that block saving (shown next to the Save button). */
  invalidFields(): string[] {
    const labels: Record<string, string> = {
      name: 'Name', make: 'Make', model: 'Model', year: 'Year (1900-2100)', licensePlate: 'License plate',
      color: 'Color (max 50 characters)', passengerCapacity: 'Passengers (1-100)', luggageCapacity: 'Luggage (0-100)',
      pricePerHour: 'Price per hour (more than 0)', pricePerKm: 'Price per km (0 or more)',
      description: 'Description (max 1000 characters)', features: 'Features (max 1000 characters)'
    };
    return Object.keys(this.form.controls)
      .filter(k => this.form.get(k)?.invalid)
      .map(k => labels[k] ?? k);
  }

  isEditing(): boolean {
    return !!this.vehicle();
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const val = this.form.value;
    const payload: CreateVehicleRequest | UpdateVehicleRequest = {
      name: val.name,
      make: val.make,
      model: val.model,
      year: Number(val.year),
      licensePlate: val.licensePlate,
      color: val.color || undefined,
      passengerCapacity: Number(val.passengerCapacity),
      luggageCapacity: Number(val.luggageCapacity),
      pricePerHour: 0, // hourly price is no longer used
      pricePerKm: val.pricePerKm !== null && val.pricePerKm !== '' ? Number(val.pricePerKm) : undefined,
      description: val.description || undefined,
      features: val.features || undefined,
      isActive: Boolean(val.isActive),
      isDefault: Boolean(val.isDefault)
    };

    const currentId = this.vehicle()?.id;
    this.saved.emit({ id: currentId, payload });
  }

  onClose(): void {
    this.closed.emit();
  }
}
