import { Component, ChangeDetectionStrategy, inject, input, output, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { BookingRequestItem } from '../../../core/interfaces/api.models';

export type BookingActionType = 'accept' | 'reject' | 'complete' | 'cancel';

@Component({
  selector: 'app-booking-action-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    TranslocoPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking-action-modal.component.html',
  styleUrls: ['./booking-action-modal.component.css']
})
export class BookingActionModalComponent {
  private readonly fb = inject(FormBuilder);

  booking = input<BookingRequestItem | null>(null);
  actionType = input<BookingActionType | null>(null);
  isOpen = input<boolean>(false);
  isLoading = input<boolean>(false);

  confirmed = output<{ type: BookingActionType; reason?: string; notes?: string; price?: number }>();
  closed = output<void>();

  readonly form: FormGroup = this.fb.group({
    reason: ['', [Validators.maxLength(500)]],
    notes: ['', [Validators.maxLength(1000)]],
    price: [null, [Validators.min(1), Validators.max(100000)]]
  });

  // A package booking cannot be accepted without a price
  get priceRequired(): boolean {
    return this.actionType() === 'accept' && !!this.booking()?.packageId;
  }

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.form.reset({ reason: '', notes: '', price: null });
      }
    });
  }

  onSubmit(): void {
    const type = this.actionType();
    if (!type) return;

    const val = this.form.value;
    const rawPrice = val.price === null || val.price === '' || val.price === undefined ? null : Number(val.price);
    const priceControl = this.form.get('price');
    if (this.priceRequired && !(rawPrice && rawPrice > 0)) {
      priceControl?.markAsTouched();
      return;
    }
    if (priceControl?.invalid) {
      priceControl.markAsTouched();
      return;
    }
    this.confirmed.emit({
      type,
      reason: val.reason?.trim() || undefined,
      notes: val.notes?.trim() || undefined,
      price: type === 'accept' && rawPrice && rawPrice > 0 ? rawPrice : undefined
    });
  }

  onClose(): void {
    this.closed.emit();
  }
}
