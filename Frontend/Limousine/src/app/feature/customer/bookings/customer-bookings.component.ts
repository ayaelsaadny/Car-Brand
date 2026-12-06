import { Component, ChangeDetectionStrategy, PLATFORM_ID, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CustomerService } from '../../../core/services/customer.service';
import { PublicService } from '../../../core/services/public.service';
import { LanguageService } from '../../../core/services/language.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { BookingRequestItem } from '../../../core/interfaces/api.models';
import { AdminLoadingStateComponent } from '../../../shared/components/admin-state/admin-loading-state.component';
import { AdminErrorStateComponent } from '../../../shared/components/admin-state/admin-error-state.component';

@Component({
  selector: 'app-customer-bookings',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    AdminLoadingStateComponent,
    AdminErrorStateComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './customer-bookings.component.html',
  styleUrls: ['./customer-bookings.component.css']
})
export class CustomerBookingsComponent implements OnInit {
  private readonly customerService = inject(CustomerService);
  private readonly publicService = inject(PublicService);
  private readonly router = inject(Router);
  private readonly langService = inject(LanguageService);
  private readonly fb = inject(FormBuilder);
  private readonly transloco = inject(TranslocoService);
  readonly currencyService = inject(CurrencyService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly bookings = signal<BookingRequestItem[]>([]);
  readonly loading = signal<boolean>(true);
  readonly actionLoading = signal<boolean>(false);
  readonly loadError = signal<boolean>(false);
  readonly errorKey = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Modals state
  readonly selectedBooking = signal<BookingRequestItem | null>(null);
  readonly showDetailsModal = signal<boolean>(false);
  readonly showCancelModal = signal<boolean>(false);

  // Filters
  readonly statusFilter = signal<string>('all');
  readonly searchQuery = signal<string>('');

  // Cancellation Form
  readonly cancelForm: FormGroup = this.fb.group({
    cancellationReason: ['', [Validators.maxLength(500)]]
  });

  get currentLang(): string {
    return this.langService.currentLang();
  }

  // Metrics
  readonly totalCount = computed(() => this.bookings().length);

  readonly pendingCount = computed(() => 
    this.bookings().filter(b => this.matchesStatusName(b, 'pending')).length
  );

  readonly confirmedCount = computed(() => 
    this.bookings().filter(b => this.matchesStatusName(b, 'confirmed') || this.matchesStatusName(b, 'inprogress')).length
  );

  readonly completedCount = computed(() => 
    this.bookings().filter(b => this.matchesStatusName(b, 'completed')).length
  );

  readonly cancelledCount = computed(() => 
    this.bookings().filter(b => this.matchesStatusName(b, 'cancelled') || this.matchesStatusName(b, 'rejected')).length
  );

  // Filtered List
  readonly filteredBookings = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const filter = this.statusFilter().toLowerCase();

    return this.bookings().filter(b => {
      const matchesQuery = !query ||
        b.bookingReference?.toLowerCase().includes(query) ||
        b.serviceName?.toLowerCase().includes(query) ||
        b.pickupLocation?.toLowerCase().includes(query) ||
        b.dropoffLocation?.toLowerCase().includes(query) ||
        (b.vehicleName && b.vehicleName.toLowerCase().includes(query));

      const matchesStatus = filter === 'all' || this.matchesStatusName(b, filter);

      return matchesQuery && matchesStatus;
    });
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadBookings();
    }
  }

  loadBookings(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.errorKey.set(null);
    this.errorMessage.set(null);

    this.customerService.getMyBookings().subscribe({
      next: (res) => {
        this.loading.set(false);
        this.loadError.set(false);
        this.bookings.set(res.data || []);
      },
      error: (err: any) => {
        this.loading.set(false);
        this.loadError.set(true);
        const serverMsg = err?.error?.message;
        if (serverMsg) {
          this.errorMessage.set(serverMsg);
        } else {
          this.errorKey.set('customer.errorLoading');
        }
      }
    });
  }

  openDetails(booking: BookingRequestItem): void {
    this.selectedBooking.set(booking);
    this.showDetailsModal.set(true);

    // Fetch refreshed single booking details including timeline histories
    this.customerService.getMyBookingById(booking.id).subscribe({
      next: (res) => {
        if (res.data) {
          this.selectedBooking.set(res.data);
        }
      }
    });
  }

  closeDetails(): void {
    this.showDetailsModal.set(false);
    this.selectedBooking.set(null);
  }

  openCancelModal(booking: BookingRequestItem): void {
    this.selectedBooking.set(booking);
    this.cancelForm.reset();
    this.showCancelModal.set(true);
  }

  closeCancelModal(): void {
    this.showCancelModal.set(false);
    this.cancelForm.reset();
  }

  confirmCancellation(): void {
    const current = this.selectedBooking();
    if (!current) return;

    this.actionLoading.set(true);
    this.errorMessage.set(null);
    const reason = this.cancelForm.value.cancellationReason || undefined;

    this.customerService.cancelMyBooking(current.id, reason).subscribe({
      next: () => {
        this.actionLoading.set(false);
        this.successMessage.set(this.transloco.translate('customer.cancelSuccess'));
        this.closeCancelModal();
        this.loadBookings();
        setTimeout(() => this.successMessage.set(null), 5000);
      },
      error: (err: any) => {
        this.actionLoading.set(false);
        const msg = err?.error?.message || this.transloco.translate('customer.cancelError');
        this.errorMessage.set(msg);
      }
    });
  }

  canCancel(booking: BookingRequestItem): boolean {
    const status = String(booking.statusName || booking.status || '').toLowerCase();
    return status === 'pending' || status === '0' || status === 'confirmed' || status === '1';
  }

  canRate(booking: BookingRequestItem): boolean {
    return this.matchesStatusName(booking, 'completed') || this.matchesStatusName(booking, 'confirmed');
  }

  rateTrip(booking: BookingRequestItem): void {
    this.actionLoading.set(true);
    this.publicService.getBookingInvitation(booking.id).subscribe({
      next: (res) => {
        this.actionLoading.set(false);
        if (res.data?.token) {
          this.router.navigate(['/', this.currentLang, 'review'], {
            queryParams: { token: res.data.token }
          });
        }
      },
      error: (err: any) => {
        this.actionLoading.set(false);
        const msg = err?.error?.message || 'Unable to open review at this moment.';
        this.errorMessage.set(msg);
      }
    });
  }

  getStatusBadgeClass(booking: BookingRequestItem): string {
    const status = String(booking.statusName || booking.status || '').toLowerCase();
    switch (status) {
      case 'pending':
      case '0':
      case '1':
        return 'badge-pending';
      case 'confirmed':
      case 'accepted':
      case '2':
        return 'badge-confirmed';
      case 'inprogress':
      case '3':
        return 'badge-inprogress';
      case 'completed':
      case '4':
        return 'badge-completed';
      case 'cancelled':
      case '5':
        return 'badge-cancelled';
      case 'rejected':
      case '6':
        return 'badge-rejected';
      default:
        return 'badge-default';
    }
  }

  private matchesStatusName(b: BookingRequestItem, target: string): boolean {
    const s = String(b.statusName || b.status || '').toLowerCase();
    if (target === 'pending') return s === 'pending' || s === '0' || s === '1';
    if (target === 'confirmed') return s === 'confirmed' || s === 'accepted' || s === '1' || s === '2';
    if (target === 'inprogress') return s === 'inprogress' || s === '2' || s === '3';
    if (target === 'completed') return s === 'completed' || s === '3' || s === '4';
    if (target === 'cancelled') return s === 'cancelled' || s === '4' || s === '5';
    if (target === 'rejected') return s === 'rejected' || s === '5' || s === '6';
    return s === target;
  }
}
