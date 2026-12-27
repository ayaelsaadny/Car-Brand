import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { PublicService } from '../../../core/services/public.service';
import { SocialLinksComponent } from '../../../shared/components/social-links/social-links.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [SocialLinksComponent, 
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly langService = inject(LanguageService);
  private readonly publicService = inject(PublicService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);

  readonly siteName = signal<string>('LIMOUSINE');
  readonly logoUrl = signal<string>('assets/logo/logo-white.png');
  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly showPassword = signal<boolean>(false);

  togglePassword(): void {
    this.showPassword.update(v => !v);
  }

  readonly loginForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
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
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    const { email, password } = this.loginForm.value;

    this.authService.login({ email, password }).subscribe({
      next: (res) => {
        this.loading.set(false);
        const returnUrl = this.route.snapshot.queryParams['returnUrl'];
        const lang = this.currentLang;

        if (returnUrl) {
          this.router.navigateByUrl(returnUrl);
          return;
        }

        if (this.authService.isAdmin() || this.authService.isEmployee()) {
          this.router.navigateByUrl(`/${lang}/dashboard`);
        } else {
          this.router.navigateByUrl(`/${lang}/account/profile`);
        }
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || this.transloco.translate('auth.invalidCredentials');
        this.errorMessage.set(msg);
      }
    });
  }
}
