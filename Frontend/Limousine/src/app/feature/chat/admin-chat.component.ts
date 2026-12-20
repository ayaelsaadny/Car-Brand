import { AfterViewChecked, Component, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminChatConversation, AdminChatService } from '../../core/services/admin-chat.service';
import { ChatStatus } from '../../core/services/chat.service';

type Filter = 'all' | 'waiting_human' | 'human' | 'bot' | 'closed';

@Component({
  selector: 'app-admin-chat',
  standalone: true,
  imports: [FormsModule, DatePipe],
  template: `
    <div class="ac">
      <aside class="ac-list">
        <div class="ac-filters">
          @for (f of filters; track f.key) {
            <button type="button" [class.on]="filter() === f.key" (click)="filter.set(f.key)">
              {{ f.label }}
              @if (f.key === 'waiting_human' && svc.waitingCount() > 0) { <span class="n">{{ svc.waitingCount() }}</span> }
            </button>
          }
        </div>
        <div class="ac-conv-list">
          @for (c of visible(); track c.id) {
            <button type="button" class="ac-conv" [class.sel]="svc.selected()?.id === c.id" (click)="select(c)">
              <span class="row1">
                <span class="badge" [class]="'st-' + c.status">{{ statusLabel(c.status) }}</span>
                <span class="who">Visitor #{{ c.id }} · {{ c.language.toUpperCase() }}</span>
                @if (c.unreadForAdmin > 0) { <span class="n">{{ c.unreadForAdmin }}</span> }
              </span>
              <span class="prev">{{ c.lastMessage || '—' }}</span>
              <span class="time">{{ c.lastMessageAt | date: 'short' }}</span>
            </button>
          } @empty {
            <p class="empty">No conversations.</p>
          }
        </div>
      </aside>

      <section class="ac-main">
        @if (svc.selected(); as c) {
          <header class="ac-head">
            <div>
              <strong>Visitor #{{ c.id }}</strong>
              <span class="badge" [class]="'st-' + c.status">{{ statusLabel(c.status) }}</span>
              @if (c.handoffReason) { <small>· {{ reasonLabel(c.handoffReason) }}</small> }
              @if (c.assignedAdminName) { <small>· handled by {{ c.assignedAdminName }}</small> }
            </div>
            <div class="actions">
              @if (c.status !== 'human' && c.status !== 'closed') {
                <button type="button" class="primary" (click)="takeover(c)">Take over</button>
              }
              @if (c.status === 'human' && mine(c)) {
                <button type="button" (click)="release(c)">Hand back to bot</button>
              }
              @if (c.status !== 'closed') {
                <button type="button" class="danger" (click)="close(c)">Close</button>
              }
            </div>
          </header>

          <div class="ac-msgs" #scroller>
            @for (m of c.messages ?? []; track m.id) {
              @if (m.sender === 'system') {
                <div class="sys">{{ m.content }}</div>
              } @else {
                <div class="msg" [class]="'from-' + m.sender">
                  <span class="who">{{ senderLabel(m.sender) }} · {{ m.createdAt | date: 'shortTime' }}</span>
                  <span class="bubble">{{ m.content }}</span>
                </div>
              }
            }
          </div>

          @if (error()) { <div class="err">{{ error() }}</div> }

          @if (c.status === 'human' && mine(c)) {
            <form class="ac-form" (ngSubmit)="send(c)">
              <input name="reply" [(ngModel)]="draft" placeholder="Write your reply…" maxlength="2000" autocomplete="off" />
              <button type="submit" class="primary" [disabled]="!draft.trim()">Send</button>
            </form>
          } @else if (c.status === 'bot') {
            <p class="hint">The bot is answering this customer. Take over to reply yourself — the bot stops immediately.</p>
          } @else if (c.status === 'waiting_human') {
            <p class="hint">This customer is waiting for a person. Click "Take over" to reply.</p>
          } @else if (c.status === 'human') {
            <p class="hint">Handled by {{ c.assignedAdminName }}.</p>
          }
        } @else {
          <p class="empty center">Select a conversation.</p>
        }
      </section>

      @if (svc.toast(); as t) { <div class="toast">{{ t }}</div> }
    </div>
  `,
  styles: [`
    .ac { display: grid; grid-template-columns: 340px 1fr; height: calc(100vh - 140px); min-height: 480px; background: #fff;
      border: 1px solid #e5e5e5; border-radius: 12px; overflow: hidden; position: relative; }
    @media (max-width: 800px) { .ac { grid-template-columns: 1fr; } .ac-list { max-height: 40vh; } }
    .ac-list { border-right: 1px solid #eee; display: flex; flex-direction: column; min-height: 0; }
    .ac-filters { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px; border-bottom: 1px solid #eee; }
    .ac-filters button { border: 1px solid #ddd; background: #fff; border-radius: 14px; padding: 4px 10px; cursor: pointer; font-size: 13px; }
    .ac-filters button.on { background: #14110d; color: #fff; border-color: #14110d; }
    .n { background: #d64545; color: #fff; border-radius: 10px; padding: 0 6px; font-size: 12px; margin-left: 4px; }
    .ac-conv-list { overflow-y: auto; flex: 1; }
    .ac-conv { display: flex; flex-direction: column; gap: 2px; width: 100%; text-align: left; border: 0; border-bottom: 1px solid #f0f0f0;
      background: #fff; padding: 10px 12px; cursor: pointer; }
    .ac-conv.sel, .ac-conv:hover { background: #f7f4ec; }
    .row1 { display: flex; align-items: center; gap: 6px; } .who { font-size: 13px; font-weight: 600; }
    .prev { font-size: 13px; color: #555; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .time { font-size: 11px; color: #999; }
    .badge { font-size: 11px; padding: 2px 8px; border-radius: 10px; background: #eee; }
    .st-waiting_human { background: #fde2e2; color: #a12727; font-weight: 600; }
    .st-human { background: #dff3e4; color: #1d6b34; } .st-bot { background: #e4ecfb; color: #2a4a8f; } .st-closed { background: #eee; color: #666; }
    .ac-main { display: flex; flex-direction: column; min-height: 0; }
    .ac-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 14px; border-bottom: 1px solid #eee; }
    .ac-head small { color: #777; margin-left: 6px; }
    .actions { display: flex; gap: 6px; }
    button.primary { background: #14110d; color: #fff; border: 0; border-radius: 8px; padding: 7px 14px; cursor: pointer; }
    button.primary:disabled { opacity: .5; }
    .actions button:not(.primary) { border: 1px solid #ccc; background: #fff; border-radius: 8px; padding: 7px 14px; cursor: pointer; }
    .actions button.danger { color: #a12727; border-color: #e6b3b3; }
    .ac-msgs { flex: 1; overflow-y: auto; padding: 14px; background: #f6f4ef; display: flex; flex-direction: column; gap: 8px; }
    .msg { display: flex; flex-direction: column; max-width: 75%; } .msg .who { font-size: 11px; color: #888; margin-bottom: 2px; font-weight: 400; }
    .bubble { padding: 8px 12px; border-radius: 12px; background: #fff; border: 1px solid #e6e1d6; white-space: pre-wrap; word-break: break-word; }
    .from-customer { align-self: flex-start; }
    .from-bot .bubble { background: #e4ecfb; border-color: #cddbf5; } .from-bot { align-self: flex-end; align-items: flex-end; }
    .from-admin { align-self: flex-end; align-items: flex-end; } .from-admin .bubble { background: #14110d; color: #fff; }
    .sys { align-self: center; font-size: 12px; color: #777; background: #ece8dd; padding: 3px 10px; border-radius: 10px; }
    .ac-form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #eee; }
    .ac-form input { flex: 1; border: 1px solid #ddd; border-radius: 8px; padding: 9px 12px; font: inherit; }
    .hint { padding: 12px 14px; color: #666; margin: 0; border-top: 1px solid #eee; }
    .err { color: #b3261e; padding: 6px 14px; font-size: 13px; }
    .empty { color: #888; padding: 16px; } .center { margin: auto; }
    .toast { position: absolute; top: 12px; right: 12px; background: #14110d; color: #fff; padding: 10px 16px; border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,.25); }
  `]
})
export class AdminChatComponent implements OnInit, AfterViewChecked {
  readonly svc = inject(AdminChatService);
  @ViewChild('scroller') scroller?: ElementRef<HTMLDivElement>;

  readonly filter = signal<Filter>('all');
  readonly error = signal<string | null>(null);
  draft = '';
  private lastCount = 0;

  readonly filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'waiting_human', label: 'Waiting' },
    { key: 'human', label: 'With a person' },
    { key: 'bot', label: 'Bot' },
    { key: 'closed', label: 'Closed' }
  ];

  readonly visible = computed(() => {
    const f = this.filter();
    const all = this.svc.conversations();
    return f === 'all' ? all : all.filter(c => c.status === f);
  });

  ngOnInit(): void {
    this.svc.connect();
    this.svc.refresh();
  }

  ngAfterViewChecked(): void {
    const count = this.svc.selected()?.messages?.length ?? 0;
    if (this.scroller && count !== this.lastCount) {
      this.lastCount = count;
      const el = this.scroller.nativeElement;
      el.scrollTop = el.scrollHeight;
    }
  }

  mine(c: AdminChatConversation): boolean {
    return c.assignedAdminId != null && c.assignedAdminId === this.svc.myId;
  }

  async select(c: AdminChatConversation): Promise<void> {
    this.error.set(null);
    this.lastCount = -1;
    await this.svc.open(c.id);
  }

  async takeover(c: AdminChatConversation): Promise<void> { await this.run(this.svc.takeover(c.id), c.id); }
  async release(c: AdminChatConversation): Promise<void> { await this.run(this.svc.release(c.id), c.id); }
  async close(c: AdminChatConversation): Promise<void> { await this.run(this.svc.close(c.id), c.id); }

  async send(c: AdminChatConversation): Promise<void> {
    const text = this.draft.trim();
    if (!text) return;
    this.draft = '';
    this.error.set(await this.svc.reply(c.id, text));
  }

  private async run(action: Promise<string | null>, id: number): Promise<void> {
    this.error.set(await action);
    await this.svc.open(id); // reload messages (the system line was added)
  }

  statusLabel(s: ChatStatus): string {
    return { bot: 'Bot', waiting_human: 'Needs a person', human: 'With a person', closed: 'Closed' }[s];
  }

  senderLabel(s: string): string {
    return { customer: 'Customer', bot: 'Bot', admin: 'Team' }[s as 'customer'] ?? s;
  }

  reasonLabel(r: string): string {
    return ({
      customer_request: 'Customer asked for a person',
      sensitive_topic: 'Sensitive topic (money / complaint)',
      upset_customer: 'Customer seems upset',
      bot_unsure: 'Bot could not answer'
    } as Record<string, string>)[r] ?? r;
  }
}
