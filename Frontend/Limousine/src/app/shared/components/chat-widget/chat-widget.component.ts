import { AfterViewChecked, Component, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ChatService } from '../../../core/services/chat.service';
import { LanguageService } from '../../../core/services/language.service';

const HIDDEN_ON = ['dashboard', 'vehicles', 'bookings', 'services', 'categories', 'reviews', 'users',
  'settings', 'account', 'customer', 'auth', 'chat', 'review'];

const T = {
  en: {
    aiTip: 'AI Assistant', aiHint: 'Ask me about our services', title: 'Chat with us', botName: 'Virtual assistant', placeholder: 'Type your message…', send: 'Send',
    hello: 'Hello! Ask me about our services, vehicle or how to book.',
    waiting: 'Waiting for a team member…', human: 'You are chatting with our team', closed: 'This conversation has ended.',
    newChat: 'Start a new chat', typing: 'Typing…', rate: 'Too many messages. Please wait a moment.',
    failed: 'Message not sent. Please try again.', call: 'Call', email: 'Email', whatsapp: 'WhatsApp', close: 'Close'
  },
  fr: {
    aiTip: 'Assistant IA', aiHint: 'Posez-moi vos questions', title: 'Discutez avec nous', botName: 'Assistant virtuel', placeholder: 'Écrivez votre message…', send: 'Envoyer',
    hello: 'Bonjour ! Posez-moi vos questions sur nos services, le véhicule ou la réservation.',
    waiting: 'En attente d\'un membre de l\'équipe…', human: 'Vous discutez avec notre équipe', closed: 'Cette conversation est terminée.',
    newChat: 'Nouvelle conversation', typing: 'En train d\'écrire…', rate: 'Trop de messages. Veuillez patienter un instant.',
    failed: 'Message non envoyé. Veuillez réessayer.', call: 'Appeler', email: 'Courriel', whatsapp: 'WhatsApp', close: 'Fermer'
  }
};

interface Part { text: string; url?: string }

@Component({
  selector: 'app-chat-widget',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (visible()) {
      @if (!chat.open()) {
        <button class="cw-fab" type="button" (click)="toggle()" [attr.aria-label]="t().aiTip + ' - ' + t().title">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            <path d="M12 6.2l1.1 2.7 2.7 1.1-2.7 1.1L12 13.8l-1.1-2.7L8.2 10l2.7-1.1z" fill="currentColor" stroke="none"/>
            <path d="M17 5.6l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" fill="currentColor" stroke="none"/>
          </svg>
          <span class="cw-tip"><strong>{{ t().aiTip }}</strong><small>{{ t().aiHint }}</small></span>
          @if (chat.unread() > 0) { <span class="cw-dot">{{ chat.unread() }}</span> }
        </button>
      } @else {
        <section class="cw-panel" [class.cw-min]="minimized()" [class.cw-max]="maximized()" role="dialog" [attr.aria-label]="t().title">
          <header class="cw-head">
            <div>
              <strong>{{ t().title }}</strong>
              <small>{{ subtitle() }}</small>
            </div>
            <div class="cw-controls">
              @if (minimized() && newCount() > 0) { <span class="cw-new">{{ newCount() }}</span> }
              <button type="button" class="cw-x" (click)="minimize()" aria-label="Minimize">
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 8h10"/></svg>
              </button>
              <button type="button" class="cw-x" (click)="maximize()" aria-label="Maximize or restore">
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5">
                  @if (maximized() && !minimized()) { <path d="M3 6h7v7H3zM6 6V3h7v7h-3"/> } @else { <path d="M3 3h10v10H3z"/> }
                </svg>
              </button>
              <button type="button" class="cw-x" (click)="closeChat()" [attr.aria-label]="t().close">
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>
              </button>
            </div>
          </header>

          <div class="cw-body" #scroller>
            <div class="cw-row cw-bot"><span class="cw-bubble">{{ t().hello }}</span></div>

            @for (m of chat.messages(); track m.id) {
              @if (m.sender === 'system') {
                <div class="cw-system">{{ m.content }}</div>
              } @else {
                <div class="cw-row" [class.cw-me]="m.sender === 'customer'" [class.cw-bot]="m.sender !== 'customer'">
                  <span class="cw-bubble" [class.cw-admin]="m.sender === 'admin'">
                    @for (p of parts(m.content); track $index) {
                      @if (p.url) { <a [href]="p.url" target="_blank" rel="noopener">{{ p.text }}</a> } @else { {{ p.text }} }
                    }
                  </span>
                </div>
              }
            }

            @if (chat.sending() && chat.status() === 'bot') {
              <div class="cw-row cw-bot"><span class="cw-bubble cw-typing">{{ t().typing }}</span></div>
            }

            @if (chat.contact(); as c) {
              <div class="cw-contact">
                
                <a [href]="c.whatsAppUrl || whatsappFallback" target="_blank" rel="noopener">{{ t().whatsapp }}</a>
                @if (c.email) { <a [href]="'mailto:' + c.email">{{ t().email }}</a> }
              </div>
            }

            @if (chat.error(); as e) { <div class="cw-error">{{ e === 'rate' ? t().rate : t().failed }}</div> }
          </div>

          @if (chat.status() === 'closed') {
            <div class="cw-closed">
              <span>{{ t().closed }}</span>
              <button type="button" (click)="chat.reset()">{{ t().newChat }}</button>
            </div>
          } @else {
            <form class="cw-form" (ngSubmit)="submit()">
              <input name="msg" [(ngModel)]="draft" [placeholder]="t().placeholder" maxlength="1000"
                     autocomplete="off" [disabled]="chat.sending()" />
              <button type="submit" [disabled]="chat.sending() || !draft.trim()">{{ t().send }}</button>
            </form>
          }
        </section>
      }
    }
  `,
  styles: [`
    :host { --cw-accent: #b8923c; --cw-dark: #14110d; }
    .cw-fab { position: fixed; right: 20px; bottom: 20px; z-index: 1000; width: 60px; height: 60px; border-radius: 50%;
      border: 0; background: linear-gradient(135deg, #92701F, #735817); color: #fff; cursor: pointer;
      box-shadow: 0 6px 20px rgba(146, 112, 31, .45); display: grid; place-items: center;
      transition: transform .2s ease, box-shadow .2s ease; }
    .cw-fab:hover, .cw-fab:focus-visible { transform: translateY(-2px) scale(1.05); box-shadow: 0 10px 26px rgba(146, 112, 31, .55); outline: none; }
    .cw-tip { position: absolute; right: 72px; top: 50%; transform: translate(6px, -50%); background: #0A1633; color: #fff;
      padding: 8px 12px; border-radius: 10px; white-space: nowrap; text-align: left; opacity: 0; pointer-events: none;
      transition: opacity .18s ease, transform .18s ease; box-shadow: 0 6px 18px rgba(10, 22, 51, .35); }
    .cw-tip strong { display: block; font-size: 13px; }
    .cw-tip small { display: block; font-size: 11px; opacity: .8; }
    .cw-tip::after { content: ''; position: absolute; right: -5px; top: 50%; width: 10px; height: 10px; background: #0A1633;
      transform: translateY(-50%) rotate(45deg); }
    .cw-fab:hover .cw-tip, .cw-fab:focus-visible .cw-tip { opacity: 1; transform: translate(0, -50%); }
    @media (hover: none) { .cw-tip { display: none; } }
    .cw-dot { position: absolute; top: -4px; right: -4px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px;
      background: #0A1633; color: #fff; font-weight: 700; box-shadow: 0 2px 6px rgba(0,0,0,.3); font-size: 12px; display: grid; place-items: center; }
    .cw-panel { position: fixed; right: 20px; bottom: 20px; z-index: 1000; width: min(380px, calc(100vw - 24px));
      height: min(560px, calc(100vh - 24px)); display: flex; flex-direction: column; background: #fff; color: #222;
      border-radius: 16px; overflow: hidden; box-shadow: 0 12px 40px rgba(0,0,0,.3); font-size: 14px; }
    .cw-head { background: var(--cw-dark); color: #fff; padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; }
    .cw-head strong { display: block; } .cw-head small { opacity: .75; }
    .cw-x { background: none; border: 0; color: #fff; font-size: 26px; line-height: 1; cursor: pointer; }
    .cw-body { flex: 1; overflow-y: auto; padding: 12px; background: #f6f4ef; display: flex; flex-direction: column; gap: 8px; }
    .cw-row { display: flex; } .cw-me { justify-content: flex-end; }
    .cw-bubble { max-width: 82%; padding: 8px 12px; border-radius: 14px; white-space: pre-wrap; word-break: break-word; line-height: 1.4; }
    .cw-bot .cw-bubble { background: #fff; border: 1px solid #e6e1d6; border-bottom-left-radius: 4px; }
    .cw-me .cw-bubble { background: var(--cw-dark); color: #fff; border-bottom-right-radius: 4px; }
    .cw-bubble.cw-admin { background: #fdf3dc; border-color: #e8d29b; }
    .cw-bubble a { color: inherit; text-decoration: underline; }
    .cw-typing { opacity: .6; font-style: italic; }
    .cw-system { align-self: center; font-size: 12px; color: #777; background: #ece8dd; padding: 4px 10px; border-radius: 10px; text-align: center; }
    .cw-contact { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
    .cw-contact a { background: var(--cw-accent); color: #fff; text-decoration: none; padding: 6px 12px; border-radius: 14px; font-size: 13px; }
    .cw-error { color: #b3261e; font-size: 13px; text-align: center; }
    .cw-form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #eee; background: #fff; }
    .cw-form input { flex: 1; border: 1px solid #ddd; border-radius: 20px; padding: 9px 14px; font: inherit; min-width: 0; }
    .cw-form button, .cw-closed button { background: var(--cw-dark); color: #fff; border: 0; border-radius: 20px; padding: 9px 16px; cursor: pointer; font: inherit; }
    .cw-form button:disabled { opacity: .5; cursor: default; }
    .cw-closed { padding: 12px; display: flex; flex-direction: column; gap: 8px; align-items: center; background: #fff; border-top: 1px solid #eee; }
    /* cw-wa-style: same look as the WhatsApp button, with a glowing pulse */
    .cw-fab { right: 24px; bottom: 24px; width: 56px; height: 56px; border-radius: 14px; background: #92701F;
      box-shadow: 0 0 0 4px rgba(146, 112, 31, .28), 0 8px 24px rgba(146, 112, 31, .4);
      animation: cw-glow 2.4s ease-out infinite; transition: transform .2s ease, background .2s ease; }
    .cw-fab svg { width: 26px; height: 26px; stroke-width: 1.6; }
    .cw-fab:hover, .cw-fab:focus-visible { background: #735817; transform: translateY(-3px); animation: none;
      box-shadow: 0 0 0 4px rgba(146, 112, 31, .35), 0 12px 28px rgba(146, 112, 31, .5); }
    .cw-tip { right: 68px; }
    @keyframes cw-glow {
      0%   { box-shadow: 0 0 0 4px rgba(146, 112, 31, .28), 0 0 0 4px rgba(146, 112, 31, .45), 0 8px 24px rgba(146, 112, 31, .4); }
      70%  { box-shadow: 0 0 0 4px rgba(146, 112, 31, .28), 0 0 0 20px rgba(146, 112, 31, 0), 0 8px 24px rgba(146, 112, 31, .4); }
      100% { box-shadow: 0 0 0 4px rgba(146, 112, 31, .28), 0 0 0 4px rgba(146, 112, 31, 0), 0 8px 24px rgba(146, 112, 31, .4); }
    }
    @media (prefers-reduced-motion: reduce) { .cw-fab { animation: none; } }
    /* cw-mobile-fix: chat window stays above everything */
    .cw-panel { z-index: 3000; }
    @media (max-width: 600px) {
      .cw-fab { right: 14px; bottom: 14px; width: 44px; height: 44px; border-radius: 12px; animation: none; box-shadow: 0 4px 14px rgba(146, 112, 31, .4); }
      .cw-fab svg { width: 22px; height: 22px; }
      .cw-panel { left: 8px; right: 8px; bottom: 8px; width: auto; height: calc(100% - 16px); }
      .cw-form input { font-size: 16px; }
    }
  
    /* window controls */
    .cw-controls { display: flex; align-items: center; gap: 2px; }
    .cw-controls .cw-x { width: 34px; height: 34px; display: grid; place-items: center; padding: 0; border-radius: 8px; opacity: .85; }
    .cw-controls .cw-x:hover { background: rgba(255, 255, 255, .12); opacity: 1; }
    .cw-new { min-width: 20px; height: 20px; border-radius: 10px; background: #92701F; font-size: 12px; font-weight: 700; display: grid; place-items: center; margin-right: 4px; }
    .cw-panel.cw-max { width: min(720px, calc(100vw - 40px)); height: calc(100% - 40px); }
    .cw-panel.cw-min { left: auto; width: min(280px, calc(100vw - 80px)); height: auto; }
    .cw-panel.cw-min > :not(.cw-head) { display: none; }
    @media (max-width: 600px) {
      .cw-panel { height: 75%; }
      .cw-panel.cw-max { left: 0; right: 0; bottom: 0; width: auto; height: 100%; border-radius: 0; }
      .cw-panel.cw-min { height: auto; }
    }
  `]
})
export class ChatWidgetComponent implements OnInit, AfterViewChecked {
  readonly chat = inject(ChatService);
  private readonly router = inject(Router);
  private readonly languageService = inject(LanguageService);

  @ViewChild('scroller') scroller?: ElementRef<HTMLDivElement>;
  draft = '';
  readonly minimized = signal(false);
  readonly maximized = signal(false);
  private readonly seen = signal(0);
  readonly newCount = computed(() => this.chat.messages().slice(this.seen()).filter(m => m.sender !== 'customer').length);

  minimize(): void {
    if (!this.minimized()) this.seen.set(this.chat.messages().length);
    this.minimized.set(true);
  }

  maximize(): void {
    if (this.minimized()) { this.minimized.set(false); this.maximized.set(true); }
    else this.maximized.update(v => !v);
    this.lastCount = -1;
  }

  closeChat(): void {
    this.minimized.set(false);
    this.maximized.set(false);
    this.toggle();
  }
  /** Same WhatsApp number as the site's WhatsApp button (used when no number is saved in the settings). */
  readonly whatsappFallback = 'https://wa.me/12638999998';
  private lastCount = 0;

  readonly url = signal(this.router.url);
  readonly t = computed(() => T[this.languageService.currentLang() === 'fr' ? 'fr' : 'en']);

  readonly visible = computed(() => {
    const segments = this.url().split(/[?#]/)[0].split('/').filter(Boolean);
    const second = segments[1]; // /:lang/<page>
    return !(second && HIDDEN_ON.includes(second));
  });

  readonly subtitle = computed(() => {
    switch (this.chat.status()) {
      case 'waiting_human': return this.t().waiting;
      case 'human': return this.t().human;
      case 'closed': return this.t().closed;
      default: return this.t().botName;
    }
  });

  ngOnInit(): void {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.url.set(this.router.url));
    this.chat.init();
  }

  ngAfterViewChecked(): void {
    const count = this.chat.messages().length + (this.chat.sending() ? 1 : 0);
    if (this.scroller && count !== this.lastCount) {
      this.lastCount = count;
      const el = this.scroller.nativeElement;
      el.scrollTop = el.scrollHeight;
    }
  }

  toggle(): void {
    this.chat.toggle();
  }

  async submit(): Promise<void> {
    const text = this.draft;
    this.draft = '';
    await this.chat.send(text, this.languageService.currentLang());
  }

  /** Turns http(s) links in a message into clickable parts (no innerHTML, so it stays safe). */
  parts(text: string): Part[] {
    const result: Part[] = [];
    const re = /https?:\/\/[^\s)]+/g;
    let last = 0;
    for (const match of text.matchAll(re)) {
      const start = match.index ?? 0;
      if (start > last) result.push({ text: text.slice(last, start) });
      result.push({ text: match[0], url: match[0] });
      last = start + match[0].length;
    }
    if (last < text.length) result.push({ text: text.slice(last) });
    return result;
  }
}
