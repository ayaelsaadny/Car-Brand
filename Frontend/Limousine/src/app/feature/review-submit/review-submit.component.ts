import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PublicService } from '../../core/services/public.service';
import { LanguageService } from '../../core/services/language.service';
import { CreateReviewRequest, ValidateReviewTokenResult } from '../../core/interfaces/api.models';
import { REVIEW_TEXTS } from './review-submit.i18n';
import { SocialLinksComponent } from '../../shared/components/social-links/social-links.component';

// Trip details are returned by the API but are not in the shared interface yet.
type TripInfo = ValidateReviewTokenResult & {
  serviceName?: string | null;
  vehicleName?: string | null;
  pickupLocation?: string | null;
  dropoffLocation?: string | null;
  pickupDateTime?: string | null;
};

type Step = 'loading' | 'invalid' | 'welcome' | 'form' | 'thanks';
type InvalidKind = 'already' | 'expired' | 'invalid';

@Component({
  selector: 'app-review-submit',
  standalone: true,
  imports: [SocialLinksComponent, RouterLink],
  templateUrl: './review-submit.component.html',
  styleUrls: ['./review-submit.component.css']
})
export class ReviewSubmitComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly publicService = inject(PublicService);
  private readonly langService = inject(LanguageService);

  readonly t = computed(() => REVIEW_TEXTS[this.langService.currentLang()]);
  readonly homeLink = computed(() => ['/', this.langService.currentLang()]);

  readonly stars = [1, 2, 3, 4, 5];
  // Fixed values (no randomness) so server and browser render the same page.
  readonly flyStars = Array.from({ length: 16 }, (_, i) => ({
    x: ((i * 37) % 120) - 60,
    delay: (i % 8) * 0.09,
    size: 14 + (i % 4) * 6
  }));

  readonly step = signal<Step>('loading');
  readonly invalidKind = signal<InvalidKind>('invalid');
  readonly info = signal<TripInfo | null>(null);

  // 0 = not rated yet. Order: punctuality, professionalism, comfort, safety, personalized.
  readonly ratings = signal<number[]>([0, 0, 0, 0, 0]);
  readonly hoverIndex = signal(-1);
  readonly hoverValue = signal(0);

  readonly authorName = signal('');
  readonly comment = signal('');
  readonly sending = signal(false);
  readonly errorMessage = signal<string | null>(null);

  private token = '';

  readonly allRated = computed(() => this.ratings().every(r => r > 0));
  // Index of the first stop without a rating. 5 means every stop is rated (arrived).
  readonly current = computed(() => {
    const i = this.ratings().findIndex(r => r === 0);
    return i === -1 ? 5 : i;
  });
  readonly nameLocked = computed(() => !!this.info()?.customerName?.trim());
  readonly canSend = computed(() => this.allRated() && this.authorName().trim().length >= 2 && !this.sending());

  readonly invalidText = computed(() => {
    const t = this.t();
    switch (this.invalidKind()) {
      case 'already': return { title: t.alreadyTitle, text: t.alreadyText };
      case 'expired': return { title: t.expiredTitle, text: t.expiredText };
      default: return { title: t.invalidTitle, text: t.invalidText };
    }
  });

  readonly tripLine = computed(() => {
    const i = this.info();
    if (!i) return '';
    const parts: string[] = [];
    if (i.serviceName) parts.push(i.serviceName);
    if (i.vehicleName) parts.push(i.vehicleName);
    if (i.pickupDateTime) {
      const d = new Date(i.pickupDateTime);
      if (!isNaN(d.getTime())) {
        const locale = this.langService.currentLang() === 'fr' ? 'fr-CA' : 'en-CA';
        parts.push(d.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }));
      }
    }
    return parts.join(' · ');
  });

  ngOnInit(): void {
    // No link, no review: there is no way to open the form without a token.
    this.token = this.route.snapshot.queryParamMap.get('token')?.trim() ?? '';
    if (!this.token) {
      this.showInvalid('invalid');
      return;
    }

    this.publicService.validateReviewToken(this.token).subscribe({
      next: (res) => {
        const data = res.data as TripInfo | undefined;
        if (data?.isValid) {
          this.info.set(data);
          this.authorName.set(data.customerName ?? '');
          this.step.set('welcome');
        } else {
          this.showInvalid(this.kindFromStatus(data?.status));
        }
      },
      error: (err) => this.showInvalid(this.kindFromStatus(err?.error?.data?.status))
    });
  }

  start(): void {
    this.step.set('form');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }

  rate(stop: number, value: number): void {
    this.ratings.update(list => list.map((r, i) => (i === stop ? value : r)));
  }

  hover(stop: number, value: number): void {
    this.hoverIndex.set(stop);
    this.hoverValue.set(value);
  }

  lit(stop: number, star: number): boolean {
    const shown = this.hoverIndex() === stop ? this.hoverValue() : this.ratings()[stop];
    return star <= shown;
  }

  submit(): void {
    if (!this.canSend()) return;

    const [punctuality, professionalism, comfort, safety, personalized] = this.ratings();
    const payload: CreateReviewRequest = {
      token: this.token,
      punctualityRating: punctuality,
      professionalismRating: professionalism,
      comfortRating: comfort,
      safetyRating: safety,
      personalizedRating: personalized,
      authorName: (this.nameLocked() ? (this.info()?.customerName ?? '') : this.authorName()).trim(),
      comment: this.comment().trim() || undefined
    };

    this.sending.set(true);
    this.errorMessage.set(null);

    this.publicService.submitReview(payload).subscribe({
      next: () => {
        this.sending.set(false);
        this.step.set('thanks');
        if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
      },
      error: (err) => {
        this.sending.set(false);
        const e = err?.error;
        const msg: string = e?.errors?.[0] || e?.message || this.t().genericError;
        if (/already|used/i.test(msg)) {
          this.showInvalid('already');
        } else {
          this.errorMessage.set(msg);
        }
      }
    });
  }

  private kindFromStatus(status?: string | null): InvalidKind {
    if (status === 'AlreadyUsed') return 'already';
    if (status === 'Expired') return 'expired';
    return 'invalid';
  }

  private showInvalid(kind: InvalidKind): void {
    this.invalidKind.set(kind);
    this.step.set('invalid');
  }
}
