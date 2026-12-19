import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../reveal.directive';

export interface PackageTextBlock { title?: string; items: string[]; }
interface Pair { name: string; text: string; }
interface RouteGroup { title: string; stops: (Pair & { n: number })[]; }

/** Standard "important information" shown on every package (used when the package content has no "Before you book" section) */
const BEFORE_EN: Pair[] = [
  { name: 'Tour duration', text: 'Covers the total experience time, including transfers, stops and photos. Extra time beyond the agreed duration may cost more.' },
  { name: 'Admission tickets', text: 'Prices cover the private car and chauffeur only, not tickets to attractions, museums, gardens or paid activities, unless agreed in advance.' },
  { name: 'Seasonal availability', text: 'Some places may be closed or have limited hours at certain times of year, so the route may be adjusted on the day.' },
  { name: 'Flexible itinerary', text: 'Stops can be reordered or replaced to suit your wishes, time, traffic and weather, keeping the agreed duration where possible.' }
];
const BEFORE_FR: Pair[] = [
  { name: 'Durée de la visite', text: 'Comprend le temps total de l’expérience : trajets, arrêts et photos. Tout temps supplémentaire au-delà de la durée convenue peut entraîner des frais.' },
  { name: 'Billets d’entrée', text: 'Les prix couvrent uniquement la voiture privée et le chauffeur, pas les billets d’entrée aux sites, musées ou jardins ni les activités payantes, sauf accord préalable.' },
  { name: 'Disponibilité saisonnière', text: 'Certains lieux peuvent être fermés ou avoir des horaires limités à certaines périodes de l’année ; l’itinéraire peut donc être ajusté le jour même.' },
  { name: 'Itinéraire flexible', text: 'Les arrêts peuvent être réorganisés ou remplacés selon vos souhaits, le temps, la circulation et la météo, en gardant la durée convenue autant que possible.' }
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
  private until = 0;
  private running = false;
  private readonly onTransition = (e: Event) => { if ((e as TransitionEvent).propertyName === 'grid-template-rows') this.kick(); };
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
      // a card finished opening/closing: the layout moved, check the pins again
      this.host.nativeElement.addEventListener('transitionend', this.onScroll);
      this.host.nativeElement.addEventListener('transitionrun', this.onTransition);
      this.updateBar();
      setTimeout(() => this.updateCar(), 300);
      setTimeout(() => this.updateCar(), 1200);
    });
  }

  /** centre of an element inside the road box, from the layout (not from transforms), so the reveal animation doesn't move it */
  private centre(el: HTMLElement, root: HTMLElement): { x: number; y: number } {
    let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
    let n: HTMLElement | null = el;
    while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null; }
    return { x, y };
  }

  /** the soft road + the car. The road is drawn from pin to pin (the 4 big pins sit on both sides of it, alternating), the car stays level
   *  with the middle of the screen while the visitor scrolls, and a pin turns red as soon as the car reaches it and the stop the car is at shows its text
   *  (it closes again when the car moves on, and everything resets when scrolling back up) */
  private updateCar(): void {
    const root = this.host.nativeElement as HTMLElement;
    const road = root.querySelector('.pp-timeline') as HTMLElement | null;
    const car = root.querySelector('.pp-car') as HTMLElement | null;
    const svg = road?.querySelector('.pp-road') as SVGSVGElement | null;
    const bed = road?.querySelector('.pp-road-bed') as SVGPathElement | null;
    const dash = road?.querySelector('.pp-road-dash') as SVGPathElement | null;
    const done = road?.querySelector('.pp-road-done') as SVGPathElement | null;
    const clip = road?.querySelector('.pp-road-clip') as SVGRectElement | null;
    if (!road || !car || !svg || !bed || !dash || !done || !clip) return;
    const groups = Array.from(road.querySelectorAll<HTMLElement>('.pp-tl-group'));
    if (!groups.length) return;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mob = typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches;
    const amp = mob ? 9 : 0; // on small screens the road bows a little from pin to pin

    // 1) the road: starts at the top above the first pin and goes from pin to pin (soft S-curves), then straight down to the end
    const W = road.offsetWidth, H = road.offsetHeight;
    svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H)); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const pins = groups.map(g => this.centre(g.querySelector('.pp-pin.big') as HTMLElement, road));
    const f = (n: number) => Math.round(n * 10) / 10;
    let d = `M ${f(pins[0].x)} 0 L ${f(pins[0].x)} ${f(pins[0].y)}`;
    for (let i = 0; i < pins.length - 1; i++) {
      const p = pins[i], q = pins[i + 1], dy = Math.max(40, q.y - p.y), s = i % 2 ? -amp : amp;
      d += ` C ${f(p.x + s)} ${f(p.y + dy * 0.5)} ${f(q.x + s)} ${f(q.y - dy * 0.5)} ${f(q.x)} ${f(q.y)}`;
    }
    const last = pins[pins.length - 1];
    d += ` L ${f(last.x)} ${f(Math.max(last.y + 60, H - 8))}`;
    bed.setAttribute('d', d); dash.setAttribute('d', d); done.setAttribute('d', d);

    // 2) the car: the point of the road that is level with the middle of the screen
    const r = road.getBoundingClientRect();
    const total = bed.getTotalLength();
    const target = Math.max(26, window.innerHeight * 0.55 - r.top);
    let lo = 0, hi = total;
    for (let k = 0; k < 26; k++) { const mid = (lo + hi) / 2; if (bed.getPointAtLength(mid).y < target) lo = mid; else hi = mid; }
    const s = reduce ? 0 : lo;
    const pt = bed.getPointAtLength(s);
    const a = bed.getPointAtLength(Math.max(0, s - 4)), b = bed.getPointAtLength(Math.min(total, s + 4));
    const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    const atEnd = !reduce && s >= total - 2;
    const carY = reduce ? 0 : pt.y;

    // 3) pins: red once the car is level with them
    const marks = Array.from(road.querySelectorAll<HTMLElement>('.pp-tl-head, .pp-tl-stops li'));
    const reached = marks.map(m => {
      const pin = m.querySelector('.pp-pin') as HTMLElement | null;
      return !!pin && (reduce || atEnd || this.centre(pin, road).y <= carY);
    });
    clip.setAttribute('height', String(f(reduce ? H : pt.y)));
    car.style.transform = `translate(${f(pt.x - 13)}px, ${f(pt.y - 23.5)}px) rotate(${f(ang - 90)}deg)`;
    // the stop the car is at (the last reached one) shows its text; the ones it already passed close again (with reduced motion all stay open)
    let cur = -1;
    marks.forEach((m, i) => { if (reached[i] && m.tagName === 'LI') cur = i; });
    marks.forEach((m, i) => {
      m.classList.toggle('reached', reached[i]);
      if (m.tagName === 'LI') m.classList.toggle('current', reduce ? reached[i] : i === cur);
    });
  }

  /** keep updating for a moment (a stop is opening or closing, so the layout is moving and the road has to follow) */
  private kick(): void {
    this.until = performance.now() + 700;
    if (this.running) return;
    this.running = true;
    const tick = () => { this.updateCar(); if (performance.now() < this.until) requestAnimationFrame(tick); else this.running = false; };
    requestAnimationFrame(tick);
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
    if (this.onScroll) { window.removeEventListener('scroll', this.onScroll); window.removeEventListener('resize', this.onScroll); this.host.nativeElement.removeEventListener('transitionend', this.onScroll); this.host.nativeElement.removeEventListener('transitionrun', this.onTransition); }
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
