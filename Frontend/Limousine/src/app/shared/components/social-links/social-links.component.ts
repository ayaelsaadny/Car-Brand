import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SocialLinksService } from '../../../core/services/social-links.service';

/** Social media icons. Shows nothing when no platform is active. Uses the text color around it. */
@Component({
  selector: 'app-social-links',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (social.visible().length) {
      <div class="social-row">
        @for (s of social.visible(); track s.key) {
          <a [href]="s.url" target="_blank" rel="noopener noreferrer" [attr.aria-label]="s.name" [title]="s.name">
            <svg [attr.viewBox]="s.viewBox" width="15" height="15" fill="currentColor" aria-hidden="true">
              <path [attr.d]="s.path" />
            </svg>
          </a>
        }
      </div>
    }
  `,
  styles: [`
    :host { display: block; }
    .social-row { display: var(--social-display, flex); flex-wrap: wrap; justify-content: var(--social-align, flex-start); gap: 10px; margin-top: var(--social-gap, 16px); }
    a { width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--social-border, currentColor); display: grid; place-items: center; color: var(--social-color, inherit); transition: background .2s, color .2s, transform .2s; }
    a:hover { background: #B3122A; border-color: #B3122A; color: #fff; transform: translateY(-3px); }
  `]
})
export class SocialLinksComponent {
  readonly social = inject(SocialLinksService);
  constructor() { this.social.load(); }
}
