import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PublicService } from './public.service';
import { SOCIAL_PLATFORMS } from '../constants/social-platforms';

/** One row per platform, saved as JSON in the website setting "SocialLinks" */
export interface SocialLink { key: string; url: string; active: boolean; }

export const SOCIAL_SETTING_KEY = 'SocialLinks';

export function parseSocialLinks(value: string | null | undefined): SocialLink[] {
  if (!value) return [];
  try {
    const list = JSON.parse(value);
    return Array.isArray(list)
      ? list.filter(x => x && typeof x.key === 'string' && typeof x.url === 'string')
          .map(x => ({ key: x.key, url: x.url.trim(), active: x.active === true }))
      : [];
  } catch {
    return [];
  }
}

export function isWebUrl(url: string): boolean {
  return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url);
}

@Injectable({ providedIn: 'root' })
export class SocialLinksService {
  private readonly publicService = inject(PublicService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly links = signal<SocialLink[]>([]);
  private loaded = false;

  /** Only what the website shows: switched on and with a valid link, in the fixed platform order */
  readonly visible = computed(() => SOCIAL_PLATFORMS.flatMap(p => {
    const link = this.links().find(l => l.key === p.key);
    return link && link.active && isWebUrl(link.url) ? [{ ...p, url: link.url }] : [];
  }));

  load(): void {
    if (this.loaded || !this.isBrowser) return;
    this.loaded = true;
    this.publicService.getSettings().subscribe(data => {
      if (!data.length) { this.loaded = false; return; }
      this.set(data.find(s => s.key === SOCIAL_SETTING_KEY)?.value);
    });
  }

  set(value: string | null | undefined): void {
    this.links.set(parseSocialLinks(value));
  }
}
