import { Component, HostListener, OnInit, PLATFORM_ID, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LanguageService } from '../../../core/services/language.service';
import { AuthService } from '../../../core/services/auth.service';
import { AdminBadgeService } from '../../../core/services/admin-badge.service';
import { AdminChatService } from '../../../core/services/admin-chat.service';
import { PublicService } from '../../../core/services/public.service';
import { BookingRequestItem } from '../../../core/interfaces/api.models';
import { resolveMediaUrl } from '../../../core/utils/media.utils';
import { LanguageSwitcherComponent } from '../language-switcher/language-switcher.component';

export interface NavItem {
  label: string;
  link: string;
  icon?: string;
  iconClass?: string;
  iconKey?: 'globe' | 'dashboard' | 'vehicles' | 'bookings' | 'services' | 'categories' | 'users' | 'settings' | 'profile' | 'reviews' | 'chat';
  badge?: string | number;
  group?: 'main' | 'operations' | 'content' | 'management' | 'account';
}

export interface NavGroup {
  key: string;
  label: string;
  items: NavItem[];
}

export interface LayoutUser {
  name: string;
  subtitle?: string;
  avatarUrl?: string;
}

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslocoPipe,
    LanguageSwitcherComponent
  ],
  templateUrl: './main-layout.html',
  styleUrls: ['./main-layout.css'],
})
export class MainLayoutComponent implements OnInit {
  readonly languageService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  readonly authService = inject(AuthService);
  readonly adminBadgeService = inject(AdminBadgeService);
  private readonly adminChat = inject(AdminChatService);
  private readonly publicService = inject(PublicService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  readonly currentLang = this.languageService.currentLang;

  appName = input<string>('OUDY');
  logoUrl = input<string | null>(null);
  navItems = input<NavItem[] | null>(null);
  user = input<LayoutUser | null>(null);
  dir = input<'rtl' | 'ltr' | null>(null);
  logoutLabel = input<string | null>(null);

  logout = output<void>();

  readonly siteName = signal<string>('OUDY');
  readonly dynamicLogoUrl = signal<string>('assets/logo/logo-white.png');

  // Admin Sidebar & Header Interactive States
  readonly sidebarOpen = signal(false);
  readonly sidebarCollapsed = signal(false);
  readonly globalSearchQuery = signal<string>('');
  readonly searchFocused = signal<boolean>(false);
  readonly notificationsOpen = signal<boolean>(false);
  readonly profileMenuOpen = signal<boolean>(false);

  ngOnInit(): void {
    // Live chat: connect once for staff so the "needs a person" sound works on every admin page.
    if (this.authService.isStaff()) this.adminChat.connect();
    if (isPlatformBrowser(this.platformId)) {
      try {
        this.sidebarCollapsed.set(localStorage.getItem('admin_sidebar_collapsed') === 'true');
      } catch {
        // ignore storage errors
      }
    }

    this.publicService.getSettings().subscribe({
      next: (data) => {
        const comp = data.find(s => s.key === 'CompanyName')?.value;
        if (comp) this.siteName.set(comp);
        const logo = data.find(s => s.key === 'LogoUrl')?.value;
        if (logo) this.dynamicLogoUrl.set(logo);
      }
    });
  }

  toggleCollapse(): void {
    const next = !this.sidebarCollapsed();
    this.sidebarCollapsed.set(next);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem('admin_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
    }
  }

  readonly computedAppName = computed<string>(() => {
    const custom = this.appName();
    if (custom && custom !== 'Limousine' && custom !== 'OUDY') return custom;
    return this.siteName();
  });

  readonly computedLogoUrl = computed<string>(() => {
    return this.logoUrl() || this.dynamicLogoUrl();
  });

  readonly currentUserDisplay = computed<LayoutUser>(() => {
    const custom = this.user();
    if (custom) return custom;

    const u = this.authService.currentUser();
    if (u) {
      return {
        name: u.fullName,
        subtitle: u.role,
        avatarUrl: resolveMediaUrl(u.avatarUrl) || undefined
      };
    }
    return {
      name: 'Guest User',
      subtitle: 'Executive Admin'
    };
  });

  readonly isStaffOrAdmin = computed(() => this.authService.isAdmin() || this.authService.isEmployee());

  readonly groupedNav = computed<NavGroup[]>(() => {
    const custom = this.navItems();
    const lang = this.languageService.currentLang();

    if (custom && custom.length > 0) {
      return [{ key: 'custom', label: '', items: custom }];
    }

    const isAdmin = this.authService.isAdmin();
    const isEmployee = this.authService.isEmployee();
    const isCustomer = this.authService.isCustomer();

    const bookingsBadge = this.adminBadgeService.bookingsBadge();
    const reviewsBadge = this.adminBadgeService.reviewsBadge();
    const usersBadge = this.adminBadgeService.usersBadge();
    const chatWaiting = this.adminChat.attentionCount();

    if (isAdmin) {
      return [
        {
          key: 'main',
          label: '',
          items: [
            { label: this.transloco.translate('nav.dashboard'), link: `/${lang}/dashboard`, iconKey: 'dashboard' }
          ]
        },
        {
          key: 'operations',
          label: this.transloco.translate('nav.groupOperations'),
          items: [
            {
              label: this.transloco.translate('nav.bookings'),
              link: `/${lang}/bookings`,
              iconKey: 'bookings',
              badge: bookingsBadge > 0 ? bookingsBadge : undefined
            },
            { label: this.transloco.translate('nav.vehicles'), link: `/${lang}/vehicles`, iconKey: 'vehicles' }
          ]
        },
        {
          key: 'content',
          label: this.transloco.translate('nav.groupContent'),
          items: [
            { label: this.transloco.translate('nav.services'), link: `/${lang}/services`, iconKey: 'services' },
            { label: this.transloco.translate('nav.categories'), link: `/${lang}/categories`, iconKey: 'categories' },
            {
              label: this.transloco.translate('nav.reviews'),
              link: `/${lang}/reviews`,
              iconKey: 'reviews',
              badge: reviewsBadge > 0 ? reviewsBadge : undefined
            }
          ]
        },
        {
          key: 'ai',
          label: 'AI Assistant',
          items: [
            { label: 'Live Chat', link: `/${lang}/chat`, iconKey: 'chat', badge: chatWaiting > 0 ? chatWaiting : undefined },
            { label: 'Chat FAQ', link: `/${lang}/chat-faq`, iconKey: 'categories' }
          ]
        },
        {
          key: 'management',
          label: this.transloco.translate('nav.groupManagement'),
          items: [
            {
              label: this.transloco.translate('nav.users'),
              link: `/${lang}/users`,
              iconKey: 'users',
              badge: usersBadge > 0 ? usersBadge : undefined
            },
            { label: this.transloco.translate('nav.settings'), link: `/${lang}/settings`, iconKey: 'settings' }
          ]
        }
      ];
    }

    if (isEmployee) {
      return [
        {
          key: 'main',
          label: '',
          items: [
            { label: this.transloco.translate('nav.dashboard'), link: `/${lang}/dashboard`, iconKey: 'dashboard' }
          ]
        },
        {
          key: 'operations',
          label: this.transloco.translate('nav.groupOperations'),
          items: [
            {
              label: this.transloco.translate('nav.bookings'),
              link: `/${lang}/bookings`,
              iconKey: 'bookings',
              badge: bookingsBadge > 0 ? bookingsBadge : undefined
            },
            { label: this.transloco.translate('nav.vehicles'), link: `/${lang}/vehicles`, iconKey: 'vehicles' }
          ]
        },
        {
          key: 'content',
          label: this.transloco.translate('nav.groupContent'),
          items: [
            { label: this.transloco.translate('nav.services'), link: `/${lang}/services`, iconKey: 'services' },
            { label: this.transloco.translate('nav.categories'), link: `/${lang}/categories`, iconKey: 'categories' }
          ]
        }
      ];
    }

    if (isCustomer) {
      return [
        {
          key: 'account',
          label: '',
          items: [
            { label: this.transloco.translate('nav.myBookings'), link: `/${lang}/customer/bookings`, iconKey: 'bookings' },
            { label: this.transloco.translate('nav.profile'), link: `/${lang}/customer/profile`, iconKey: 'profile' }
          ]
        }
      ];
    }

    return [
      {
        key: 'auth',
        label: '',
        items: [
          { label: this.transloco.translate('nav.login'), link: `/${lang}/auth/login`, iconKey: 'profile' }
        ]
      }
    ];
  });

  readonly globalSearchResults = computed(() => {
    const q = this.globalSearchQuery().trim().toLowerCase();
    if (!q || q.length < 2) return { bookings: [], users: [] };

    const matchedBookings = this.adminBadgeService.recentBookings()
      .filter(b =>
        b.bookingReference?.toLowerCase().includes(q) ||
        b.customerName?.toLowerCase().includes(q) ||
        b.customerPhone?.toLowerCase().includes(q) ||
        b.serviceName?.toLowerCase().includes(q)
      )
      .slice(0, 4);

    const matchedUsers = this.authService.isAdmin()
      ? this.adminBadgeService.recentUsers()
          .filter(u =>
            u.fullName?.toLowerCase().includes(q) ||
            u.email?.toLowerCase().includes(q) ||
            u.phoneNumber?.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];

    return { bookings: matchedBookings, users: matchedUsers };
  });

  readonly pendingNotifications = computed(() => {
    const pending = this.adminBadgeService.pendingBookings();
    const unread = pending.filter(b => this.adminBadgeService.isBookingUnread(b));
    const read = pending.filter(b => !this.adminBadgeService.isBookingUnread(b));
    return [...unread, ...read].slice(0, 6);
  });

  readonly notificationCount = computed(() => this.adminBadgeService.bookingsBadge());

  readonly computedLogoutLabel = computed<string>(() => {
    const custom = this.logoutLabel();
    if (custom) return custom;
    const _ = this.languageService.currentLang();
    return this.transloco.translate('nav.logout') || 'Logout';
  });

  navigateToSearchBooking(term: string): void {
    this.searchFocused.set(false);
    this.globalSearchQuery.set('');
    this.router.navigate([`/${this.currentLang()}/bookings`], { queryParams: { search: term } });
  }

  navigateToSearchUser(term: string): void {
    this.searchFocused.set(false);
    this.globalSearchQuery.set('');
    this.router.navigate([`/${this.currentLang()}/users`], { queryParams: { search: term } });
  }

  onSearchEnter(): void {
    const q = this.globalSearchQuery().trim();
    if (!q) return;
    this.navigateToSearchBooking(q);
  }

  toggleNotifications(event: Event): void {
    event.stopPropagation();
    this.profileMenuOpen.set(false);
    this.notificationsOpen.update(v => !v);
  }

  toggleProfileMenu(event: Event): void {
    event.stopPropagation();
    this.notificationsOpen.set(false);
    this.profileMenuOpen.update(v => !v);
  }

  isUnreadNotification(booking: BookingRequestItem): boolean {
    return this.adminBadgeService.isBookingUnread(booking);
  }

  markAllNotificationsAsRead(event: Event): void {
    event.stopPropagation();
    this.adminBadgeService.markBookingsAsSeen();
  }

  openBookingNotification(booking: BookingRequestItem): void {
    this.notificationsOpen.set(false);
    this.adminBadgeService.markBookingNotificationAsSeen(booking.id);
    this.router.navigate([`/${this.currentLang()}/bookings`], {
      queryParams: booking.bookingReference ? { search: booking.bookingReference } : undefined
    });
  }

  goToBookingsFromNotifications(): void {
    this.notificationsOpen.set(false);
    this.router.navigate([`/${this.currentLang()}/bookings`]);
  }

  goToProfile(): void {
    this.profileMenuOpen.set(false);
    const target = this.authService.isCustomer()
      ? `/${this.currentLang()}/customer/profile`
      : `/${this.currentLang()}/account/profile`;
    this.router.navigate([target]);
  }

  goToSettings(): void {
    this.profileMenuOpen.set(false);
    this.router.navigate([`/${this.currentLang()}/settings`]);
  }

  toggle() { this.sidebarOpen.update(v => !v); }
  close()  { this.sidebarOpen.set(false); }

  onLogout(): void {
    this.profileMenuOpen.set(false);
    this.logout.emit();
    this.authService.logout();
    const lang = this.languageService.currentLang();
    this.router.navigateByUrl(`/${lang}`);
  }

  @HostListener('document:click')
  onDocClick(): void {
    this.searchFocused.set(false);
    this.notificationsOpen.set(false);
    this.profileMenuOpen.set(false);
  }

  @HostListener('window:resize')
  onResize() { if (window.innerWidth > 992) this.close(); }

  @HostListener('document:keydown.escape')
  onEsc() {
    this.close();
    this.searchFocused.set(false);
    this.notificationsOpen.set(false);
    this.profileMenuOpen.set(false);
  }
}
