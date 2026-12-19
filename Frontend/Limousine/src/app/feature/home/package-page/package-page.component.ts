import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../reveal.directive';

export interface PackageTextBlock { title?: string; items: string[]; }
interface Pair { name: string; text: string; }
interface RouteGroup { title: string; stops: (Pair & { n: number })[]; }

/** Standard "important information" shown on every package (used when the package content has no "Before you book" section) */
const BEFORE_EN: Pair[] = [
  { name: 'Tour duration', text: 'Includes driving, stops and photos. Extra time beyond the agreed duration may cost more.' },
  { name: 'Admission tickets', text: 'Prices cover the private car and chauffeur only, not tickets to attractions, museums, gardens or paid activities, unless agreed in advance.' },
  { name: 'Seasonal availability', text: 'Some places depend on the season, weather and opening hours, so the route may change on the day.' },
  { name: 'Flexible itinerary', text: 'Stops can be reordered or swapped to suit you, the time and traffic, keeping the agreed duration where possible.' }
];
const BEFORE_FR: Pair[] = [
  { name: 'Durée de la visite', text: 'Comprend les trajets, les arrêts et les photos. Tout temps supplémentaire peut entraîner des frais.' },
  { name: 'Billets d’entrée', text: 'Les tarifs couvrent uniquement la voiture privée et le chauffeur, pas les billets d’entrée ni les activités payantes, sauf accord préalable.' },
  { name: 'Disponibilité saisonnière', text: 'Certains lieux dépendent de la saison, de la météo et des horaires, l’itinéraire peut donc changer le jour même.' },
  { name: 'Itinéraire flexible', text: 'Les arrêts peuvent être réorganisés ou remplacés selon vos envies, le temps et la circulation, en gardant la durée convenue autant que possible.' }
];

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
  /** stops split into themed groups (a line starting with "# " inside the highlights starts a group) */
  groups: RouteGroup[] = [];
  routeNote = '';
  included: string[] = [];
  notIncluded: string[] = [];
  before: Pair[] = [];
  others: PackageTextBlock[] = [];
  slide = 0;
  /** the fixed booking bar (small screens): visible after the hero, hidden once the booking form is on screen */
  barVisible = false;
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

  /** true when the stops come with group titles */
  get hasGroups(): boolean { return this.groups.some(g => !!g.title); }

  /** the "Before you book" items: the package's own section if it has one, otherwise the standard text */
  get beforeItems(): Pair[] { return this.before.length ? this.before : (this.fr ? BEFORE_FR : BEFORE_EN); }

  ngAfterViewInit(): void {
    if (!this.browser) return;
    this.zone.runOutsideAngular(() => {
      this.onScroll = () => {
        if (this.raf) return;
        this.raf = requestAnimationFrame(() => { this.raf = 0; this.updateBar(); this.updateCar(); });
      };
      window.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.onScroll, { passive: true });
      this.updateBar();
      setTimeout(() => this.updateCar(), 300);
    });
  }

  /** the car drives down the road while the visitor scrolls through the stops */
  private updateCar(): void {
    const root = this.host.nativeElement as HTMLElement;
    const road = root.querySelector('.pp-timeline') as HTMLElement | null;
    const car = root.querySelector('.pp-car') as HTMLElement | null;
    if (!road || !car) return;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = road.getBoundingClientRect();
    const p = reduce ? 0 : Math.min(1, Math.max(0, (window.innerHeight * 0.5 - r.top) / Math.max(1, r.height)));
    car.style.transform = `translateY(${Math.round(p * Math.max(0, r.height - car.clientHeight - 6)) + 3}px)`;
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

    this.stops = []; this.groups = []; this.routeNote = ''; this.included = []; this.notIncluded = []; this.before = []; this.others = [];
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
        if (items.length > 1 && !/^#\s/.test(items[0]) && !sep.test(items[0]) && sep.test(items[1])) this.routeNote = items.shift()!;
        let cur: RouteGroup | null = null;
        for (const x of items) {
          const g = /^#\s+(.+)$/.exec(x);
          if (g) { cur = { title: g[1].trim(), stops: [] }; this.groups.push(cur); continue; }
          const p = this.pair(x, sep);
          this.stops.push(p);
          if (!cur) { cur = { title: '', stops: [] }; this.groups.push(cur); }
          cur.stops.push({ ...p, n: this.stops.length });
        }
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
