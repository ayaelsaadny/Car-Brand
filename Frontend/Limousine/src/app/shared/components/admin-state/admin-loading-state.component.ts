import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-admin-loading-state',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-loading-shell" role="status" aria-live="polite">
      <div class="adm-loading-header">
        <div class="adm-crest-spinner">
          <span class="adm-ring adm-ring-outer"></span>
          <span class="adm-ring adm-ring-inner"></span>
          <span class="adm-crest-dot"></span>
        </div>
        <div class="adm-loading-copy">
          <h3 class="adm-loading-title">{{ messageKey() | transloco }}</h3>
          <p class="adm-loading-subtitle">{{ subtitleKey() | transloco }}</p>
        </div>
      </div>

      @if (variant() === 'table') {
        <div class="adm-skeleton-table">
          @for (row of skeletonRows; track row) {
            <div class="adm-skeleton-row">
              <span class="adm-skel adm-skel-avatar"></span>
              <span class="adm-skel adm-skel-line w-28"></span>
              <span class="adm-skel adm-skel-line w-20"></span>
              <span class="adm-skel adm-skel-line w-16"></span>
              <span class="adm-skel adm-skel-pill"></span>
            </div>
          }
        </div>
      } @else {
        <div class="adm-skeleton-grid">
          @for (card of skeletonCards; track card) {
            <div class="adm-skeleton-card">
              <div class="adm-skel-card-top">
                <span class="adm-skel adm-skel-badge"></span>
                <span class="adm-skel adm-skel-pill"></span>
              </div>
              <span class="adm-skel adm-skel-line w-70"></span>
              <span class="adm-skel adm-skel-line w-90"></span>
              <span class="adm-skel adm-skel-line w-55"></span>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .adm-loading-shell {
      padding: 2.25rem 1.75rem;
      display: flex;
      flex-direction: column;
      gap: 1.75rem;
      background: #ffffff;
      border-radius: 14px;
    }

    .adm-loading-header {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 1rem;
      text-align: left;
    }

    .adm-crest-spinner {
      position: relative;
      width: 48px;
      height: 48px;
      flex-shrink: 0;
      display: grid;
      place-items: center;
    }

    .adm-ring {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      border: 2.5px solid transparent;
    }

    .adm-ring-outer {
      border-top-color: #92701F;
      border-right-color: rgba(146, 112, 31, 0.25);
      animation: admSpin 0.95s cubic-bezier(0.5, 0.1, 0.5, 0.9) infinite;
    }

    .adm-ring-inner {
      inset: 7px;
      border-bottom-color: #1b4f9c;
      border-left-color: rgba(27, 79, 156, 0.25);
      animation: admSpinReverse 1.2s linear infinite;
    }

    .adm-crest-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #0a1f44;
      animation: admPulse 1.4s ease-in-out infinite;
    }

    .adm-loading-copy {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
    }

    .adm-loading-title {
      margin: 0;
      font-family: var(--font-display, 'Marcellus', sans-serif);
      font-size: 1rem;
      font-weight: 700;
      color: #0a1f44;
      letter-spacing: 0.02em;
    }

    .adm-loading-subtitle {
      margin: 0;
      font-size: 0.85rem;
      color: #5b6679;
    }

    .adm-skeleton-table {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .adm-skeleton-row {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0.9rem 1.1rem;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #e1e7f1;
    }

    .adm-skeleton-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 1rem;
    }

    .adm-skeleton-card {
      padding: 1.25rem;
      border-radius: 12px;
      background: #f8fafc;
      border: 1px solid #e1e7f1;
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }

    .adm-skel-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .adm-skel {
      display: inline-block;
      border-radius: 8px;
      background: linear-gradient(90deg, #e8edf6 25%, #f5f7fb 50%, #e8edf6 75%);
      background-size: 200% 100%;
      animation: admShimmer 1.5s infinite linear;
    }

    .adm-skel-avatar {
      width: 36px;
      height: 36px;
      border-radius: 9px;
      flex-shrink: 0;
    }

    .adm-skel-badge {
      width: 72px;
      height: 22px;
      border-radius: 999px;
    }

    .adm-skel-pill {
      width: 84px;
      height: 24px;
      border-radius: 999px;
      margin-left: auto;
    }

    .adm-skel-line {
      height: 13px;
      border-radius: 6px;
    }

    .w-16 { width: 16%; }
    .w-20 { width: 20%; }
    .w-28 { width: 28%; }
    .w-55 { width: 55%; }
    .w-70 { width: 70%; }
    .w-90 { width: 90%; }

    @keyframes admSpin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    @keyframes admSpinReverse {
      from { transform: rotate(360deg); }
      to { transform: rotate(0deg); }
    }

    @keyframes admPulse {
      0%, 100% { transform: scale(0.85); opacity: 0.65; }
      50% { transform: scale(1.15); opacity: 1; }
    }

    @keyframes admShimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }

    @media (max-width: 640px) {
      .adm-loading-header {
        flex-direction: column;
        text-align: center;
      }
      .adm-skeleton-row .w-16 {
        display: none;
      }
    }
  `]
})
export class AdminLoadingStateComponent {
  variant = input<'table' | 'grid'>('table');
  messageKey = input<string>('common.loading');
  subtitleKey = input<string>('common.loadingData');

  readonly skeletonRows = [1, 2, 3, 4];
  readonly skeletonCards = [1, 2, 3];
}
