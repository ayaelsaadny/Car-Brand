import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../tokens/api-url.token';
import { ApiResponse } from '../interfaces/api.models';

export type ChatStatus = 'bot' | 'waiting_human' | 'human' | 'closed';
export type ChatSender = 'customer' | 'bot' | 'admin' | 'system';

export interface ChatMsg {
  id: number;
  sender: ChatSender;
  content: string;
  createdAt: string;
}

export interface ChatContact {
  phone?: string | null;
  email?: string | null;
  whatsAppUrl?: string | null;
}

interface ChatState {
  status: ChatStatus;
  messages: ChatMsg[];
  contact?: ChatContact | null;
}

const STORAGE_KEY = 'limo_chat';

/** Customer side of the live chat: stored conversation + real-time updates (SignalR). */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly platformId = inject(PLATFORM_ID);

  readonly messages = signal<ChatMsg[]>([]);
  readonly status = signal<ChatStatus>('bot');
  readonly contact = signal<ChatContact | null>(null);
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);
  readonly unread = signal(0);
  readonly open = signal(false);

  private conversationId: string | null = null;
  private token: string | null = null;
  private connection: any = null;
  private initialized = false;

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private get hubUrl(): string {
    return this.apiUrl.replace(/\/api\/?$/, '') + '/hubs/chat';
  }

  private headers(): HttpHeaders {
    return new HttpHeaders({ 'X-Chat-Token': this.token ?? '' });
  }

  /** Restores a conversation after a page reload. */
  async init(): Promise<void> {
    if (!this.isBrowser || this.initialized) return;
    this.initialized = true;

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (!saved?.id || !saved?.token) return;
      this.conversationId = saved.id;
      this.token = saved.token;

      const res = await firstValueFrom(
        this.http.get<ApiResponse<ChatState>>(`${this.apiUrl}/chat/conversations/${this.conversationId}`, {
          headers: this.headers()
        })
      );
      this.applyState(res.data, false);
      await this.connect();
    } catch {
      this.forget(); // expired or invalid: start fresh next time
    }
  }

  async send(content: string, lang: string): Promise<void> {
    const text = content.trim();
    if (!text || this.sending() || !this.isBrowser) return;

    this.error.set(null);
    this.contact.set(null);
    this.sending.set(true);
    try {
      if (!this.conversationId) await this.start(lang);

      // Show the customer's message immediately (replaced by the stored one when the server answers).
      const temp: ChatMsg = { id: -Date.now(), sender: 'customer', content: text, createdAt: new Date().toISOString() };
      this.messages.update(m => [...m, temp]);

      const res = await firstValueFrom(
        this.http.post<ApiResponse<ChatState>>(
          `${this.apiUrl}/chat/conversations/${this.conversationId}/messages`,
          { content: text, language: lang },
          { headers: this.headers() }
        )
      );
      this.messages.update(m => m.filter(x => x.id !== temp.id));
      this.applyState(res.data, true);
    } catch (e: any) {
      this.messages.update(m => m.filter(x => x.id >= 0));
      const status = e?.status;
      if (status === 429) this.error.set('rate');
      else if (status === 400 && /closed/i.test(e?.error?.message ?? '')) this.status.set('closed');
      else this.error.set('failed');
    } finally {
      this.sending.set(false);
    }
  }

  /** After a closed conversation: the next message starts a new one. */
  reset(): void {
    this.forget();
    this.messages.set([]);
    this.status.set('bot');
    this.contact.set(null);
    this.error.set(null);
  }

  toggle(): void {
    this.open.update(v => !v);
    if (this.open()) this.unread.set(0);
  }

  // ---------- internals ----------

  private async start(lang: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<{ conversationId: string; token: string; status: ChatStatus }>>(
        `${this.apiUrl}/chat/conversations`,
        { language: lang }
      )
    );
    this.conversationId = res.data.conversationId;
    this.token = res.data.token;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: this.conversationId, token: this.token }));
    await this.connect();
  }

  private forget(): void {
    this.conversationId = null;
    this.token = null;
    if (this.isBrowser) localStorage.removeItem(STORAGE_KEY);
    this.connection?.stop?.();
    this.connection = null;
  }

  private applyState(state: ChatState, notify: boolean): void {
    this.status.set(state.status);
    if (state.contact) this.contact.set(state.contact);
    this.mergeMessages(state.messages ?? [], notify);
  }

  private mergeMessages(incoming: ChatMsg[], notify: boolean): void {
    const current = this.messages();
    const known = new Set(current.map(m => m.id));
    const fresh = incoming.filter(m => !known.has(m.id));
    if (fresh.length === 0) return;

    // The real copy of our own message arrived (SignalR): drop the temporary one so it is not shown twice.
    let base = current;
    for (const m of fresh) {
      if (m.sender !== 'customer') continue;
      const i = base.findIndex(x => x.id < 0 && x.content === m.content);
      if (i >= 0) base = base.filter((_, idx) => idx !== i);
    }

    const merged = [...base, ...fresh].sort((a, b) =>
      a.id < 0 || b.id < 0 ? 0 : a.id - b.id
    );
    this.messages.set(merged);

    if (notify && !this.open()) {
      this.unread.update(n => n + fresh.filter(m => m.sender !== 'customer').length);
    }
  }

  private async connect(): Promise<void> {
    if (!this.isBrowser || this.connection || !this.conversationId) return;
    try {
      const signalR = await import('@microsoft/signalr');
      const connection = new signalR.HubConnectionBuilder()
        .withUrl(this.hubUrl)
        .withAutomaticReconnect()
        .build();

      connection.on('messageAdded', (p: { message: ChatMsg; status: ChatStatus }) => {
        this.status.set(p.status);
        this.mergeMessages([p.message], p.message.sender !== 'customer');
      });
      connection.on('statusChanged', (p: { status: ChatStatus }) => this.status.set(p.status));

      const join = () => connection.invoke('JoinConversation', this.conversationId, this.token);
      connection.onreconnected(() => join());

      await connection.start();
      const ok = await join();
      if (!ok) {
        await connection.stop();
        return;
      }
      this.connection = connection;
    } catch {
      // Real-time is optional: sending still works, replies just arrive with the send response.
      this.connection = null;
    }
  }
}
