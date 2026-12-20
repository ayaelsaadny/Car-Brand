import { ChangeDetectionStrategy, Component, DestroyRef, PLATFORM_ID, computed, effect, inject, input, signal } from '@angular/core';
import { DOCUMENT, NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';
import { LanguageService } from '../../core/services/language.service';
import { ViewName, linkFor } from '../../core/routing/page-routes';

export type HelpCategory = 'booking' | 'airport' | 'pricing' | 'services';

interface FaqDef { id: string; cat: HelpCategory; }

/**
 * The questions. Their TEXTS live in en.json / fr.json under  help.faq.<id>.q  and  help.faq.<id>.a
 * To add a question: add a line here + its q / a in both json files.
 */
const FAQS: FaqDef[] = [
  // booking
  { id: 'b1', cat: 'booking' },
  { id: 'b2', cat: 'booking' },
  { id: 'b7', cat: 'booking' },
  { id: 'b3', cat: 'booking' },
  { id: 'b4', cat: 'booking' },
  // airport
  { id: 'a1', cat: 'airport' },
  { id: 'a2', cat: 'airport' },
  { id: 'a3', cat: 'airport' },
  { id: 'a4', cat: 'airport' },
  { id: 'a5', cat: 'airport' },
  // pricing
  { id: 'p2', cat: 'pricing' },
  { id: 'p1', cat: 'pricing' },
  { id: 'p3', cat: 'pricing' },
  { id: 'p4', cat: 'pricing' },
  { id: 'p5', cat: 'pricing' },
  // services
  { id: 's1', cat: 'services' },
  { id: 's2', cat: 'services' },
  { id: 's3', cat: 'services' }
];

export const HELP_CATEGORIES: HelpCategory[] = ['booking', 'airport', 'pricing', 'services'];

/**
 * WhatsApp buttons shown under an answer: question id -> keys of help.cta.<key>.label / .message
 */
const FAQ_CTAS: Record<string, string[]> = {
  b3: ['change', 'cancel'],
  a1: ['delay']
};

/** Quick cards above the tabs. Texts: help.quick.<id>.title / .text / .message */
interface QuickDef { id: 'delayed' | 'change' | 'pay' | 'talk'; action: 'faq' | 'whatsapp' | 'link'; tab?: HelpCategory; target?: string; }
const QUICK: QuickDef[] = [
  { id: 'delayed', action: 'faq', tab: 'airport', target: 'a1' },
  { id: 'change', action: 'whatsapp' },
  { id: 'pay', action: 'link' },
  { id: 'talk', action: 'whatsapp' }
];

/** Trust strip. Texts: help.trust.<id> */
const TRUST = ['support', 'flight', 'chauffeurs'];

const FB_KEY = 'oudy_help_feedback';

/** lower case + no accents, so "Montreal" finds "Montréal" */
const norm = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

@Component({
  selector: 'app-help',
  standalone: true,
  imports: [TranslocoPipe, RouterLink, NgTemplateOutlet],
  templateUrl: './help.component.html',
  styleUrl: './help.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HelpComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly seo = inject(SeoService);
  private readonly langService = inject(LanguageService);

  /** Router link (array) for a page in the current language, e.g. link('terms') */
  link(v: ViewName): string[] { return linkFor(v, this.langService.currentLang()); }

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  /** Passed from the home component: contact.whatsappUrl / contact.email */
  readonly whatsappUrl = input<string>('');
  readonly email = input<string>('');
  readonly billingLink = input<string[] | null>(null);

  readonly categories = HELP_CATEGORIES;
  readonly quick = QUICK;
  readonly trust = TRUST;
  readonly tab = signal<HelpCategory>('booking');
  readonly query = signal('');
  readonly openId = signal<string | null>(null);

  /** "Was this helpful?" votes, kept in this browser only: { questionId: 'yes' | 'no' } */
  readonly feedback = signal<Record<string, 'yes' | 'no'>>({});

  /** All the "help" texts of the current language (emits again when the language changes) */
  private readonly texts = toSignal(this.transloco.selectTranslateObject('help'), { initialValue: null });

  readonly searching = computed(() => this.query().trim().length > 0);

  /** The questions to show: the current tab, or every tab while the person is searching */
  readonly items = computed(() => {
    const t = this.texts() as any;
    if (!t?.faq) return [];
    const q = norm(this.query().trim());
    return FAQS
      .filter(f => (q ? true : f.cat === this.tab()))
      .map(f => ({
        id: f.id,
        cat: f.cat,
        q: String(t.faq[f.id]?.q ?? ''),
        a: String(t.faq[f.id]?.a ?? ''),
        ctas: FAQ_CTAS[f.id] ?? []
      }))
      .filter(i => i.q && (!q || norm(i.q + ' ' + i.a).includes(q)));
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      try {
        const raw = localStorage.getItem(FB_KEY);
        if (raw) this.feedback.set(JSON.parse(raw));
      } catch { /* storage blocked: votes just won't be remembered */ }
    }

    // FAQ structured data (JSON-LD), rebuilt when the language changes
    effect(() => {
      const t = this.texts() as any;
      if (!t?.faq) return;
      const list = FAQS
        .map(f => ({ q: String(t.faq[f.id]?.q ?? ''), a: String(t.faq[f.id]?.a ?? '') }))
        .filter(i => i.q && i.a);
      this.seo.setFaqSchema(list);
    });
    inject(DestroyRef).onDestroy(() => this.seo.clearFaqSchema());
  }

  /** wa.me link with a ready-made message (works whether the base url already has "?" or not) */
  waLink(message: string): string | null {
    const base = this.whatsappUrl();
    if (!base) return null;
    return base + (base.includes('?') ? '&' : '?') + 'text=' + encodeURIComponent(message);
  }

  /** Open a tab + one question and scroll to it (used by the quick cards) */
  openQuestion(cat: HelpCategory, id: string): void {
    this.query.set('');
    this.tab.set(cat);
    this.openId.set(id);
    if (!isPlatformBrowser(this.platformId)) return;
    setTimeout(() => {
      this.document.getElementById('faq-q-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  vote(id: string, value: 'yes' | 'no'): void {
    this.feedback.update(cur => ({ ...cur, [id]: value }));
    if (!isPlatformBrowser(this.platformId)) return;
    try { localStorage.setItem(FB_KEY, JSON.stringify(this.feedback())); } catch { /* ignore */ }
  }

  onSearch(value: string): void {
    this.query.set(value);
    this.openId.set(null);
  }

  clearSearch(): void {
    this.onSearch('');
  }

  selectTab(cat: HelpCategory): void {
    this.query.set('');
    this.tab.set(cat);
    this.openId.set(null);
  }

  /** Arrow keys / Home / End move between the tabs (keyboard accessibility) */
  onTabKey(ev: KeyboardEvent, index: number): void {
    const last = this.categories.length - 1;
    let next = -1;
    if (ev.key === 'ArrowRight') next = index === last ? 0 : index + 1;
    else if (ev.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = last;
    if (next < 0) return;
    ev.preventDefault();
    this.selectTab(this.categories[next]);
    (ev.currentTarget as HTMLElement).parentElement
      ?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  }

  toggle(id: string): void {
    this.openId.update(cur => (cur === id ? null : id));
  }
}