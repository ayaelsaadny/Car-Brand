import { Component, ChangeDetectionStrategy, PLATFORM_ID, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SettingsService } from '../../../core/services/settings.service';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { ToastService } from '../../../core/services/toast.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { WebsiteSetting } from '../../../core/interfaces/api.models';
import { SettingFormComponent } from '../setting-form/setting-form.component';
import { SocialSettingsComponent } from '../social-settings/social-settings.component';
import { SOCIAL_SETTING_KEY } from '../../../core/services/social-links.service';
import { AdminLoadingStateComponent } from '../../../shared/components/admin-state/admin-loading-state.component';
import { AdminErrorStateComponent } from '../../../shared/components/admin-state/admin-error-state.component';
import { AdminEmptyStateComponent } from '../../../shared/components/admin-state/admin-empty-state.component';

@Component({
  selector: 'app-settings-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoPipe,
    SettingFormComponent,
    SocialSettingsComponent,
    AdminLoadingStateComponent,
    AdminErrorStateComponent,
    AdminEmptyStateComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings-list.component.html',
  styleUrls: ['./settings-list.component.css']
})
export class SettingsListComponent implements OnInit {
  private readonly settingsService = inject(SettingsService);
  readonly authService = inject(AuthService);
  private readonly langService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toast = inject(ToastService);
  private readonly currencyService = inject(CurrencyService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly settings = signal<WebsiteSetting[]>([]);
  readonly loading = signal<boolean>(true);
  readonly saving = signal<boolean>(false);
  readonly testingEmail = signal<boolean>(false);
  readonly loadError = signal<boolean>(false);
  readonly errorKey = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Search & Filter
  readonly searchQuery = signal<string>('');
  readonly selectedGroup = signal<string>('all');

  // Edit Modal State
  readonly isFormOpen = signal<boolean>(false);
  readonly selectedSetting = signal<WebsiteSetting | null>(null);

  // Role permissions
  readonly isAdmin = computed(() => this.authService.isAdmin());

  get currentLang(): string {
    return this.langService.currentLang();
  }

  readonly availableGroups = computed<string[]>(() => {
    const list = this.settings();
    const groups = new Set<string>();
    list.forEach(s => {
      if (s.group) groups.add(s.group);
    });
    return Array.from(groups);
  });

  readonly filteredSettings = computed<WebsiteSetting[]>(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const grp = this.selectedGroup();

    return this.settings().filter(s => {
      const matchesQuery = !query ||
        s.key.toLowerCase().includes(query) ||
        s.value.toLowerCase().includes(query) ||
        (s.description && s.description.toLowerCase().includes(query)) ||
        (s.group && s.group.toLowerCase().includes(query));

      const matchesGroup = grp === 'all' || (s.group && s.group.toLowerCase() === grp.toLowerCase());

      return matchesQuery && matchesGroup;
    });
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadSettings();
    }
  }

  loadSettings(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.errorKey.set(null);
    this.errorMessage.set(null);

    this.settingsService.getAllSettings().subscribe({
      next: (res) => {
        this.loading.set(false);
        this.loadError.set(false);
        // Social links have their own card above the list
        this.settings.set((res.data || []).filter(s => s.key !== SOCIAL_SETTING_KEY));
      },
      error: (err: any) => {
        this.loading.set(false);
        this.loadError.set(true);
        const serverMsg = err?.error?.message;
        if (serverMsg) {
          this.errorMessage.set(serverMsg);
        } else {
          this.errorKey.set('settingsPage.errorLoading');
        }
      }
    });
  }

  openEditModal(setting: WebsiteSetting): void {
    if (!this.isAdmin()) return;
    this.selectedSetting.set(setting);
    this.isFormOpen.set(true);
  }

  closeFormModal(): void {
    this.isFormOpen.set(false);
    this.selectedSetting.set(null);
  }

  onSettingSaved(saved: WebsiteSetting): void {
    this.closeFormModal();
    const msg = this.transloco.translate('settingsPage.savedSuccess');
    this.successMessage.set(msg);
    this.toast.success(msg);
    setTimeout(() => this.successMessage.set(null), 4000);
    this.settings.update(list => list.map(s => s.key === saved.key ? saved : s));
    if (saved.key === 'Currency') {
      this.currencyService.setCurrency(saved.value);
    }
  }

  sendTestEmail(): void {
    if (!this.isAdmin() || this.testingEmail()) return;
    this.testingEmail.set(true);
    const notifEmail = this.settings().find(s => s.key === 'BookingNotificationEmail')?.value;

    this.settingsService.testBookingEmail(notifEmail).subscribe({
      next: (res) => {
        this.testingEmail.set(false);
        const msg = res?.message || this.transloco.translate('settingsPage.testEmailSent');
        this.toast.success(msg);
      },
      error: (err: any) => {
        this.testingEmail.set(false);
        const status = err?.status;
        const msg =
          err?.error?.message ||
          (status === 401
            ? 'Session expired or not signed in (401). Please log out and sign in again as Admin.'
            : status === 403
              ? 'Admin role is required to send a test email (403).'
              : status === 0
                ? 'Cannot reach the backend API. Please check that the server is running.'
                : `${this.transloco.translate('settingsPage.testEmailFailed')} (HTTP ${status ?? 'unknown'})`);
        this.toast.error(msg);
      }
    });
  }
}
