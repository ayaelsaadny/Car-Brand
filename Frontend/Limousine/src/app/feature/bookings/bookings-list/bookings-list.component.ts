import { Component, ChangeDetectionStrategy, PLATFORM_ID, inject, signal, computed, OnInit, effect, untracked } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BookingsService } from '../../../core/services/bookings.service';
import { PublicService } from '../../../core/services/public.service';
import { AdminReviewsService } from '../../../core/services/admin-reviews.service';
import { AdminBadgeService } from '../../../core/services/admin-badge.service';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { ToastService } from '../../../core/services/toast.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { BookingRequestItem, SendQuoteResult } from '../../../core/interfaces/api.models';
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
  private readonly adminReviewsService = inject(AdminReviewsService);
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

  // ===== Review links (admin only, completed bookings) =====
  readonly reviewStates = signal<Record<number, string>>({});
  readonly reviewBusyId = signal<number | null>(null);

  private readonly reviewTexts: Record<'en' | 'fr', Record<string, string>> = {
    en: {
      None: 'Not sent',
      Sent: 'Sent',
      Reviewed: 'Reviewed',
      Expired: 'Expired',
      whatsapp: 'Send review link on WhatsApp',
      whatsappShort: 'WhatsApp',
      copy: 'Copy review link',
      copyShort: 'Copy link',
      copied: 'Review link copied!',
      noPhone: 'This booking has no phone number.',
      failed: 'Failed to get the review link.',
      message: 'Hello {name}, thank you for riding with OUDY. We would love to hear how your trip went. It takes less than a minute: {url}'
    },
    fr: {
      None: 'Non envoy\u00e9',
      Sent: 'Envoy\u00e9',
      Reviewed: '\u00c9valu\u00e9',
      Expired: 'Expir\u00e9',
      whatsapp: 'Envoyer le lien d\u2019avis sur WhatsApp',
      whatsappShort: 'WhatsApp',
      copy: 'Copier le lien d\u2019avis',
      copyShort: 'Copier le lien',
      copied: 'Lien d\u2019avis copi\u00e9 !',
      noPhone: 'Cette r\u00e9servation n\u2019a pas de num\u00e9ro de t\u00e9l\u00e9phone.',
      failed: 'Impossible d\u2019obtenir le lien d\u2019avis.',
      message: 'Bonjour {name}, merci d\u2019avoir voyag\u00e9 avec OUDY. Nous aimerions savoir comment s\u2019est pass\u00e9 votre trajet. Cela prend moins d\u2019une minute : {url}'
    }
  };

  // Loads the review-link state of the completed bookings that are on screen.
  private readonly loadReviewStatesEffect = effect(() => {
    if (!this.isAdmin()) return;
    const ids = this.paginatedBookings().filter(b => this.isCompleted(b)).map(b => b.id);
    untracked(() => this.fetchReviewStates(ids));
  });

  // Selected Booking & Action Modal State
  readonly isDetailsModalOpen = signal<boolean>(false);
  readonly isActionModalOpen = signal<boolean>(false);
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly actionModalType = signal<BookingActionType | null>(null);
  readonly quoteResult = signal<SendQuoteResult | null>(null);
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

      const statusStr = String(b.statusName || b.status || '').toLowerCase().replace('accepted', 'confirmed');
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
    this.quoteResult.set(null);
    this.isActionModalOpen.set(false);
    this.actionModalType.set(null);
    this.selectedBooking.set(null);
  }

  onActionConfirmed(event: { type: BookingActionType; reason?: string; notes?: string; price?: number; language?: 'en' | 'fr'; sendEmail?: boolean }): void {
    const booking = this.selectedBooking();
    if (!booking) return;

    this.actionLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    if (event.type === 'quote') {
      this.bookingsService.sendQuote(booking.id, {
        price: event.price!,
        notes: event.notes,
        language: event.language ?? 'en',
        sendEmail: event.sendEmail ?? true
      }).subscribe({
        next: (res) => this.handleQuoteSent(res.data),
        error: (err) => this.handleActionError(err)
      });
      return;
    }

    if (event.type === 'accept') {
      this.bookingsService.acceptBooking(booking.id, { notes: event.notes, price: event.price }).subscribe({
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

  private handleQuoteSent(result: SendQuoteResult | undefined): void {
    this.actionLoading.set(false);
    if (!result) return;
    // keep the modal open: it now shows the link + WhatsApp button
    this.quoteResult.set(result);
    this.bookings.update(list => list.map(b => b.id === result.booking.id ? result.booking : b));
    this.toast.success(result.emailSent ? 'Quote saved and emailed.' : 'Quote saved.');
  }

  quoteChip(b: BookingRequestItem): string {
    const fr = this.currentLang === 'fr';
    switch (b.quoteStatus) {
      case 'Sent': return fr ? 'Prix envoy\u00e9' : 'Quote sent';
      case 'Expired': return fr ? 'Prix expir\u00e9' : 'Quote expired';
      case 'Confirmed': return fr ? 'Confirm\u00e9 par le client' : 'Customer confirmed';
      default: return '';
    }
  }
  private handleActionError(err: any): void {
    this.actionLoading.set(false);
    const msg = err?.error?.message || this.transloco.translate('bookingsPage.errorAction');
    this.errorMessage.set(msg);
    this.toast.error(msg);
  }

  isCompleted(b: BookingRequestItem): boolean {
    const s = String(b.statusName || b.status || '').toLowerCase().replace('accepted', 'confirmed');
    return s === 'completed' || s === '4';
  }

  rt(key: string): string {
    const lang: 'en' | 'fr' = this.currentLang === 'fr' ? 'fr' : 'en';
    return this.reviewTexts[lang][key] ?? key;
  }

  private fetchReviewStates(ids: number[]): void {
    if (!ids.length) return;
    this.adminReviewsService.getBookingStates(ids).subscribe({
      next: (res) => this.reviewStates.update(map => {
        const copy = { ...map };
        for (const s of res.data || []) {
          copy[s.bookingRequestId] = s.state;
        }
        return copy;
      }),
      error: () => { /* the buttons still work, only the status chip is missing */ }
    });
  }

  // An expired link gets a brand new one; otherwise the active link is reused (or created).
  private requestReviewLink(booking: BookingRequestItem, onReady: (url: string) => void, onFail?: () => void): void {
    this.reviewBusyId.set(booking.id);
    const expired = this.reviewStates()[booking.id] === 'Expired';
    const call = expired
      ? this.adminReviewsService.resendBookingInvitation(booking.id)
      : this.adminReviewsService.getBookingInvitation(booking.id);

    call.subscribe({
      next: (res) => {
        this.reviewBusyId.set(null);
        const token = res.data?.token;
        if (!token) {
          this.toast.error(this.rt('failed'));
          onFail?.();
          return;
        }
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        onReady(`${origin}/${this.currentLang}/review?token=${token}`);
        this.reviewStates.update(map => ({ ...map, [booking.id]: 'Sent' }));
      },
      error: (err: any) => {
        this.reviewBusyId.set(null);
        this.toast.error(err?.error?.message || this.rt('failed'));
        onFail?.();
      }
    });
  }

  copyReviewLink(booking: BookingRequestItem): void {
    this.requestReviewLink(booking, (url) => {
      navigator.clipboard.writeText(url).then(() => {
        this.copiedReviewBookingId.set(booking.id);
        this.toast.success(this.rt('copied'));
        setTimeout(() => this.copiedReviewBookingId.set(null), 3000);
      });
    });
  }

  sendReviewOnWhatsApp(booking: BookingRequestItem): void {
    const phone = (booking.customerPhone || '').replace(/\D/g, '');
    if (!phone) {
      this.toast.error(this.rt('noPhone'));
      return;
    }

    // Open the tab inside the click so the browser does not block it as a popup.
    const win = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    if (win) win.opener = null;

    this.requestReviewLink(booking, (url) => {
      const name = (booking.customerName || '').trim().split(' ')[0];
      const text = this.rt('message').replace('{name}', name).replace('{url}', url);
      const wa = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
      if (win) {
        win.location.href = wa;
      } else {
        window.open(wa, '_blank');
      }
    }, () => win?.close());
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
