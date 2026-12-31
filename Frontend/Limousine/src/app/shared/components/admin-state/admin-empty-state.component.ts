import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-admin-empty-state',
  standalone: true,
  imports: [CommonModule, TranslocoPipe],
  template: `
    <div class="admin-empty-state">
      <div class="empty-icon-wrap">
        <ng-content select="[icon]" />
        @if (!hasCustomIcon) {
          <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M7 9h10M7 13h6" />
          </svg>
        }
      </div>
      <h3 class="empty-title">{{ titleKey | transloco }}</h3>
      @if (descriptionKey) {
        <p class="empty-desc">{{ descriptionKey | transloco }}</p>
      }
      @if (actionLabelKey) {
        <button type="button" class="empty-action-btn" (click)="action.emit()">
          {{ actionLabelKey | transloco }}
        </button>
      }
    </div>
  `,
  styles: [`
    .admin-empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 56px 24px;
      background: #ffffff;
      border: 1px dashed #d3dce8;
      border-radius: 16px;
      margin: 16px 0;
    }

    .empty-icon-wrap {
      width: 64px;
      height: 64px;
      border-radius: 16px;
      background: rgba(146, 112, 31, 0.08);
      border: 1px solid rgba(146, 112, 31, 0.2);
      color: #92701F;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 16px;
    }

    .empty-icon {
      width: 28px;
      height: 28px;
    }

    .empty-title {
      font-size: 1.1rem;
      font-weight: 700;
      color: #0a1f44;
      margin: 0 0 8px 0;
    }

    .empty-desc {
      font-size: 0.9rem;
      color: #5b6679;
      margin: 0 0 20px 0;
      max-width: 420px;
      line-height: 1.5;
    }

    .empty-action-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 20px;
      border-radius: 10px;
      border: none;
      background: #92701F;
      color: #ffffff;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      transition: background 0.15s ease, transform 0.15s ease;
    }

    .empty-action-btn:hover {
      background: #735817;
      transform: translateY(-1px);
    }
  `]
})
export class AdminEmptyStateComponent {
  @Input() titleKey = 'common.noRecords';
  @Input() descriptionKey = '';
  @Input() actionLabelKey = '';
  @Input() hasCustomIcon = false;
  @Output() action = new EventEmitter<void>();
}
