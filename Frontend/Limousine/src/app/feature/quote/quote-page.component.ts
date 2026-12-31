import { Component, ChangeDetectionStrategy, PLATFORM_ID, inject, signal, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { BookingsService } from '../../core/services/bookings.service';
import { LanguageService } from '../../core/services/language.service';
import { PublicQuote } from '../../core/interfaces/api.models';
import { SocialLinksComponent } from '../../shared/components/social-links/social-links.component';

type PageState = 'loading' | 'invalid' | 'ready' | 'expired' | 'closed' | 'confirmed' | 'error';

const TEXTS = {
  en: {
    title: 'Your quote',
    ref: 'Reference',
    service: 'Service',
    pickup: 'Pickup',
    dropoff: 'Drop-off',
    when: 'Date & time',
    pax: 'Passengers',
    price: 'Total price',
    confirm: 'Confirm my booking',
    confirming: 'Confirming...',
    note: 'Your booking is only confirmed after you press the button.',
    valid: 'This link is valid until',
    loading: 'Loading your quote...',
    invalid: 'This link is not valid. Please contact us and we will send you a new one.',
    expired: 'This quote has expired. Please contact us and we will gladly send you a new one.',
    closed: 'This booking is no longer open for confirmation. Please contact us if you need help.',
    confirmedTitle: 'Booking confirmed',
    confirmedText: 'Thank you! Your booking is confirmed and our team has been notified. We will be in touch with the final details.',
    error: 'Something went wrong. Please try again in a moment.'
  },
  fr: {
    title: 'Votre prix',
    ref: 'R\u00e9f\u00e9rence',
    service: 'Service',
    pickup: 'D\u00e9part',
    dropoff: 'Destination',
    when: 'Date et heure',
    pax: 'Passagers',
    price: 'Prix total',
    confirm: 'Confirmer ma r\u00e9servation',
    confirming: 'Confirmation...',
    note: 'Votre r\u00e9servation n\u2019est confirm\u00e9e qu\u2019apr\u00e8s avoir cliqu\u00e9 sur le bouton.',
    valid: 'Ce lien est valable jusqu\u2019au',
    loading: 'Chargement de votre prix...',
    invalid: 'Ce lien n\u2019est pas valide. Contactez-nous et nous vous en enverrons un nouveau.',
    expired: 'Ce prix a expir\u00e9. Contactez-nous, nous vous enverrons volontiers un nouveau prix.',
    closed: 'Cette r\u00e9servation n\u2019est plus ouverte \u00e0 la confirmation. Contactez-nous si besoin.',
    confirmedTitle: 'R\u00e9servation confirm\u00e9e',
    confirmedText: 'Merci ! Votre r\u00e9servation est confirm\u00e9e et notre \u00e9quipe a \u00e9t\u00e9 pr\u00e9venue. Nous vous contacterons pour les derniers d\u00e9tails.',
    error: 'Une erreur est survenue. Veuillez r\u00e9essayer dans un instant.'
  }
};

@Component({
  selector: 'app-quote-page',
  standalone: true,
  imports: [SocialLinksComponent, CommonModule, DecimalPipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="q-wrap">
      <article class="q-card">
        <header class="q-head">
          <img class="q-logo" src="/assets/logo/logo-gold.png" alt="OUDY" />
        </header>

        <div class="q-body">
          @switch (state()) {
            @case ('loading') {
              <div class="q-state" role="status" aria-live="polite">
                <span class="q-spinner" aria-hidden="true"></span>
                <p class="q-msg">{{ t.loading }}</p>
              </div>
            }
            @case ('invalid') {
              <div class="q-state">
                <span class="q-badge q-badge--warn" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="13"/><line x1="12" y1="16.5" x2="12.01" y2="16.5"/></svg>
                </span>
                <p class="q-msg">{{ t.invalid }}</p>
              </div>
            }
            @case ('expired') {
              <div class="q-state">
                <span class="q-badge q-badge--warn" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                </span>
                <p class="q-msg">{{ t.expired }}</p>
              </div>
            }
            @case ('closed') {
              <div class="q-state">
                <span class="q-badge q-badge--warn" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="13"/><line x1="12" y1="16.5" x2="12.01" y2="16.5"/></svg>
                </span>
                <p class="q-msg">{{ t.closed }}</p>
              </div>
            }
            @case ('error') {
              <div class="q-state">
                <span class="q-badge q-badge--warn" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="13"/><line x1="12" y1="16.5" x2="12.01" y2="16.5"/></svg>
                </span>
                <p class="q-msg">{{ t.error }}</p>
              </div>
            }
            @case ('confirmed') {
              <div class="q-state">
                <span class="q-badge q-badge--ok q-pop" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
                <h1 class="q-title">{{ t.confirmedTitle }}</h1>
                @if (quote(); as q) {
                  <span class="q-ref">{{ t.ref }} &middot; {{ q.bookingReference }}</span>
                }
                <p class="q-msg">{{ t.confirmedText }}</p>
              </div>
            }
            @case ('ready') {
              @if (quote(); as q) {
                <div class="q-intro">
                  <h1 class="q-title">{{ t.title }}</h1>
                  <span class="q-ref">{{ t.ref }} &middot; {{ q.bookingReference }}</span>
                </div>

                @if (q.price) {
                  <section class="q-price" [attr.aria-label]="t.price">
                    <span class="q-price-label">{{ t.price }}</span>
                    <strong class="q-price-value">
                      {{ q.price | number:'1.0-2' }}<span class="q-price-cur">{{ q.currency }}</span>
                    </strong>
                  </section>
                }

                <section class="q-route">
                  <div class="q-stop">
                    <span class="q-dot q-dot--from" aria-hidden="true"></span>
                    <div class="q-stop-text">
                      <small>{{ t.pickup }}</small>
                      <strong>{{ q.pickupLocation }}</strong>
                    </div>
                  </div>
                  @if (q.dropoffLocation) {
                    <div class="q-stop">
                      <span class="q-dot q-dot--to" aria-hidden="true"></span>
                      <div class="q-stop-text">
                        <small>{{ t.dropoff }}</small>
                        <strong>{{ q.dropoffLocation }}</strong>
                      </div>
                    </div>
                  }
                </section>

                <dl class="q-meta">
                  <div class="q-meta-item q-meta-item--wide">
                    <dt>{{ t.service }}</dt>
                    <dd>{{ q.serviceName }}@if (q.packageName) { &middot; {{ q.packageName }} }</dd>
                  </div>
                  <div class="q-meta-item">
                    <dt>{{ t.when }}</dt>
                    <dd>
                      {{ q.pickupDateTime | date:'EEE, MMM d, y' }}
                      <span class="q-sub">{{ q.pickupDateTime | date:'shortTime' }}</span>
                    </dd>
                  </div>
                  <div class="q-meta-item">
                    <dt>{{ t.pax }}</dt>
                    <dd>{{ q.numberOfPassengers }}</dd>
                  </div>
                </dl>

                <button type="button" class="q-btn" [disabled]="busy()" (click)="confirm()">
                  @if (!busy()) {
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                  } @else {
                    <span class="q-spinner q-spinner--sm" aria-hidden="true"></span>
                  }
                  <span>{{ busy() ? t.confirming : t.confirm }}</span>
                </button>

                @if (actionError()) { <p class="q-err" role="alert">{{ actionError() }}</p> }

                <div class="q-notes">
                  <p>{{ t.note }}</p>
                  @if (q.expiresAt) { <p>{{ t.valid }} {{ q.expiresAt | date:'mediumDate' }}</p> }
                </div>
              }
            }
          }
        </div>
      </article>
      <app-social-links style="--social-align: center; --social-gap: 20px" />
    </main>
  `,
  styles: [`
    :host { display: block; }

    .q-wrap {
      min-height: 100vh;
      min-height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 32px 16px;
      background:
        radial-gradient(900px 420px at 50% -120px, rgba(201,165,92,.16), transparent 70%),
        #f4f6fa;
    }

    .q-card {
      width: 100%;
      max-width: 540px;
      background: #fff;
      border: 1px solid #e3e8f0;
      border-radius: 22px;
      overflow: hidden;
      color: #0a1633;
      box-shadow: 0 24px 60px rgba(10,22,51,.12), 0 2px 6px rgba(10,22,51,.05);
      animation: q-rise .5s cubic-bezier(.2,.7,.2,1) both;
    }

    /* ---------- brand header ---------- */
    .q-head {
      position: relative;
      padding: 30px 24px 26px;
      text-align: center;
      background: linear-gradient(135deg, #0a1633 0%, #14284f 100%);
    }
    .q-head::after {
      content: "";
      position: absolute;
      left: 0; right: 0; bottom: 0;
      height: 3px;
      background: linear-gradient(90deg, transparent, #c9a55c 20%, #e6cd96 50%, #c9a55c 80%, transparent);
    }
    .q-logo {
      display: block;
      margin: 0 auto;
      height: 52px;
      width: auto;
      max-width: 72%;
      object-fit: contain;
    }

    .q-body { padding: 28px 28px 30px; }

    /* ---------- title ---------- */
    .q-intro { text-align: center; margin-bottom: 20px; }
    .q-title { margin: 0 0 10px; font-size: 1.5rem; line-height: 1.2; text-align: center; }
    .q-ref {
      display: inline-block;
      padding: 5px 12px;
      border-radius: 999px;
      background: #f1f4f9;
      color: #46526b;
      font-size: .78rem;
      font-weight: 600;
      letter-spacing: .4px;
    }

    /* ---------- price ---------- */
    .q-price {
      text-align: center;
      padding: 20px 16px 22px;
      margin-bottom: 22px;
      border-radius: 16px;
      background: linear-gradient(180deg, #f8f9fc, #f1f4f9);
      border: 1px solid #e8ecf3;
    }
    .q-price-label {
      display: block;
      font-size: .72rem;
      letter-spacing: 2.4px;
      text-transform: uppercase;
      color: #5c677d;
      margin-bottom: 6px;
    }
    .q-price-value { font-size: 2.6rem; line-height: 1.1; color: #0a1633; font-weight: 800; }
    .q-price-cur { margin-inline-start: 8px; font-size: 1.05rem; font-weight: 700; color: #b8923f; letter-spacing: 1px; }

    /* ---------- route ---------- */
    .q-route { margin: 0 0 18px; }
    .q-stop { position: relative; display: flex; gap: 14px; padding-bottom: 16px; }
    .q-stop:last-child { padding-bottom: 0; }
    .q-stop:not(:last-child)::before {
      content: "";
      position: absolute;
      inset-inline-start: 6px;
      top: 18px;
      bottom: 2px;
      border-inline-start: 2px dashed #d3dae6;
    }
    .q-dot { box-sizing: border-box; flex: 0 0 14px; width: 14px; height: 14px; margin-top: 3px; border-radius: 50%; }
    .q-dot--from { border: 3px solid #0a1633; background: #fff; }
    .q-dot--to { background: var(--c-red, #92701F); box-shadow: 0 0 0 4px rgba(146, 112, 31,.12); }
    .q-stop-text small { display: block; font-size: .72rem; letter-spacing: 1.4px; text-transform: uppercase; color: #6b7690; margin-bottom: 2px; }
    .q-stop-text strong { display: block; font-size: 1rem; font-weight: 600; word-break: break-word; }

    /* ---------- meta ---------- */
    .q-meta {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: 0 0 24px;
    }
    .q-meta-item { padding: 12px 14px; border: 1px solid #e8ecf3; border-radius: 12px; }
    .q-meta-item--wide { grid-column: 1 / -1; }
    .q-meta dt { font-size: .7rem; letter-spacing: 1.4px; text-transform: uppercase; color: #6b7690; margin-bottom: 3px; }
    .q-meta dd { margin: 0; font-weight: 600; word-break: break-word; }
    .q-sub { display: block; font-weight: 500; color: #5c677d; font-size: .88rem; margin-top: 1px; }

    /* ---------- button ---------- */
    .q-btn {
      width: 100%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 16px;
      border: 0;
      border-radius: 12px;
      background: var(--c-red, #92701F);
      color: #fff;
      font-size: 1.02rem;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 10px 22px rgba(146, 112, 31,.28);
      transition: transform .15s ease, box-shadow .15s ease, filter .15s ease;
    }
    .q-btn svg { width: 20px; height: 20px; }
    .q-btn:hover:not(:disabled) { transform: translateY(-1px); filter: brightness(1.06); box-shadow: 0 14px 26px rgba(146, 112, 31,.34); }
    .q-btn:active:not(:disabled) { transform: translateY(0); }
    .q-btn:focus-visible { outline: 3px solid rgba(201,165,92,.7); outline-offset: 3px; }
    .q-btn:disabled { opacity: .65; cursor: default; }

    .q-err { color: #92701F; text-align: center; margin: 14px 0 0; font-size: .9rem; }

    .q-notes { margin-top: 16px; text-align: center; }
    .q-notes p { font-size: .78rem; color: #5c677d; margin: 6px 0 0; line-height: 1.5; }

    /* ---------- message states ---------- */
    .q-state { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 10px 0 4px; }
    .q-state .q-title { margin-top: 18px; }
    .q-state .q-ref { margin-bottom: 4px; }
    .q-msg { line-height: 1.7; margin: 10px 0 0; color: #46526b; max-width: 400px; }
    .q-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 68px;
      height: 68px;
      border-radius: 50%;
    }
    .q-badge svg { width: 32px; height: 32px; }
    .q-badge--ok { background: #e3f6ea; color: #14683a; box-shadow: 0 0 0 8px rgba(20,104,58,.08); }
    .q-badge--warn { background: #fdf1dc; color: #9a6a12; box-shadow: 0 0 0 8px rgba(154,106,18,.08); }

    /* ---------- spinner + motion ---------- */
    .q-spinner {
      width: 34px; height: 34px;
      border: 3px solid #e3e8f0;
      border-top-color: #c9a55c;
      border-radius: 50%;
      animation: q-spin .8s linear infinite;
    }
    .q-spinner--sm { width: 18px; height: 18px; border-width: 2px; border-color: rgba(255,255,255,.35); border-top-color: #fff; }
    .q-pop { animation: q-pop .5s cubic-bezier(.2,1.4,.4,1) both; }

    @keyframes q-spin { to { transform: rotate(360deg); } }
    @keyframes q-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
    @keyframes q-pop { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: scale(1); } }

    @media (prefers-reduced-motion: reduce) {
      .q-card, .q-pop, .q-btn { animation: none; transition: none; }
    }

    @media (max-width: 440px) {
      .q-body { padding: 22px 18px 24px; }
      .q-price-value { font-size: 2.2rem; }
      .q-meta { grid-template-columns: 1fr; }
      .q-logo { height: 44px; }
    }
  `]
})
export class QuotePageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly bookings = inject(BookingsService);
  private readonly lang = inject(LanguageService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly state = signal<PageState>('loading');
  readonly quote = signal<PublicQuote | null>(null);
  readonly busy = signal<boolean>(false);
  readonly actionError = signal<string | null>(null);

  private token = '';

  get t() {
    return this.lang.currentLang() === 'fr' ? TEXTS.fr : TEXTS.en;
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.token = (this.route.snapshot.queryParamMap.get('token') || '').trim();
    if (!this.token) {
      this.state.set('invalid');
      return;
    }
    this.bookings.getQuote(this.token).subscribe({
      next: (res) => this.apply(res.data),
      error: (err) => this.state.set(err?.status === 404 ? 'invalid' : 'error')
    });
  }

  confirm(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set(null);
    this.bookings.confirmQuote(this.token).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.apply(res.data);
      },
      error: (err) => {
        this.busy.set(false);
        if (err?.status === 404) {
          this.state.set('invalid');
        } else {
          this.actionError.set(err?.error?.message || this.t.error);
        }
      }
    });
  }

  private apply(q: PublicQuote | undefined): void {
    if (!q) {
      this.state.set('invalid');
      return;
    }
    this.quote.set(q);
    const map: Record<string, PageState> = {
      ready: 'ready', expired: 'expired', confirmed: 'confirmed', closed: 'closed'
    };
    this.state.set(map[q.state] ?? 'error');
  }
}
