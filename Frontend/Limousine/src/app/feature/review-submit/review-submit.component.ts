import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PublicService } from '../../core/services/public.service';
import { AuthService } from '../../core/services/auth.service';
import { LanguageService } from '../../core/services/language.service';
import { ValidateReviewTokenResult } from '../../core/interfaces/api.models';

@Component({
  selector: 'app-review-submit',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, TranslocoPipe],
  templateUrl: './review-submit.component.html',
  styleUrls: ['./review-submit.component.css']
})
export class ReviewSubmitComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly publicService = inject(PublicService);
  private readonly authService = inject(AuthService);
  readonly langService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  readonly currentLang = computed(() => this.langService.currentLang());

  token = signal<string>('');
  validating = signal<boolean>(true);
  tokenValidation = signal<ValidateReviewTokenResult | null>(null);

  submitting = signal<boolean>(false);
  submitted = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  siteName = signal<string>('OUDY');
  logoUrl = signal<string>('assets/logo/logo-white.png');

  // 5 Specific Rating Criteria (1 to 5 stars)
  punctualityRating = signal<number>(5);
  professionalismRating = signal<number>(5);
  comfortRating = signal<number>(5);
  safetyRating = signal<number>(5);
  personalizedRating = signal<number>(5);

  hoverPunctuality = signal<number>(0);
  hoverProfessionalism = signal<number>(0);
  hoverComfort = signal<number>(0);
  hoverSafety = signal<number>(0);
  hoverPersonalized = signal<number>(0);

  // Overall calculated rating
  readonly overallRating = computed(() => {
    const sum = this.punctualityRating() +
                this.professionalismRating() +
                this.comfortRating() +
                this.safetyRating() +
                this.personalizedRating();
    return Number((sum / 5).toFixed(1));
  });

  readonly starsCount = [1, 2, 3, 4, 5];

  reviewForm = this.fb.group({
    authorName: ['', [Validators.required, Validators.minLength(2)]],
    city: [''],
    comment: ['', [Validators.maxLength(1000)]]
  });

  ngOnInit(): void {
    this.publicService.getSettings().subscribe({
      next: (data) => {
        const comp = data.find(s => s.key === 'CompanyName')?.value;
        if (comp) this.siteName.set(comp);
        const logo = data.find(s => s.key === 'LogoUrl')?.value;
        if (logo) this.logoUrl.set(logo);
      }
    });

    this.route.queryParams.subscribe(params => {
      const t = params['token'];
      if (t) {
        this.token.set(t);
        this.verifyToken(t);
      } else {
        this.validating.set(false);
        const user = this.authService.currentUser();
        this.tokenValidation.set({
          isValid: true,
          status: 'DirectLink',
          customerName: user?.fullName || ''
        });
        if (user?.fullName) {
          this.reviewForm.patchValue({ authorName: user.fullName });
        }
      }
    });
  }

  verifyToken(t: string): void {
    this.validating.set(true);
    this.publicService.validateReviewToken(t).subscribe({
      next: (res) => {
        this.validating.set(false);
        const data = res.data;
        this.tokenValidation.set(data || null);
        if (data && data.isValid && data.customerName) {
          this.reviewForm.patchValue({
            authorName: data.customerName
          });
        }
      },
      error: (err) => {
        this.validating.set(false);
        this.tokenValidation.set({
          isValid: false,
          status: 'Error',
          message: err?.error?.message || 'Failed to validate review token.'
        });
      }
    });
  }

  setRating(criteria: 'punctuality' | 'professionalism' | 'comfort' | 'safety' | 'personalized', val: number): void {
    switch (criteria) {
      case 'punctuality': this.punctualityRating.set(val); break;
      case 'professionalism': this.professionalismRating.set(val); break;
      case 'comfort': this.comfortRating.set(val); break;
      case 'safety': this.safetyRating.set(val); break;
      case 'personalized': this.personalizedRating.set(val); break;
    }
  }

  setHover(criteria: 'punctuality' | 'professionalism' | 'comfort' | 'safety' | 'personalized', val: number): void {
    switch (criteria) {
      case 'punctuality': this.hoverPunctuality.set(val); break;
      case 'professionalism': this.hoverProfessionalism.set(val); break;
      case 'comfort': this.hoverComfort.set(val); break;
      case 'safety': this.hoverSafety.set(val); break;
      case 'personalized': this.hoverPersonalized.set(val); break;
    }
  }

  onSubmit(): void {
    if (!this.tokenValidation()?.isValid) return;

    if (this.reviewForm.invalid) {
      this.reviewForm.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    const f = this.reviewForm.value;
    const payload = {
      token: this.token() || undefined,
      punctualityRating: this.punctualityRating(),
      professionalismRating: this.professionalismRating(),
      comfortRating: this.comfortRating(),
      safetyRating: this.safetyRating(),
      personalizedRating: this.personalizedRating(),
      rating: Math.round(this.overallRating()),
      authorName: f.authorName || undefined,
      city: f.city || undefined,
      comment: f.comment || undefined
    };

    this.publicService.submitReview(payload).subscribe({
      next: () => {
        this.submitting.set(false);
        this.submitted.set(true);
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.message || 'Failed to submit review. Please try again.');
      }
    });
  }
}
