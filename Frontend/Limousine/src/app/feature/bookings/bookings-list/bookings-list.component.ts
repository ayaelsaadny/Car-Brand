import { Component, ChangeDetectionStrategy, PLATFORM_ID, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BookingsService } from '../../../core/services/bookings.service';
import { PublicService } from '../../../core/services/public.service';
import { AdminBadgeService } from '../../../core/services/admin-badge.service';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { ToastService } from '../../../core/services/toast.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { BookingRequestItem } from '../../../core/interfaces/api.models';
import { BookingDetailModalComponent } from '../booking-detail-modal/booking-detail-modal.component';
import { BookingActionModalComponent, BookingActionType } from '../booking-action-modal/booking-action-modal.component';
import { BookingCreateModalComponent } from '../booking-create-modal/booking-create-modal.component';
import { AdminLoadingStateComponent } from '../../../shared/components/admin-state/admin-loading-state.component';
import { AdminErrorStateComponent } from '../../../shared/components/admin-state/admin-error-state.component';
import { AdminEmptyStateComponent } from '../../../shared/components/admin-state/admin-empty-state.component';
import { AdminPaginationComponent } from '../../../shared/components/admin-pagination/admin-pagination.component';
import { exportToCsv } from '../../../core/utils/export.utils';

@Component({
  selector: 'app-bookings-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoPipe,
    BookingDetailModalComponent,
    BookingActionModalComponent,
    BookingCreateModalComponent,
    AdminLoadingStateComponent,
    AdminErrorStateComponent,
    AdminEmptyStateComponent,
    AdminPaginationComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bookings-list.component.html',
  styleUrls: ['./bookings-list.component.css']
})
export class BookingsListComponent implements OnInit {
  private readonly bookingsService = inject(BookingsService);
  private readonly publicService = inject(PublicService);
  private readonly adminBadgeService = inject(AdminBadgeService);
  readonly authService = inject(AuthService);
  private readonly langService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toast = inject(ToastService);
  readonly currencyService = inject(CurrencyService);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);

  readonly bookings = signal<BookingRequestItem[]>([]);
  readonly loading = signal<boolean>(true);
  readonly actionLoading = signal<boolean>(false);
  readonly loadError = signal<boolean>(false);
  readonly errorKey = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly copiedReviewBookingId = signal<number | null>(null);

  // Selected Booking & Action Modal State
  readonly isDetailsModalOpen = signal<boolean>(false);
  readonly isActionModalOpen = signal<boolean>(false);
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly actionModalType = signal<BookingActionType | null>(null);
  readonly selectedBooking = signal<BookingRequestItem | null>(null);

  // Filter & Search Signals
  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<string>('all');
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  readonly paginatedBookings = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredBookings().slice(start, start + this.pageSize());
  });

  onSearchChange(q: string): void {
    this.searchQuery.set(q);
    this.currentPage.set(1);
  }

  onStatusFilterChange(status: string): void {
    this.statusFilter.set(status);
    this.currentPage.set(1);
  }

  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(1);
  }

  exportCsv(): void {
    const headers = ['Reference', 'Client Name', 'Email', 'Phone', 'Service', 'Vehicle', 'Pickup', 'Dropoff', 'Date', `Fare (${this.currencyService.currency()})`, 'Status'];
    const rows = this.filteredBookings().map(b => [
      b.bookingReference,
      b.customerName,
      b.customerEmail,
      b.customerPhone,
      b.serviceName,
      b.vehicleName || '',
      b.pickupLocation,
      b.dropoffLocation,
      b.pickupDateTime || b.pickupDate,
      b.estimatedPrice ?? '',
      b.statusName || b.status
    ]);
    exportToCsv(`bookings-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    this.toast.success(this.transloco.translate('common.exportSuccess'));
  }

  // Role permissions
  readonly isStaff = computed(() => this.authService.isStaff());
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly isCustomer = computed(() => this.authService.isCustomer());

  get currentLang(): string {
    return this.langService.currentLang();
  }

  readonly filteredBookings = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const filter = this.statusFilter().toLowerCase();

    return this.bookings().filter(b => {
      const matchesQuery = !query ||
        b.bookingReference?.toLowerCase().includes(query) ||
        b.customerName?.toLowerCase().includes(query) ||
        b.customerEmail?.toLowerCase().includes(query) ||
        b.customerPhone?.toLowerCase().includes(query) ||
        b.serviceName?.toLowerCase().includes(query);

      const statusStr = String(b.statusName || b.status || '').toLowerCase();
      const matchesStatus = filter === 'all' || statusStr === filter;

      return matchesQuery && matchesStatus;
    });
  });

  readonly stats = computed(() => {
    const list = this.bookings();
    return {
      total: list.length,
      pending: list.filter(b => String(b.statusName || b.status).toLowerCase() === 'pending').length,
      confirmed: list.filter(b => {
        const s = String(b.statusName || b.status).toLowerCase();
        return s === 'confirmed' || s === 'accepted';
      }).length,
      completed: list.filter(b => String(b.statusName || b.status).toLowerCase() === 'completed').length,
      cancelled: list.filter(b => {
        const s = String(b.statusName || b.status).toLowerCase();
        return s === 'cancelled' || s === 'rejected';
      }).length
    };
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadBookings();
    }
    this.route.queryParams.subscribe(params => {
      if (params['create'] === 'true') {
        this.openCreateModal();
      }
      if (typeof params['search'] === 'string') {
        this.searchQuery.set(params['search']);
        this.currentPage.set(1);
      }
    });
  }

  openCreateModal(): void {
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.isCreateModalOpen.set(false);
  }

  onBookingCreated(item: BookingRequestItem): void {
    this.closeCreateModal();
    const msg = this.transloco.translate('bookingsPage.createdSuccess') || 'Booking reservation created successfully.';
    this.successMessage.set(msg);
    this.toast.success(msg);
    setTimeout(() => this.successMessage.set(null), 4000);
    this.loadBookings();
  }

  loadBookings(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.errorKey.set(null);
    this.errorMessage.set(null);

    // If customer, fetch user's own bookings; if staff/admin, fetch all fleet bookings
    const fetchObs = this.isCustomer()
      ? this.bookingsService.getMyBookings()
      : this.bookingsService.getAllBookings();

    fetchObs.subscribe({
      next: (res) => {
        this.loading.set(false);
        this.loadError.set(false);
        this.bookings.set(res.data || []);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(true);
        const serverMsg = err?.error?.message;
        if (serverMsg) {
          this.errorMessage.set(serverMsg);
        } else {
          this.errorKey.set('bookingsPage.errorLoading');
        }
      }
    });
  }

  openDetailsModal(booking: BookingRequestItem): void {
    this.selectedBooking.set(booking);
    this.isDetailsModalOpen.set(true);
  }

  closeDetailsModal(): void {
    this.isDetailsModalOpen.set(false);
    this.selectedBooking.set(null);
  }

  openActionModal(booking: BookingRequestItem, type: BookingActionType): void {
    this.selectedBooking.set(booking);
    this.actionModalType.set(type);
    this.isActionModalOpen.set(true);
  }

  closeActionModal(): void {
    this.isActionModalOpen.set(false);
    this.actionModalType.set(null);
    this.selectedBooking.set(null);
  }

  onActionConfirmed(event: { type: BookingActionType; reason?: string; notes?: string }): void {
    const booking = this.selectedBooking();
    if (!booking) return;

    this.actionLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    if (event.type === 'accept') {
      this.bookingsService.acceptBooking(booking.id, { notes: event.notes }).subscribe({
        next: (res) => this.handleActionSuccess(res.data || { ...booking, status: 2, statusName: 'Confirmed' }, 'bookingsPage.acceptedSuccess'),
        error: (err) => this.handleActionError(err)
      });
    } else if (event.type === 'reject') {
      this.bookingsService.rejectBooking(booking.id, { rejectionReason: event.reason || 'Booking capacity full' }).subscribe({
        next: (res) => this.handleActionSuccess(res.data || { ...booking, status: 6, statusName: 'Rejected' }, 'bookingsPage.rejectedSuccess'),
        error: (err) => this.handleActionError(err)
      });
    } else if (event.type === 'complete') {
      this.bookingsService.completeBooking(booking.id, { notes: event.notes }).subscribe({
        next: (res) => this.handleActionSuccess(res.data || { ...booking, status: 4, statusName: 'Completed' }, 'bookingsPage.completedSuccess'),
        error: (err) => this.handleActionError(err)
      });
    } else if (event.type === 'cancel') {
      this.bookingsService.cancelBooking(booking.id, { cancellationReason: event.reason || 'Customer request' }, this.isAdmin()).subscribe({
        next: (res) => this.handleActionSuccess(res.data || { ...booking, status: 5, statusName: 'Cancelled' }, 'bookingsPage.cancelledSuccess'),
        error: (err) => this.handleActionError(err)
      });
    }
  }

  private handleActionSuccess(updated: BookingRequestItem, msgKey: string): void {
    this.actionLoading.set(false);
    this.closeActionModal();
    const msg = this.transloco.translate(msgKey);
    this.successMessage.set(msg);
    this.toast.success(msg);
    setTimeout(() => this.successMessage.set(null), 4000);
    this.bookings.update(list => list.map(b => b.id === updated.id ? updated : b));
    this.adminBadgeService.refresh();
  }

  private handleActionError(err: any): void {
    this.actionLoading.set(false);
    const msg = err?.error?.message || this.transloco.translate('bookingsPage.errorAction');
    this.errorMessage.set(msg);
    this.toast.error(msg);
  }

  copyReviewLink(booking: BookingRequestItem): void {
    this.publicService.getBookingInvitation(booking.id).subscribe({
      next: (res) => {
        if (res.data?.token) {
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          const reviewUrl = origin ? `${origin}/${this.currentLang}/review?token=${res.data.token}` : res.data.reviewUrl;
          navigator.clipboard.writeText(reviewUrl).then(() => {
            this.copiedReviewBookingId.set(booking.id);
            const msg = this.transloco.translate('reviews.admin.copied') || 'Review link copied!';
            this.successMessage.set(msg);
            this.toast.success(msg);
            setTimeout(() => {
              this.copiedReviewBookingId.set(null);
              this.successMessage.set(null);
            }, 3000);
          });
        }
      },
      error: (err: any) => {
        const msg = err?.error?.message || 'Failed to retrieve review link';
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }

  getStatusClass(status: number | string | undefined): string {
    const s = String(status || '').toLowerCase();
    if (s === '1' || s === 'pending') return 'status-pending';
    if (s === '2' || s === 'confirmed' || s === 'accepted') return 'status-confirmed';
    if (s === '3' || s === 'inprogress') return 'status-inprogress';
    if (s === '4' || s === 'completed') return 'status-completed';
    if (s === '5' || s === 'cancelled') return 'status-cancelled';
    if (s === '6' || s === 'rejected') return 'status-rejected';
    return 'status-pending';
  }
}
