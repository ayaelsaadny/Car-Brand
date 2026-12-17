import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../reveal.directive';

export interface PackageTextBlock { title?: string; items: string[]; }
interface Pair { name: string; text: string; }

/** The top part and the text of a package page (/{lang}/package/{id}). The booking form stays in HomeComponent. */
@Component({
  selector: 'app-package-page',
  standalone: true,
  imports: [CommonModule, RouterLink, RevealDirective],
  templateUrl: './package-page.component.html',
  styleUrls: ['./package-page.component.css']
})
export class PackagePageComponent implements OnChanges, AfterViewInit, OnDestroy {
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
  /** the fixed booking bar (small screens): visible after the hero, hidden once the booking form is on screen */
  barVisible = false;
  readonly howSteps = [
    { en: ['Send your request', 'Choose the date, time and number of passengers in the form below.'], fr: ['Envoyez votre demande', 'Choisissez la date, l’heure et le nombre de passagers dans le formulaire ci-dessous.'] },
    { en: ['Get your confirmation', 'We check availability and confirm your booking with you.'], fr: ['Recevez la confirmation', 'Nous vérifions la disponibilité et confirmons votre réservation avec vous.'] },
    { en: ['Enjoy your tour', 'Your private chauffeur meets you at the agreed pick-up point.'], fr: ['Profitez de votre visite', 'Votre chauffeur privé vous retrouve au point de prise en charge convenu.'] }
  ];
  private readonly host = inject(ElementRef) as ElementRef<HTMLElement>;
  private readonly zone = inject(NgZone);
  private readonly cdr = inject(ChangeDetectorRef);
  private onScroll: (() => void) | null = null;
  private raf = 0;
  private touchX: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private paused = false;
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  /** seconds between two photos */
  @Input() autoplaySeconds = 4;

  get fr(): boolean { return this.lang === 'fr'; }

  ngAfterViewInit(): void {
    if (!this.browser) return;
    this.zone.runOutsideAngular(() => {
      this.onScroll = () => {
        if (this.raf) return;
        this.raf = requestAnimationFrame(() => { this.raf = 0; this.updateBar(); });
      };
      window.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.onScroll, { passive: true });
      this.updateBar();
    });
  }

  private updateBar(): void {
    const hero = (this.host.nativeElement as HTMLElement).querySelector('.pp-hero');
    const form = document.getElementById('booking');
    const pastHero = !!hero && hero.getBoundingClientRect().bottom < 0;
    let formOnScreen = false;
    if (form) { const r = form.getBoundingClientRect(); formOnScreen = r.top < window.innerHeight * 0.8 && r.bottom > 0; }
    const show = pastHero && !formOnScreen;
    if (show !== this.barVisible) { this.barVisible = show; this.zone.run(() => this.cdr.markForCheck()); }
  }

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
    if (n) this.setSlide((this.slide + step + n) % n);
    this.startTimer();
  }

  goTo(i: number): void { this.setSlide(i); this.startTimer(); }

  private setSlide(i: number): void {
    this.slide = i;
    if (!this.browser) return;
    // after the view updates, scroll only the thumbnail strip (not the page) so the active thumbnail is visible
    setTimeout(() => {
      const strip = (this.host.nativeElement as HTMLElement).querySelector('.pp-thumbs') as HTMLElement | null;
      const btn = strip?.children[i] as HTMLElement | undefined;
      if (strip && btn) strip.scrollTo({ left: btn.offsetLeft - (strip.clientWidth - btn.clientWidth) / 2, behavior: 'smooth' });
    });
  }

  pause(on: boolean): void { this.paused = on; }

  private startTimer(): void {
    this.stopTimer();
    if (!this.browser || this.photos.length < 2 || this.autoplaySeconds <= 0) return;
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.timer = setInterval(() => {
      if (this.paused || document.hidden) return;
      this.setSlide((this.slide + 1) % this.photos.length);
    }, this.autoplaySeconds * 1000);
  }

  private stopTimer(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  ngOnDestroy(): void {
    this.stopTimer();
    if (this.onScroll) { window.removeEventListener('scroll', this.onScroll); window.removeEventListener('resize', this.onScroll); }
    if (this.raf) cancelAnimationFrame(this.raf);
  }

  touchStart(e: TouchEvent): void { this.touchX = e.touches[0].clientX; this.paused = true; }

  touchEnd(e: TouchEvent): void {
    this.paused = false;
    if (this.touchX === null) return;
    const dx = e.changedTouches[0].clientX - this.touchX;
    this.touchX = null;
    if (Math.abs(dx) > 40) this.move(dx < 0 ? 1 : -1);
  }
}
