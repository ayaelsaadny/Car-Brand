import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CommonModule, DatePipe, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminReviewsService } from '../../../core/services/admin-reviews.service';
import { AdminBadgeService } from '../../../core/services/admin-badge.service';
import { ToastService } from '../../../core/services/toast.service';
import { Review, ReviewInvitation } from '../../../core/interfaces/api.models';
import { AdminLoadingStateComponent } from '../../../shared/components/admin-state/admin-loading-state.component';
import { AdminErrorStateComponent } from '../../../shared/components/admin-state/admin-error-state.component';
import { AdminEmptyStateComponent } from '../../../shared/components/admin-state/admin-empty-state.component';

type FilterTab = 'all' | 'pending' | 'approved' | 'rejected';
type DateQuickFilter = 'all' | 'today' | '7days' | '30days' | 'custom';
type Criterion = 'punctuality' | 'professionalism' | 'comfort' | 'safety' | 'personalized';

@Component({
  selector: 'app-reviews-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoPipe,
    DatePipe,
    AdminLoadingStateComponent,
    AdminErrorStateComponent,
    AdminEmptyStateComponent
  ],
  templateUrl: './reviews-list.component.html',
  styleUrls: ['./reviews-list.component.css'],
  styles: [`
    .general-link-card {
      display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px;
      margin: 0 0 18px; padding: 14px 16px; border-radius: 14px;
      border: 1px solid rgba(128, 128, 128, .3); background: rgba(128, 128, 128, .07);
      width: 100%; min-width: 0; box-sizing: border-box;
    }
    .general-link-card .gl-text { flex: 1 1 260px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .general-link-card .gl-text span { font-size: .85rem; opacity: .75; line-height: 1.5; }
    .general-link-card .gl-url {
      flex: 1 1 100%; width: 100%; min-width: 0; box-sizing: border-box; padding: 9px 12px; border-radius: 10px; font-size: .85rem;
      border: 1px solid rgba(128, 128, 128, .35); background: rgba(128, 128, 128, .08); color: inherit;
    }
    .general-link-card .gl-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .general-link-card .gl-btn {
      padding: 9px 14px; border-radius: 10px; font-weight: 600; font-size: .85rem; cursor: pointer;
      border: 1px solid rgba(128, 128, 128, .45); background: transparent; color: inherit;
    }
    .general-link-card .gl-btn--primary { background: #0a1633; border-color: #0a1633; color: #fff; }
    .general-link-card .gl-btn:disabled { opacity: .6; cursor: default; }
    @media (max-width: 768px) {
      .general-link-card .gl-actions { width: 100%; }
      .general-link-card .gl-btn { flex: 1 1 auto; text-align: center; }
    }
  `]
})
export class ReviewsListComponent implements OnInit {
  private readonly adminReviewsService = inject(AdminReviewsService);
  private readonly adminBadgeService = inject(AdminBadgeService);
  private readonly transloco = inject(TranslocoService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly reviews = signal<Review[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly currentTab = signal<FilterTab>('all');
  readonly actionLoadingId = signal<number | null>(null);

  // Filters by criterion, stars and dates
  readonly criterionFilter = signal<Criterion | null>(null); // null = overall rating
  readonly ratingFilter = signal<number | null>(null); // null = all stars, 1..5
  readonly dateQuickFilter = signal<DateQuickFilter>('all');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');

  readonly deletingReview = signal<Review | null>(null);

  // ---------- General (reusable) review link ----------
  private readonly lang = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  readonly generalLink = signal<ReviewInvitation | null>(null);
  readonly generalBusy = signal(false);

  readonly gl = computed(() => this.lang() === 'fr'
    ? {
        title: 'Lien d\u2019avis g\u00e9n\u00e9ral',
        desc: 'Un seul lien \u00e0 envoyer \u00e0 n\u2019importe quel client. Il peut \u00eatre utilis\u00e9 plusieurs fois, et chaque avis attend votre approbation.',
        copyEn: 'Copier le lien (anglais)',
        copyFr: 'Copier le lien (fran\u00e7ais)',
        renew: 'Cr\u00e9er un nouveau lien',
        renewConfirm: 'Le lien g\u00e9n\u00e9ral actuel ne fonctionnera plus. Continuer ?',
        copied: 'Lien copi\u00e9.',
        copyFailed: 'Copie impossible. S\u00e9lectionnez le lien et copiez-le manuellement.',
        renewed: 'Nouveau lien cr\u00e9\u00e9. L\u2019ancien ne fonctionne plus.',
        loadFailed: 'Impossible de charger le lien g\u00e9n\u00e9ral.'
      }
    : {
        title: 'General review link',
        desc: 'One link you can send to any customer. It can be used many times, and every review still waits for your approval.',
        copyEn: 'Copy link (English)',
        copyFr: 'Copy link (French)',
        renew: 'Create a new link',
        renewConfirm: 'The current general link will stop working. Continue?',
        copied: 'Link copied.',
        copyFailed: 'Could not copy. Select the link and copy it manually.',
        renewed: 'New link created. The old one no longer works.',
        loadFailed: 'Could not load the general link.'
      });

  /** The general link in the chosen website language (en or fr). */
  linkFor(lang: 'en' | 'fr'): string {
    const url = this.generalLink()?.reviewUrl ?? '';
    return url.replace(/\/(en|fr)\/review/, `/${lang}/review`);
  }

  private loadGeneralLink(): void {
    this.adminReviewsService.getGeneralInvitation().subscribe({
      next: (res) => this.generalLink.set(res.data ?? null),
      error: (err) => {
        console.error('Error loading general review link:', err);
        this.toast.error(this.gl().loadFailed);
      }
    });
  }

  async copyGeneralLink(lang: 'en' | 'fr'): Promise<void> {
    const url = this.linkFor(lang);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success(this.gl().copied);
    } catch {
      this.toast.error(this.gl().copyFailed);
    }
  }

  regenerateGeneralLink(): void {
    if (this.generalBusy()) return;
    if (typeof window !== 'undefined' && !window.confirm(this.gl().renewConfirm)) return;

    this.generalBusy.set(true);
    this.adminReviewsService.regenerateGeneralInvitation().subscribe({
      next: (res) => {
        this.generalLink.set(res.data ?? null);
        this.generalBusy.set(false);
        this.toast.success(this.gl().renewed);
      },
      error: (err) => {
        console.error('Error creating general review link:', err);
        this.generalBusy.set(false);
        this.toast.error(err?.error?.message || this.transloco.translate('reviews.admin.actionError'));
      }
    });
  }

  readonly criteria: ReadonlyArray<{ id: Criterion; labelKey: string; icon: string }> = [
    { id: 'punctuality', labelKey: 'reviews.punctuality', icon: '⏱️' },
    { id: 'professionalism', labelKey: 'reviews.professionalism', icon: '👔' },
    { id: 'comfort', labelKey: 'reviews.comfort', icon: '🛋️' },
    { id: 'safety', labelKey: 'reviews.safety', icon: '🛡️' },
    { id: 'personalized', labelKey: 'reviews.personalized', icon: '🌟' }
  ];

  /** Score for one criterion; the overall rating when no criterion is given. */
  scoreOf(review: Review, criterion: Criterion | null): number {
    return (criterion && review[`${criterion}Rating`]) || review.rating;
  }

  readonly filteredReviews = computed(() => {
    let list = this.reviews();
    const tab = this.currentTab();
    if (tab === 'pending') {
      list = list.filter(r => !r.isApproved && !r.reviewedAt);
    } else if (tab === 'approved') {
      list = list.filter(r => r.isApproved);
    } else if (tab === 'rejected') {
      list = list.filter(r => !r.isApproved && !!r.reviewedAt);
    }

    const rating = this.ratingFilter();
    if (rating !== null) {
      const criterion = this.criterionFilter();
      list = list.filter(r => this.scoreOf(r, criterion) === rating);
    }

    const from = this.fromDate();
    const to = this.toDate();
    if (from) {
      const fromD = new Date(from);
      fromD.setHours(0, 0, 0, 0);
      list = list.filter(r => new Date(r.createdAt) >= fromD);
    }
    if (to) {
      const toD = new Date(to);
      toD.setHours(23, 59, 59, 999);
      list = list.filter(r => new Date(r.createdAt) <= toD);
    }

    return list;
  });

  readonly counts = computed(() => {
    const list = this.reviews();
    return {
      all: list.length,
      pending: list.filter(r => !r.isApproved && !r.reviewedAt).length,
      approved: list.filter(r => r.isApproved).length,
      rejected: list.filter(r => !r.isApproved && !!r.reviewedAt).length
    };
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadReviews();
      this.loadGeneralLink();
    }
  }

  loadReviews(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.errorMessage.set(null);
    this.adminReviewsService.getAllReviews().subscribe({
      next: (res) => {
        this.reviews.set(res.data || []);
        this.loading.set(false);
        this.loadError.set(false);
      },
      error: (err) => {
        console.error('Error fetching admin reviews:', err);
        this.loading.set(false);
        this.loadError.set(true);
        this.errorMessage.set(err?.error?.message || null);
      }
    });
  }

  setTab(tab: FilterTab): void {
    this.currentTab.set(tab);
  }

  setCriterionFilter(criterion: Criterion | null): void {
    this.criterionFilter.set(criterion);
  }

  setRatingFilter(star: number | null): void {
    this.ratingFilter.set(star);
  }

  setDateQuickFilter(filter: DateQuickFilter): void {
    this.dateQuickFilter.set(filter);
    const today = new Date();
    const pad = (n: number) => n < 10 ? '0' + n : n;
    const formatDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (filter === 'all') {
      this.fromDate.set('');
      this.toDate.set('');
    } else if (filter === 'today') {
      const dateStr = formatDate(today);
      this.fromDate.set(dateStr);
      this.toDate.set(dateStr);
    } else if (filter === '7days') {
      const past7 = new Date();
      past7.setDate(today.getDate() - 7);
      this.fromDate.set(formatDate(past7));
      this.toDate.set(formatDate(today));
    } else if (filter === '30days') {
      const past30 = new Date();
      past30.setDate(today.getDate() - 30);
      this.fromDate.set(formatDate(past30));
      this.toDate.set(formatDate(today));
    }
  }

  clearFilters(): void {
    this.criterionFilter.set(null);
    this.ratingFilter.set(null);
    this.dateQuickFilter.set('all');
    this.fromDate.set('');
    this.toDate.set('');
    this.currentTab.set('all');
  }

  approve(review: Review): void {
    this.actionLoadingId.set(review.id);
    this.adminReviewsService.approveReview(review.id).subscribe({
      next: () => {
        this.reviews.update(list =>
          list.map(r => r.id === review.id ? { ...r, isApproved: true, reviewedAt: new Date().toISOString() } : r)
        );
        this.actionLoadingId.set(null);
        this.toast.success(this.transloco.translate('reviews.admin.approvedSuccess'));
        this.adminBadgeService.refresh();
      },
      error: (err) => {
        console.error('Error approving review:', err);
        this.actionLoadingId.set(null);
        this.toast.error(err?.error?.message || this.transloco.translate('reviews.admin.actionError'));
      }
    });
  }

  reject(review: Review): void {
    this.actionLoadingId.set(review.id);
    this.adminReviewsService.rejectReview(review.id).subscribe({
      next: () => {
        this.reviews.update(list =>
          list.map(r => r.id === review.id ? { ...r, isApproved: false, reviewedAt: new Date().toISOString() } : r)
        );
        this.actionLoadingId.set(null);
        this.toast.info(this.transloco.translate('reviews.admin.rejectedSuccess'));
        this.adminBadgeService.refresh();
      },
      error: (err) => {
        console.error('Error rejecting review:', err);
        this.actionLoadingId.set(null);
        this.toast.error(err?.error?.message || this.transloco.translate('reviews.admin.actionError'));
      }
    });
  }

  openDeleteConfirm(review: Review): void {
    this.deletingReview.set(review);
  }

  closeDeleteConfirm(): void {
    this.deletingReview.set(null);
  }

  executeDelete(): void {
    const review = this.deletingReview();
    if (!review) return;

    this.actionLoadingId.set(review.id);
    this.adminReviewsService.deleteReview(review.id).subscribe({
      next: () => {
        this.reviews.update(list => list.filter(r => r.id !== review.id));
        this.actionLoadingId.set(null);
        this.deletingReview.set(null);
        this.toast.success(this.transloco.translate('reviews.admin.deletedSuccess'));
        this.adminBadgeService.refresh();
      },
      error: (err) => {
        console.error('Error deleting review:', err);
        this.actionLoadingId.set(null);
        this.deletingReview.set(null);
        this.toast.error(err?.error?.message || this.transloco.translate('reviews.admin.actionError'));
      }
    });
  }
}
