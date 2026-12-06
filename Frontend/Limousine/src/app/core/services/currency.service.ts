import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PublicService } from './public.service';

@Injectable({
  providedIn: 'root'
})
export class CurrencyService {
  private readonly publicService = inject(PublicService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly currency = signal<string>('SAR');

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.refresh();
    }
  }

  refresh(): void {
    this.publicService.getSettings().subscribe({
      next: (settings) => {
        const cur = settings?.find(s => s.key === 'Currency')?.value?.trim();
        if (cur) {
          this.currency.set(cur.toUpperCase());
        }
      }
    });
  }

  setCurrency(code: string): void {
    const clean = (code || '').trim().toUpperCase();
    if (clean) {
      this.currency.set(clean);
    }
  }
}
