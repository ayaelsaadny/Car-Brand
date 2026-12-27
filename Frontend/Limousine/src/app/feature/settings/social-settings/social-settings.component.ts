import { ChangeDetectionStrategy, Component, PLATFORM_ID, OnInit, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SettingsService } from '../../../core/services/settings.service';
import { ToastService } from '../../../core/services/toast.service';
import { SocialLinksService, SOCIAL_SETTING_KEY, parseSocialLinks, isWebUrl } from '../../../core/services/social-links.service';
import { SOCIAL_PLATFORMS } from '../../../core/constants/social-platforms';

interface Row { key: string; name: string; example: string; viewBox: string; path: string; url: string; active: boolean; }

@Component({
  selector: 'app-social-settings',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './social-settings.component.html',
  styleUrls: ['./social-settings.component.css']
})
export class SocialSettingsComponent implements OnInit {
  private readonly settingsService = inject(SettingsService);
  private readonly socialLinks = inject(SocialLinksService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly rows = signal<Row[]>(SOCIAL_PLATFORMS.map(p => ({ ...p, url: '', active: false })));
  readonly ready = signal(false);
  readonly saving = signal(false);
  readonly loadError = signal(false);

  ngOnInit(): void {
    if (this.isBrowser) this.load();
  }

  load(): void {
    this.loadError.set(false);
    this.settingsService.getAllSettings().subscribe({
      next: res => {
        const saved = parseSocialLinks(res.data?.find(s => s.key === SOCIAL_SETTING_KEY)?.value);
        this.rows.update(rows => rows.map(r => {
          const link = saved.find(l => l.key === r.key);
          return link ? { ...r, url: link.url, active: link.active } : r;
        }));
        this.ready.set(true);
      },
      // Saving stays disabled, so a failed load never overwrites the saved links with empty ones
      error: () => this.loadError.set(true)
    });
  }

  setUrl(key: string, url: string): void {
    this.rows.update(rows => rows.map(r => r.key === key ? { ...r, url } : r));
  }

  setActive(key: string, active: boolean): void {
    this.rows.update(rows => rows.map(r => r.key === key ? { ...r, active } : r));
  }

  isInvalid(row: Row): boolean {
    const url = row.url.trim();
    return url ? !isWebUrl(url) : row.active;
  }

  save(): void {
    if (!this.ready() || this.saving()) return;
    if (this.rows().some(r => this.isInvalid(r))) {
      this.toast.error(this.transloco.translate('socialPage.invalid'));
      return;
    }
    const value = JSON.stringify(this.rows().map(r => ({ key: r.key, url: r.url.trim(), active: r.active })));
    this.saving.set(true);
    this.settingsService.updateSetting(SOCIAL_SETTING_KEY, value).subscribe({
      next: () => {
        this.saving.set(false);
        this.socialLinks.set(value);
        this.toast.success(this.transloco.translate('socialPage.saved'));
      },
      error: (err: any) => {
        this.saving.set(false);
        this.toast.error(err?.error?.message || this.transloco.translate('socialPage.saveFailed'));
      }
    });
  }
}
