import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AccountService } from '../../../core/services/account.service';
import { northAmericanPhoneValidator, formatNorthAmericanPhone } from '../../../core/utils/phone.utils';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { ToastService } from '../../../core/services/toast.service';
import { resolveMediaUrl } from '../../../core/utils/media.utils';
import { CustomerProfile } from '../../../core/interfaces/api.models';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.css']
})
export class ProfileComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly accountService = inject(AccountService);
  private readonly authService = inject(AuthService);
  private readonly langService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toast = inject(ToastService);

  readonly loading = signal<boolean>(true);
  readonly saving = signal<boolean>(false);
  readonly uploadingAvatar = signal<boolean>(false);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly profile = signal<CustomerProfile | null>(null);

  get avatarPreviewUrl(): string | null {
    return resolveMediaUrl(this.profile()?.avatarUrl || this.authService.currentUser()?.avatarUrl);
  }

  onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    input.value = '';
    this.uploadingAvatar.set(true);

    this.accountService.uploadAvatar(file).subscribe({
      next: (res) => {
        this.uploadingAvatar.set(false);
        const url = res.data?.avatarUrl;
        if (url) {
          this.profile.update(p => p ? { ...p, avatarUrl: url } : p);
          this.authService.updateCurrentUserAvatar(url);
        }
        this.toast.success(this.transloco.translate('account.photoUpdatedSuccess'));
      },
      error: (err: any) => {
        this.uploadingAvatar.set(false);
        this.toast.error(err?.error?.message || this.transloco.translate('account.photoUploadError'));
      }
    });
  }

  readonly profileForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    phoneNumber: ['', [northAmericanPhoneValidator()]],
    address: ['']
  });

  get currentLang(): string {
    return this.langService.currentLang();
  }

  get currentUserRole(): string {
    return this.authService.userRole();
  }

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.accountService.getProfile().subscribe({
      next: (res) => {
        this.loading.set(false);
        if (res.data) {
          this.profile.set(res.data);
          this.profileForm.patchValue({
            email: res.data.email,
            fullName: res.data.fullName,
            phoneNumber: res.data.phoneNumber || '',
            address: res.data.address || ''
          });
        }
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || this.transloco.translate('account.errorLoadingProfile');
        this.errorMessage.set(msg);
      }
    });
  }

  onSubmit(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.successMessage.set(null);
    this.errorMessage.set(null);

    const { email, fullName, phoneNumber, address } = this.profileForm.value;
    const formattedPhone = phoneNumber ? formatNorthAmericanPhone(phoneNumber) : '';

    const payload = { email, fullName, phoneNumber: formattedPhone, address };
    this.accountService.updateProfile(payload).subscribe({
      next: (res) => {
        this.saving.set(false);
        const msg = this.transloco.translate('account.profileUpdatedSuccess');
        this.successMessage.set(msg);
        this.toast.success(msg);
        if (res.data) {
          this.profile.set(res.data);
        }
        this.authService.updateCurrentUserProfile(fullName, formattedPhone, res.data?.avatarUrl);
      },
      error: (err) => {
        this.saving.set(false);
        const msg = err?.error?.message || this.transloco.translate('account.errorUpdatingProfile');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }
}
