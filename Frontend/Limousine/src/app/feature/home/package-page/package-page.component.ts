import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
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
export class PackagePageComponent implements OnChanges {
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
  included: string[] = [];
  notIncluded: string[] = [];
  before: Pair[] = [];
  others: PackageTextBlock[] = [];
  slide = 0;
  private touchX: number | null = null;

  get fr(): boolean { return this.lang === 'fr'; }

  ngOnChanges(changes: import('@angular/core').SimpleChanges): void {
    if (changes['photos']) this.slide = 0;
    if (!changes['blocks']) return;

    this.stops = []; this.included = []; this.notIncluded = []; this.before = []; this.others = [];
    for (const b of this.blocks ?? []) {
      const t = (b.title ?? '').toLowerCase();
      const items = b.items.map(x => x.replace(/^[-•*]\s*/, ''));
      // "not included" must be tested before "included"
      if (/not included|excluded|non[ -]inclus|pas inclus|non compris/.test(t)) this.notIncluded.push(...items);
      else if (/included|inclus|compris/.test(t)) this.included.push(...items);
      else if (/before|avant/.test(t)) this.before.push(...items.map(x => this.pair(x, /\s*:\s+|\s+[-–—]\s+/)));
      else if (/route|stop|itinerary|itinéraire|parcours|arrêt/.test(t)) this.stops.push(...items.map(x => this.pair(x, /\s+[-–—]\s+|\s*:\s+/)));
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
  }

  touchStart(e: TouchEvent): void { this.touchX = e.touches[0].clientX; }

  touchEnd(e: TouchEvent): void {
    if (this.touchX === null) return;
    const dx = e.changedTouches[0].clientX - this.touchX;
    this.touchX = null;
    if (Math.abs(dx) > 40) this.move(dx < 0 ? 1 : -1);
  }
}
