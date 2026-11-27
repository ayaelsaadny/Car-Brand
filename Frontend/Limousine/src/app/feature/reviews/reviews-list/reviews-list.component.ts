import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminReviewsService } from '../../../core/services/admin-reviews.service';
import { AdminBadgeService } from '../../../core/services/admin-badge.service';
import { LanguageService } from '../../../core/services/language.service';
import { Review, ReviewInvitation } from '../../../core/interfaces/api.models';

type FilterTab = 'all' | 'pending' | 'approved' | 'rejected';
type DateQuickFilter = 'all' | 'today' | '7days' | '30days' | 'custom';

@Component({
  selector: 'app-reviews-list',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslocoPipe, DatePipe],
  templateUrl: './reviews-list.component.html',
  styleUrls: ['./reviews-list.component.css']
})
export class ReviewsListComponent implements OnInit {
  private readonly adminReviewsService = inject(AdminReviewsService);
  private readonly adminBadgeService = inject(AdminBadgeService);
  private readonly langService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  get currentLang(): string {
    return this.langService.currentLang();
  }

  readonly reviews = signal<Review[]>([]);
  readonly loading = signal(true);
  readonly currentTab = signal<FilterTab>('all');
  readonly actionLoadingId = signal<number | null>(null);

  // Filters by Stars and Dates
  readonly ratingFilter = signal<number | null>(null); // null = all stars, 1..5
  readonly dateQuickFilter = signal<DateQuickFilter>('all');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');

  readonly copiedLink = signal<boolean>(false);

  // Expanded criteria breakdown map: review.id -> boolean
  readonly expandedCriteria = signal<Record<number, boolean>>({});

  toggleCriteria(id: number): void {
    this.expandedCriteria.update(map => ({
      ...map,
      [id]: !map[id]
    }));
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
      list = list.filter(r => r.rating === rating);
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
    this.loadReviews();
  }

  loadReviews(): void {
    this.loading.set(true);
    this.adminReviewsService.getAllReviews().subscribe({
      next: (res) => {
        this.reviews.set(res.data || []);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Error fetching admin reviews:', err);
        this.loading.set(false);
      }
    });
  }

  setTab(tab: FilterTab): void {
    this.currentTab.set(tab);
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
    this.ratingFilter.set(null);
    this.dateQuickFilter.set('all');
    this.fromDate.set('');
    this.toDate.set('');
    this.currentTab.set('all');
  }

  copyDirectReviewLink(): void {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4200';
    const url = `${origin}/${this.currentLang}/review`;
    navigator.clipboard.writeText(url).then(() => {
      this.copiedLink.set(true);
      setTimeout(() => this.copiedLink.set(false), 3000);
    });
  }

  shareDirectWhatsApp(): void {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4200';
    const url = `${origin}/${this.currentLang}/review`;
    const msg = encodeURIComponent(`We would be honored to receive your feedback and rating on your journey with OUDY:\n${url}`);
    window.open(`https://wa.me/?text=${msg}`, '_blank');
  }

  approve(review: Review): void {
    this.actionLoadingId.set(review.id);
    this.adminReviewsService.approveReview(review.id).subscribe({
      next: () => {
        this.reviews.update(list =>
          list.map(r => r.id === review.id ? { ...r, isApproved: true, reviewedAt: new Date().toISOString() } : r)
        );
        this.actionLoadingId.set(null);
      },
      error: (err) => {
        console.error('Error approving review:', err);
        this.actionLoadingId.set(null);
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
      },
      error: (err) => {
        console.error('Error rejecting review:', err);
        this.actionLoadingId.set(null);
      }
    });
  }

  deleteReview(review: Review): void {
    if (!confirm('Are you sure you want to delete this review permanently?')) {
      return;
    }

    this.actionLoadingId.set(review.id);
    this.adminReviewsService.deleteReview(review.id).subscribe({
      next: () => {
        this.reviews.update(list => list.filter(r => r.id !== review.id));
        this.actionLoadingId.set(null);
      },
      error: (err) => {
        console.error('Error deleting review:', err);
        this.actionLoadingId.set(null);
      }
    });
  }
}
