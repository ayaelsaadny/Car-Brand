import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { PublicService } from '../../../core/services/public.service';
import { northAmericanPhoneValidator, formatNorthAmericanPhone } from '../../../core/utils/phone.utils';
import { SocialLinksComponent } from '../../../shared/components/social-links/social-links.component';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [SocialLinksComponent, 
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css']
})
export class RegisterComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly langService = inject(LanguageService);
  private readonly publicService = inject(PublicService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);

  readonly siteName = signal<string>('LIMOUSINE');
  readonly logoUrl = signal<string>('assets/logo/logo-white.png');
  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly showPassword = signal<boolean>(false);
  readonly showConfirmPassword = signal<boolean>(false);

  togglePassword(): void {
    this.showPassword.update(v => !v);
  }

  toggleConfirmPassword(): void {
    this.showConfirmPassword.update(v => !v);
  }

  readonly registerForm: FormGroup = this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    phoneNumber: ['', [Validators.required, northAmericanPhoneValidator()]],
    password: ['', [Validators.required, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/)]],
    confirmPassword: ['', [Validators.required]]
  }, {
    validators: (group) => {
      const pass = group.get('password')?.value;
      const conf = group.get('confirmPassword')?.value;
      return pass === conf ? null : { passwordMismatch: true };
    }
  });

  get currentLang(): string {
    return this.langService.currentLang();
  }

  ngOnInit(): void {
    this.publicService.getSettings().subscribe({
      next: (settings) => {
        const company = settings?.find(s => s.key === 'CompanyName')?.value;
        if (company) {
          this.siteName.set(company);
        }
      },
      error: () => {}
    });
  }

  onSubmit(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    const formValue = this.registerForm.value;
    const phone = formValue.phoneNumber ? formatNorthAmericanPhone(formValue.phoneNumber) : undefined;

    this.authService.register({
      fullName: formValue.fullName,
      email: formValue.email,
      phoneNumber: phone,
      password: formValue.password,
      confirmPassword: formValue.confirmPassword
    }).subscribe({
      next: () => {
        this.loading.set(false);
        const lang = this.currentLang;
        this.router.navigateByUrl(`/${lang}/auth/login`);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || this.transloco.translate('auth.registerError');
        this.errorMessage.set(msg);
      }
    });
  }
}
