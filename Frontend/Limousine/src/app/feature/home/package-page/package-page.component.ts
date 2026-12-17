import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';

export interface PackageTextBlock { title?: string; items: string[]; }
interface Pair { name: string; text: string; }

/** The top part and the text of a package page (/{lang}/package/{id}). The booking form stays in HomeComponent. */
@Component({
  selector: 'app-package-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './package-page.component.html',
  styleUrls: ['./package-page.component.css']
})
export class PackagePageComponent implements OnChanges, OnDestroy {
  @Input() title = '';
  @Input() serviceTitle = '';
  @Input() duration = '';
  @Input() intro = '';
  @Input() photos: string[] = [];
  @Input() blocks: PackageTextBlock[] = [];
  @Input() buttonText = '';
  @Input() backLabel = '';
  @Input() backLink: string | any[] | null = null;
  @Input() lang = 'en';
  @Output() book = new EventEmitter<Event>();

  stops: Pair[] = [];
  routeNote = '';
  included: string[] = [];
  notIncluded: string[] = [];
  before: Pair[] = [];
  others: PackageTextBlock[] = [];
  slide = 0;
  private touchX: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private paused = false;
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  /** seconds between two photos */
  @Input() autoplaySeconds = 4;

  get fr(): boolean { return this.lang === 'fr'; }

  ngOnChanges(changes: import('@angular/core').SimpleChanges): void {
    if (changes['photos']) { this.slide = 0; this.startTimer(); }
    if (!changes['blocks']) return;

    this.stops = []; this.routeNote = ''; this.included = []; this.notIncluded = []; this.before = []; this.others = [];
    for (const b of this.blocks ?? []) {
      const t = (b.title ?? '').toLowerCase();
      const items = b.items.map(x => x.replace(/^[-•*]\s*/, ''));
      // "not included" must be tested before "included"
      if (/not included|excluded|non[ -]inclus|pas inclus|non compris/.test(t)) this.notIncluded.push(...items);
      else if (/included|inclus|compris/.test(t)) this.included.push(...items);
      else if (/before|avant/.test(t)) this.before.push(...items.map(x => this.pair(x, /\s*:\s+|\s+[-–—]\s+/)));
      else if (/about|à propos|overview|aperçu/.test(t)) this.routeNote = [this.routeNote, ...items].filter(x => !!x).join(' ');
      else if (/route|stop|itinerary|highlight|itinéraire|parcours|arrêt|points? forts|incontournables/.test(t)) {
        const sep = /\s+[-–—]\s+|\s*:\s+/;
        // a first line without " - " (when the next lines have it) is the sentence under the heading
        if (items.length > 1 && !sep.test(items[0]) && sep.test(items[1])) this.routeNote = items.shift()!;
        this.stops.push(...items.map(x => this.pair(x, sep)));
      }
      else this.others.push({ title: b.title, items });
    }
  }

  private pair(line: string, separator: RegExp): Pair {
    const m = separator.exec(line);
    return m ? { name: line.slice(0, m.index), text: line.slice(m.index + m[0].length) } : { name: line, text: '' };
  }

  move(step: number): void {
    const n = this.photos.length;
    if (n) this.slide = (this.slide + step + n) % n;
    this.startTimer();
  }

  goTo(i: number): void { this.slide = i; this.startTimer(); }

  pause(on: boolean): void { this.paused = on; }

  private startTimer(): void {
    this.stopTimer();
    if (!this.browser || this.photos.length < 2 || this.autoplaySeconds <= 0) return;
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.timer = setInterval(() => {
      if (this.paused || document.hidden) return;
      this.slide = (this.slide + 1) % this.photos.length;
    }, this.autoplaySeconds * 1000);
  }

  private stopTimer(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  ngOnDestroy(): void { this.stopTimer(); }

  touchStart(e: TouchEvent): void { this.touchX = e.touches[0].clientX; this.paused = true; }

  touchEnd(e: TouchEvent): void {
    this.paused = false;
    if (this.touchX === null) return;
    const dx = e.changedTouches[0].clientX - this.touchX;
    this.touchX = null;
    if (Math.abs(dx) > 40) this.move(dx < 0 ? 1 : -1);
  }
}
