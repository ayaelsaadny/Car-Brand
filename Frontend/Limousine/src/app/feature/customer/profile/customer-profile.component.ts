import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CustomerService } from '../../../core/services/customer.service';
import { AccountService } from '../../../core/services/account.service';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { ToastService } from '../../../core/services/toast.service';
import { resolveMediaUrl } from '../../../core/utils/media.utils';
import { CustomerProfile, UpdateProfileRequest } from '../../../core/interfaces/api.models';
import { northAmericanPhoneValidator, formatNorthAmericanPhone } from '../../../core/utils/phone.utils';

@Component({
  selector: 'app-customer-profile',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './customer-profile.component.html',
  styleUrls: ['./customer-profile.component.css']
})
export class CustomerProfileComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly customerService = inject(CustomerService);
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

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.customerService.getProfile().subscribe({
      next: (res) => {
        this.loading.set(false);
        if (res.data) {
          const p = res.data;
          this.profile.set(p);
          this.profileForm.patchValue({
            email: p.email,
            fullName: p.fullName || `${p.firstName || ''} ${p.lastName || ''}`.trim(),
            phoneNumber: p.phoneNumber || '',
            address: p.address || ''
          });
        }
      },
      error: (err: any) => {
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

    const val = this.profileForm.value;
    const fullName = val.fullName?.trim() || '';
    const phoneNumber = val.phoneNumber?.trim() || '';
    const address = val.address?.trim() || '';

    const formattedPhone = phoneNumber ? formatNorthAmericanPhone(phoneNumber) : '';

    const dto: UpdateProfileRequest & { email: string } = {
      email: val.email?.trim() || '',
      fullName,
      phoneNumber: formattedPhone,
      address
    };

    this.customerService.updateProfile(dto).subscribe({
      next: (res) => {
        this.saving.set(false);
        const msg = this.transloco.translate('account.profileUpdatedSuccess');
        this.successMessage.set(msg);
        this.toast.success(msg);
        if (res.data) {
          this.profile.set(res.data);
        }
        this.authService.updateCurrentUserProfile(fullName, formattedPhone, res.data?.avatarUrl);
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err: any) => {
        this.saving.set(false);
        const msg = err?.error?.message || this.transloco.translate('account.errorUpdatingProfile');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }
}
