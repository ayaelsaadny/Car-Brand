import { Component, HostListener, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LanguageService, SupportedLanguage } from '../../../core/services/language.service';

@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (compact()) {
      <div class="compact-lang-wrap" (click)="$event.stopPropagation()">
        <button
          type="button"
          class="compact-lang-trigger"
          (click)="dropdownOpen.set(!dropdownOpen())"
          [attr.aria-expanded]="dropdownOpen()"
          aria-label="Language selector"
        >
          <svg class="globe-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
            <circle cx="12" cy="12" r="10"/>
            <line x1="2" y1="12" x2="22" y2="12"/>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
          </svg>
          <span>{{ langService.currentLang().toUpperCase() }}</span>
          <svg class="chev-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </button>

        @if (dropdownOpen()) {
          <div class="compact-lang-menu" role="menu">
            <button type="button" class="compact-lang-option" [class.active]="langService.currentLang() === 'en'" (click)="choose('en')">
              <span>EN</span><small>English</small>
            </button>
            <button type="button" class="compact-lang-option" [class.active]="langService.currentLang() === 'fr'" (click)="choose('fr')">
              <span>FR</span><small>Français</small>
            </button>
            <button type="button" class="compact-lang-option" [class.active]="langService.currentLang() === 'ar'" (click)="choose('ar')">
              <span>AR</span><small>العربية</small>
            </button>
          </div>
        }
      </div>
    } @else {
      <div class="lang-switcher" role="group" aria-label="Language selection">
        <button
          type="button"
          class="lang-btn"
          [class.active]="langService.currentLang() === 'en'"
          (click)="switchLang('en')"
          [attr.aria-pressed]="langService.currentLang() === 'en'"
        >
          EN
        </button>
        <span class="divider">|</span>
        <button
          type="button"
          class="lang-btn"
          [class.active]="langService.currentLang() === 'fr'"
          (click)="switchLang('fr')"
          [attr.aria-pressed]="langService.currentLang() === 'fr'"
        >
          FR
        </button>
        <span class="divider">|</span>
        <button
          type="button"
          class="lang-btn"
          [class.active]="langService.currentLang() === 'ar'"
          (click)="switchLang('ar')"
          [attr.aria-pressed]="langService.currentLang() === 'ar'"
        >
          AR
        </button>
      </div>
    }
  `,
  styles: [`
    .compact-lang-wrap {
      position: relative;
      display: inline-block;
    }

    .compact-lang-trigger {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 36px;
      padding: 0 10px;
      border-radius: 10px;
      background: #F7F8FA;
      border: 1px solid #DCE2EC;
      color: #0A1633;
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .compact-lang-trigger:hover {
      border-color: #C9A55C;
      background: rgba(201, 165, 92, 0.1);
    }

    .globe-ico { width: 15px; height: 15px; color: #5C677D; }
    .chev-ico { width: 13px; height: 13px; color: #5C677D; }

    .compact-lang-menu {
      position: absolute;
      top: calc(100% + 6px);
      inset-inline-end: 0;
      min-width: 144px;
      background: #FFFFFF;
      border: 1px solid #E3E8F0;
      border-radius: 12px;
      box-shadow: 0 12px 30px rgba(10, 22, 51, 0.14);
      padding: 6px;
      z-index: 1050;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .compact-lang-option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 8px 10px;
      border: none;
      background: transparent;
      border-radius: 8px;
      color: #0A1633;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .compact-lang-option small {
      font-weight: 500;
      color: #5C677D;
    }

    .compact-lang-option:hover {
      background: #F7F8FA;
    }

    .compact-lang-option.active {
      background: rgba(201, 165, 92, 0.16);
      color: #0A1633;
    }

    .lang-switcher {
      display: inline-flex;
      align-items: center;
      background: var(--c-ink-2, #1a1a1c);
      border: 1px solid var(--c-ink-3, #2a2a2d);
      border-radius: var(--radius-pill, 999px);
      padding: 3px 6px;
      gap: 4px;
      user-select: none;
    }
    .lang-btn {
      background: transparent;
      border: 0;
      color: var(--c-on-dark-muted, rgba(255, 255, 255, 0.7));
      font-size: var(--fs-xs, 0.75rem);
      font-weight: 700;
      letter-spacing: 0.05em;
      padding: 4px 10px;
      border-radius: var(--radius-pill, 999px);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.2, 0.7, 0.2, 1);
    }
    .lang-btn:hover {
      color: #fff;
    }
    .lang-btn.active {
      background: var(--c-gold, #c2b283);
      color: var(--c-ink, #0f0f10);
      box-shadow: 0 2px 6px rgba(194, 178, 131, 0.35);
    }
    .divider {
      color: var(--c-ink-3, #2a2a2d);
      font-size: 0.75rem;
      pointer-events: none;
    }
  `]
})
export class LanguageSwitcherComponent {
  readonly langService = inject(LanguageService);
  compact = input<boolean>(false);
  readonly dropdownOpen = signal<boolean>(false);

  switchLang(lang: SupportedLanguage): void {
    if (this.langService.currentLang() !== lang) {
      this.langService.setLanguage(lang);
    }
  }

  choose(lang: SupportedLanguage): void {
    this.dropdownOpen.set(false);
    this.switchLang(lang);
  }

  @HostListener('document:click')
  closeDropdown(): void {
    this.dropdownOpen.set(false);
  }
}
