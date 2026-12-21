import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../tokens/api-url.token';
import { ApiResponse } from '../interfaces/api.models';
import { AuthService } from './auth.service';
import { ChatMsg, ChatStatus } from './chat.service';

export interface AdminChatConversation {
  id: number;
  publicId: string;
  status: ChatStatus;
  language: string;
  handoffReason?: string | null;
  assignedAdminId?: number | null;
  assignedAdminName?: string | null;
  unreadForAdmin: number;
  createdAt: string;
  lastMessageAt: string;
  lastMessage?: string | null;
  messages?: ChatMsg[];
}

/** Staff side of the live chat: inbox, take over, reply, hand back, close + real-time + sound. */
@Injectable({ providedIn: 'root' })
export class AdminChatService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly auth = inject(AuthService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly conversations = signal<AdminChatConversation[]>([]);
  readonly selected = signal<AdminChatConversation | null>(null);
  readonly toast = signal<string | null>(null);
  readonly connected = signal(false);

  /** Conversations that need attention (nav badge): one per customer, open, with unread messages or waiting for a person. */
  readonly attentionCount = computed(() => this.conversations().filter(
    c => c.status !== 'closed' && (c.unreadForAdmin > 0 || c.status === 'waiting_human')).length);

  /** Conversations waiting for a human. */
  readonly waitingCount = computed(() => this.conversations().filter(c => c.status === 'waiting_human').length);

  private connection: any = null;
  private listLoaded = false;
  private connecting = false;
  private audio: AudioContext | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  private get endpoint(): string {
    return `${this.apiUrl}/admin/chat`;
  }

  private get hubUrl(): string {
    return this.apiUrl.replace(/\/api\/?$/, '') + '/hubs/chat';
  }

  get myId(): number | null {
    return this.auth.currentUser()?.id ?? null;
  }

  async connect(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.connection || this.connecting) return;
    if (!this.auth.isLoggedIn() || !this.auth.isStaff()) return;

    this.connecting = true;
    try {
      const signalR = await import('@microsoft/signalr');
      const connection = new signalR.HubConnectionBuilder()
        .withUrl(this.hubUrl, { accessTokenFactory: () => this.auth.getToken() ?? '' })
        .withAutomaticReconnect()
        .build();

      connection.on('messageAdded', (p: { conversationId: number; message: ChatMsg }) => this.onMessage(p));
      connection.on('conversationChanged', (c: AdminChatConversation) => {
        // A conversation we have never seen = a customer just started a new chat.
        const isNew = this.listLoaded && !this.conversations().some(x => x.id === c.id);
        this.upsert(c);
        if (isNew) {
          this.beep();
          this.showToast('New chat started');
        }
      });
      connection.on('attentionNeeded', (p: { conversationId: number; reason: string }) => this.onAttention(p));

      connection.onreconnected(async () => {
        await connection.invoke('JoinAdmins');
        this.connected.set(true);
        this.refresh();
      });
      connection.onclose(() => this.connected.set(false));

      await connection.start();
      await connection.invoke('JoinAdmins');
      this.connection = connection;
      this.connected.set(true);
      this.refresh();
    } catch {
      this.connection = null;
      this.connected.set(false);
    } finally {
      this.connecting = false;
    }
  }

  disconnect(): void {
    this.connection?.stop?.();
    this.connection = null;
    this.connected.set(false);
    this.conversations.set([]);
    this.selected.set(null);
  }

  // ---------- REST ----------

  async refresh(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<ApiResponse<AdminChatConversation[]>>(`${this.endpoint}/conversations`)
      );
      this.conversations.set(res.data);
      this.listLoaded = true;
    } catch { /* keep the old list */ }
  }

  async open(id: number): Promise<void> {
    const res = await firstValueFrom(
      this.http.get<ApiResponse<AdminChatConversation>>(`${this.endpoint}/conversations/${id}`)
    );
    this.selected.set(res.data);
    this.upsert({ ...res.data, unreadForAdmin: 0 });
  }

  async takeover(id: number): Promise<string | null> {
    return this.act(`${this.endpoint}/conversations/${id}/takeover`);
  }

  async release(id: number): Promise<string | null> {
    return this.act(`${this.endpoint}/conversations/${id}/release`);
  }

  async close(id: number): Promise<string | null> {
    return this.act(`${this.endpoint}/conversations/${id}/close`);
  }

  async reply(id: number, content: string): Promise<string | null> {
    try {
      await firstValueFrom(this.http.post(`${this.endpoint}/conversations/${id}/messages`, { content }));
      return null;
    } catch (e: any) {
      return e?.error?.message ?? 'Failed to send the message.';
    }
  }

  private async act(url: string): Promise<string | null> {
    try {
      const res = await firstValueFrom(this.http.post<ApiResponse<AdminChatConversation>>(url, {}));
      this.upsert(res.data);
      const sel = this.selected();
      if (sel && sel.id === res.data.id) this.selected.set({ ...sel, ...res.data, messages: sel.messages });
      return null;
    } catch (e: any) {
      this.refresh();
      return e?.error?.message ?? 'Action failed.';
    }
  }

  // ---------- real-time ----------

  private upsert(c: AdminChatConversation): void {
    const list = this.conversations();
    const index = list.findIndex(x => x.id === c.id);
    const merged = index >= 0 ? { ...list[index], ...c, messages: undefined } : { ...c, messages: undefined };

    // Keep the preview text we already know.
    if (index >= 0 && !c.lastMessage) merged.lastMessage = list[index].lastMessage;

    const next = index >= 0 ? list.map((x, i) => (i === index ? merged : x)) : [merged, ...list];
    this.conversations.set(this.sort(next));

    const sel = this.selected();
    if (sel && sel.id === c.id) this.selected.set({ ...sel, ...c, messages: sel.messages });
  }

  private onMessage(p: { conversationId: number; message: ChatMsg }): void {
    const sel = this.selected();
    if (sel && sel.id === p.conversationId) {
      const messages = sel.messages ?? [];
      if (!messages.some(m => m.id === p.message.id)) {
        this.selected.set({ ...sel, messages: [...messages, p.message] });
      }
    }

    const list = this.conversations();
    const known = list.find(c => c.id === p.conversationId);
    if (!known) {
      this.refresh();
      return;
    }

    const isOpen = sel?.id === p.conversationId;
    this.upsert({
      ...known,
      lastMessage: p.message.sender === 'system' ? known.lastMessage : p.message.content,
      lastMessageAt: p.message.createdAt,
      unreadForAdmin: p.message.sender === 'customer' && !isOpen ? known.unreadForAdmin + 1 : known.unreadForAdmin
    });
  }

  private onAttention(p: { conversationId: number; reason: string }): void {
    this.beep();
    this.showToast('A customer needs a human reply');
    this.refresh();
  }

  private sort(list: AdminChatConversation[]): AdminChatConversation[] {
    const rank = (s: ChatStatus) => (s === 'waiting_human' ? 0 : s === 'human' ? 1 : s === 'bot' ? 2 : 3);
    return [...list].sort((a, b) => rank(a.status) - rank(b.status) ||
      new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }

  private showToast(text: string): void {
    this.toast.set(text);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 6000);
  }

  /** Short two-tone beep. Browsers only allow sound after the admin has clicked somewhere on the page. */
  private beep(): void {
    try {
      this.audio ??= new AudioContext();
      const ctx = this.audio;
      const play = (freq: number, start: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + 0.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + 0.3);
      };
      play(880, 0);
      play(1175, 0.28);
    } catch { /* no audio available */ }
  }
}
