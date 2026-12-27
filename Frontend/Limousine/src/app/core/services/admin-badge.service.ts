import { Injectable, inject, signal, computed, PLATFORM_ID, effect } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminReviewsService } from './admin-reviews.service';
import { UsersService } from './users.service';
import { AuthService } from './auth.service';
import { BookingRequestItem, Review, UserItem } from '../interfaces/api.models';

@Injectable({
  providedIn: 'root'
})
export class AdminBadgeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly adminBookingsService = inject(AdminBookingsService);
  private readonly adminReviewsService = inject(AdminReviewsService);
  private readonly usersService = inject(UsersService);

  readonly bookingsBadge = signal<number>(0);
  readonly reviewsBadge = signal<number>(0);
  readonly usersBadge = signal<number>(0);

  readonly recentBookings = signal<BookingRequestItem[]>([]);
  readonly pendingBookings = signal<BookingRequestItem[]>([]);
  readonly recentUsers = signal<UserItem[]>([]);
  private readonly seenBookingIds = signal<Set<number>>(this.loadSeenBookingIds());
  private readonly seenBookingsMaxId = signal<number>(this.loadSeenBookingsMaxId());
  private readonly seenBookingsTime = signal<string | null>(this.loadSeenBookingsTime());

  readonly totalBadge = computed(() => this.bookingsBadge() + this.reviewsBadge() + this.usersBadge());

  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private latestBookings: BookingRequestItem[] = [];
  private latestReviews: Review[] = [];
  private latestUsers: UserItem[] = [];

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      // Listen to navigation events to immediately clear badge when entering a section
      this.router.events.pipe(
        filter(event => event instanceof NavigationEnd)
      ).subscribe((event: any) => {
        const url = (event as NavigationEnd).urlAfterRedirects || (event as NavigationEnd).url || '';
        this.handleRouteSeen(url);
      });

      // Initial route check on page boot
      setTimeout(() => {
        this.handleRouteSeen(this.router.url);
      }, 100);

      // Reactively start polling when staff or admin is logged in
      effect(() => {
        const isStaff = this.authService.isStaff();
        if (isStaff) {
          this.refresh();
          if (!this.pollInterval) {
            this.pollInterval = setInterval(() => this.refresh(), 20000);
          }
        } else {
          if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
          }
          this.bookingsBadge.set(0);
          this.reviewsBadge.set(0);
          this.usersBadge.set(0);
        }
      });
    }
  }

  private handleRouteSeen(url: string): void {
    if (!url) return;
    if (url.includes('/bookings')) { this.markBookingsAsSeen(); }
    if (url.includes('/reviews')) {
      this.markReviewsAsSeen();
    }
    if (url.includes('/users')) {
      this.markUsersAsSeen();
    }
  }

  refresh(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!this.authService.isStaff()) return;

    const currentUrl = this.router.url;

    // 1. Check Bookings
    this.adminBookingsService.getAllBookings().subscribe({
      next: (res) => {
        this.latestBookings = res.data || [];
        this.recentBookings.set(this.latestBookings);
        this.pendingBookings.set(
          this.latestBookings.filter(b => {
            const st = String(b.statusName || b.status || '').toLowerCase();
            return st === 'pending' || st === '1';
          })
        );
        this.updateBookingsBadge(currentUrl);
      },
      error: () => {}
    });

    // 2. Check Reviews (Admin only)
    if (this.authService.isAdmin()) {
      this.adminReviewsService.getAllReviews().subscribe({
        next: (res) => {
          this.latestReviews = res.data || [];
          this.updateReviewsBadge(currentUrl);
        },
        error: () => {}
      });

      // 3. Check Users (Admin only)
      this.usersService.getUsers().subscribe({
        next: (res) => {
          this.latestUsers = res.data || [];
          this.recentUsers.set(this.latestUsers);
          this.updateUsersBadge(currentUrl);
        },
        error: () => {}
      });
    }
  }

  private loadSeenBookingIds(): Set<number> {
    if (!isPlatformBrowser(this.platformId)) return new Set();
    try {
      const raw = localStorage.getItem('limousine_admin_seen_booking_ids');
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set(parsed.map(Number).filter(id => Number.isFinite(id) && id > 0))
        : new Set();
    } catch {
      return new Set();
    }
  }

  private saveSeenBookingIds(ids: Set<number>): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (ids.size === 0) {
      localStorage.removeItem('limousine_admin_seen_booking_ids');
    } else {
      localStorage.setItem('limousine_admin_seen_booking_ids', JSON.stringify(Array.from(ids)));
    }
  }

  private loadSeenBookingsMaxId(): number {
    if (!isPlatformBrowser(this.platformId)) return 0;
    return Number(localStorage.getItem('limousine_admin_seen_bookings_max_id') || 0);
  }

  private loadSeenBookingsTime(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    return localStorage.getItem('limousine_admin_seen_bookings_time');
  }

  isBookingUnread(booking: BookingRequestItem): boolean {
    if (!booking) return false;
    if (booking.id && this.seenBookingIds().has(booking.id)) {
      return false;
    }

    if (!isPlatformBrowser(this.platformId)) return true;

    const seenMaxId = this.seenBookingsMaxId();
    if (seenMaxId > 0) {
      return Boolean(booking.id && booking.id > seenMaxId);
    }

    const seenTimeStr = this.seenBookingsTime();
    if (seenTimeStr) {
      const seenTime = new Date(seenTimeStr).getTime();
      const itemTime = booking.createdAt ? new Date(booking.createdAt).getTime() : 0;
      return itemTime > seenTime;
    }

    return true;
  }

  private updateBookingsBadge(_url?: string): void {
    if (!isPlatformBrowser(this.platformId)) return;

    if ((_url || this.router.url).includes('/bookings')) { this.markBookingsAsSeen(); return; }
    const pending = this.latestBookings.filter(b => {
      const st = String(b.statusName || b.status || '').toLowerCase();
      return st === 'pending' || st === '1';
    });

    const unseen = pending.filter(b => this.isBookingUnread(b));
    this.bookingsBadge.set(unseen.length);
  }

  markBookingNotificationAsSeen(bookingId?: number): void {
    if (!isPlatformBrowser(this.platformId) || !bookingId) return;
    const current = this.seenBookingIds();
    if (current.has(bookingId)) return;

    const next = new Set(current);
    next.add(bookingId);
    this.seenBookingIds.set(next);
    this.saveSeenBookingIds(next);
    this.updateBookingsBadge();
  }

  markBookingsAsSeen(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const maxId = Math.max(
      0,
      ...this.latestBookings.map(b => b.id || 0),
      ...this.pendingBookings().map(b => b.id || 0)
    );
    const nowIso = new Date().toISOString();
    localStorage.setItem('limousine_admin_seen_bookings_time', nowIso);
    this.seenBookingsTime.set(nowIso);
    if (maxId > 0) {
      localStorage.setItem('limousine_admin_seen_bookings_max_id', maxId.toString());
      this.seenBookingsMaxId.set(maxId);
    }
    const empty = new Set<number>();
    this.seenBookingIds.set(empty);
    this.saveSeenBookingIds(empty);
    this.bookingsBadge.set(0);
  }

  private updateReviewsBadge(url?: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const currentUrl = url || this.router.url;

    if (currentUrl.includes('/reviews')) {
      this.markReviewsAsSeen();
      return;
    }

    const seenTimeStr = localStorage.getItem('limousine_admin_seen_reviews_time');
    const seenMaxId = Number(localStorage.getItem('limousine_admin_seen_reviews_max_id') || 0);

    const pending = this.latestReviews.filter(r => !r.isApproved && !r.reviewedAt);

    if (!seenTimeStr) {
      this.reviewsBadge.set(pending.length);
    } else {
      const seenTime = new Date(seenTimeStr).getTime();
      const unseen = pending.filter(r => {
        const itemTime = r.createdAt ? new Date(r.createdAt).getTime() : 0;
        return (r.id && r.id > seenMaxId) || itemTime > seenTime;
      });
      this.reviewsBadge.set(unseen.length);
    }
  }

  markReviewsAsSeen(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const maxId = this.latestReviews.reduce((max, r) => Math.max(max, r.id || 0), 0);
    localStorage.setItem('limousine_admin_seen_reviews_time', new Date().toISOString());
    if (maxId > 0) {
      localStorage.setItem('limousine_admin_seen_reviews_max_id', maxId.toString());
    }
    this.reviewsBadge.set(0);
  }

  private updateUsersBadge(url?: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const currentUrl = url || this.router.url;

    if (currentUrl.includes('/users')) {
      this.markUsersAsSeen();
      return;
    }

    const seenTimeStr = localStorage.getItem('limousine_admin_seen_users_time');
    const seenMaxId = Number(localStorage.getItem('limousine_admin_seen_users_max_id') || 0);

    if (seenTimeStr) {
      const seenTime = new Date(seenTimeStr).getTime();
      const unseen = this.latestUsers.filter(u => {
        const itemTime = u.createdAt ? new Date(u.createdAt).getTime() : 0;
        return (u.id && u.id > seenMaxId) || itemTime > seenTime;
      });
      this.usersBadge.set(unseen.length);
    } else {
      this.usersBadge.set(0);
    }
  }

  markUsersAsSeen(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const maxId = this.latestUsers.reduce((max, u) => Math.max(max, u.id || 0), 0);
    localStorage.setItem('limousine_admin_seen_users_time', new Date().toISOString());
    if (maxId > 0) {
      localStorage.setItem('limousine_admin_seen_users_max_id', maxId.toString());
    }
    this.usersBadge.set(0);
  }
}
