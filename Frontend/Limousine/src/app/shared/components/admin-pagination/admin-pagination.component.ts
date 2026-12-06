import { Component, ChangeDetectionStrategy, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-admin-pagination',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (totalItems() > 0) {
      <div class="pagination-bar">
        <div class="pagination-info">
          <span>{{ 'common.showing' | transloco }}</span>
          <strong>{{ startItem() }}–{{ endItem() }}</strong>
          <span>{{ 'common.of' | transloco }}</span>
          <strong>{{ totalItems() }}</strong>
        </div>

        <div class="pagination-controls">
          <select
            class="page-size-select"
            [ngModel]="pageSize()"
            (ngModelChange)="onPageSizeChange($event)"
            [aria-label]="'common.rowsPerPage' | transloco"
          >
            <option [ngValue]="10">10 / {{ 'common.page' | transloco }}</option>
            <option [ngValue]="25">25 / {{ 'common.page' | transloco }}</option>
            <option [ngValue]="50">50 / {{ 'common.page' | transloco }}</option>
          </select>

          <div class="page-buttons">
            <button
              type="button"
              class="page-btn"
              [disabled]="currentPage() <= 1"
              (click)="pageChange.emit(currentPage() - 1)"
              [title]="'common.previous' | transloco"
            >
              ‹
            </button>

            @for (p of visiblePages(); track p) {
              <button
                type="button"
                class="page-btn"
                [class.active]="p === currentPage()"
                (click)="pageChange.emit(p)"
              >
                {{ p }}
              </button>
            }

            <button
              type="button"
              class="page-btn"
              [disabled]="currentPage() >= totalPages()"
              (click)="pageChange.emit(currentPage() + 1)"
              [title]="'common.next' | transloco"
            >
              ›
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .pagination-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 14px 20px;
      background: #F7F8FA;
      border-top: 1px solid #E3E8F0;
      border-radius: 0 0 14px 14px;
    }

    .pagination-info {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.84rem;
      color: #5C677D;
    }

    .pagination-info strong {
      color: #0A1633;
      font-weight: 700;
    }

    .pagination-controls {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .page-size-select {
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid #DCE2EC;
      background: #FFFFFF;
      color: #0A1633;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
    }

    .page-buttons {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .page-btn {
      min-width: 32px;
      height: 32px;
      padding: 0 8px;
      border-radius: 8px;
      border: 1px solid #DCE2EC;
      background: #FFFFFF;
      color: #0A1633;
      font-size: 0.84rem;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: all 0.15s ease;
    }

    .page-btn:hover:not(:disabled) {
      border-color: #C9A55C;
      color: #0A1633;
      background: rgba(201, 165, 92, 0.12);
    }

    .page-btn.active {
      background: #0A1633;
      border-color: #0A1633;
      color: #FFFFFF;
    }

    .page-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
  `]
})
export class AdminPaginationComponent {
  totalItems = input<number>(0);
  pageSize = input<number>(10);
  currentPage = input<number>(1);

  pageChange = output<number>();
  pageSizeChange = output<number>();

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalItems() / this.pageSize())));

  readonly startItem = computed(() => {
    if (this.totalItems() === 0) return 0;
    return (this.currentPage() - 1) * this.pageSize() + 1;
  });

  readonly endItem = computed(() => Math.min(this.totalItems(), this.currentPage() * this.pageSize()));

  readonly visiblePages = computed(() => {
    const total = this.totalPages();
    const cur = this.currentPage();
    const pages: number[] = [];
    const start = Math.max(1, cur - 2);
    const end = Math.min(total, start + 4);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  });

  onPageSizeChange(val: number): void {
    this.pageSizeChange.emit(Number(val));
  }
}
