import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-admin-error-state',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-error-card" role="alert">
      <div class="adm-error-crest">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/>
          <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
      </div>

      <h3 class="adm-error-title">{{ titleKey() | transloco }}</h3>

      <p class="adm-error-message">
        @if (rawMessage()) {
          {{ rawMessage() }}
        } @else {
          {{ messageKey() | transloco }}
        }
      </p>

      <p class="adm-error-hint">{{ hintKey() | transloco }}</p>

      <button type="button" class="adm-retry-btn" (click)="retry.emit()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.19"/>
        </svg>
        <span>{{ retryKey() | transloco }}</span>
      </button>
    </div>
  `,
  styles: [`
    .adm-error-card {
      background: #ffffff;
      border: 1px solid rgba(179, 18, 42, 0.24);
      border-radius: 16px;
      padding: 3rem 2rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      box-shadow: 0 8px 26px rgba(10, 31, 68, 0.06);
      position: relative;
      overflow: hidden;
    }

    .adm-error-card::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: linear-gradient(90deg, #0a1f44, #b3122a, #1b4f9c);
    }

    .adm-error-crest {
      width: 58px;
      height: 58px;
      border-radius: 14px;
      background: rgba(179, 18, 42, 0.08);
      border: 1px solid rgba(179, 18, 42, 0.22);
      color: #b3122a;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 0.35rem;
    }

    .adm-error-crest svg {
      width: 26px;
      height: 26px;
    }

    .adm-error-title {
      margin: 0;
      font-family: var(--font-display, 'Marcellus', sans-serif);
      font-size: 1.2rem;
      font-weight: 700;
      color: #0a1f44;
    }

    .adm-error-message {
      margin: 0;
      font-size: 0.98rem;
      font-weight: 600;
      color: #b3122a;
      max-width: 520px;
      line-height: 1.5;
    }

    .adm-error-hint {
      margin: 0;
      font-size: 0.86rem;
      color: #5b6679;
      max-width: 480px;
      line-height: 1.5;
    }

    .adm-retry-btn {
      margin-top: 0.75rem;
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      padding: 0.7rem 1.45rem;
      border-radius: 10px;
      border: 1px solid rgba(146, 112, 31, 0.3);
      background: linear-gradient(135deg, #92701F, #735817);
      color: #ffffff;
      font-size: 0.875rem;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(146, 112, 31, 0.25);
      transition: all 0.2s ease;
    }

    .adm-retry-btn:hover {
      background: #735817;
      transform: translateY(-1px);
      box-shadow: 0 6px 18px rgba(146, 112, 31, 0.35);
    }

    .adm-retry-btn svg {
      width: 16px;
      height: 16px;
    }
  `]
})
export class AdminErrorStateComponent {
  titleKey = input<string>('common.loadErrorTitle');
  messageKey = input<string>('common.loadErrorDesc');
  hintKey = input<string>('common.loadErrorHint');
  rawMessage = input<string | null>(null);
  retryKey = input<string>('common.retry');

  retry = output<void>();
}
