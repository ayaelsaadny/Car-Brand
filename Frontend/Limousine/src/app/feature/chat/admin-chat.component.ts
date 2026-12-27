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
    <div class="ac" [class.chat-open]="mobileShowChat() && !!svc.selected()">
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
            <div class="ac-head-info">
              <button type="button" class="back-btn" (click)="backToList()" aria-label="Back to conversations">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="15 18 9 12 15 6"/>
                </svg>
              </button>
              <div class="ac-head-text">
                <strong>Visitor #{{ c.id }}</strong>
                <span class="badge" [class]="'st-' + c.status">{{ statusLabel(c.status) }}</span>
                @if (c.handoffReason) { <small>· {{ reasonLabel(c.handoffReason) }}</small> }
                @if (c.assignedAdminName) { <small>· handled by {{ c.assignedAdminName }}</small> }
              </div>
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
    .ac {
      display: grid; grid-template-columns: 340px minmax(0, 1fr); height: calc(100vh - 140px); min-height: 480px; background: #fff;
      width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box;
      border: 1px solid var(--adm-line, #E3E8F0); border-radius: 16px; overflow: hidden; position: relative;
      box-shadow: var(--adm-shadow, 0 4px 18px rgba(10, 22, 51, 0.05)); color: var(--adm-text, #0A1633);
    }

    .ac-list { border-right: 1px solid var(--adm-line, #E3E8F0); display: flex; flex-direction: column; min-height: 0; min-width: 0; width: 100%; box-sizing: border-box; background: var(--adm-bg-alt, #F7F8FA); }
    .ac-filters { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px; border-bottom: 1px solid var(--adm-line, #E3E8F0); background: #fff; min-width: 0; box-sizing: border-box; }
    .ac-filters button {
      border: 1px solid var(--adm-border, #DCE2EC); background: #fff; color: var(--adm-navy, #0A1633);
      border-radius: 999px; padding: 5px 12px; cursor: pointer; font: inherit; font-size: 13px; font-weight: 600; transition: all .2s ease;
    }
    .ac-filters button:hover { border-color: var(--adm-blue, #1B4F9C); color: var(--adm-blue, #1B4F9C); }
    .ac-filters button.on { background: var(--adm-navy, #0A1633); color: #fff; border-color: var(--adm-navy, #0A1633); }
    .n { background: var(--adm-red, #B0102F); color: #fff; border-radius: 10px; padding: 0 7px; font-size: 12px; font-weight: 700; margin-left: 4px; flex-shrink: 0; }

    .ac-conv-list { overflow-y: auto; flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .ac-conv-list .empty { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center; margin: 0; }
    .ac-conv {
      display: flex; flex-direction: column; flex-shrink: 0; gap: 3px; width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; text-align: left; border: 0;
      border-bottom: 1px solid var(--adm-line, #E3E8F0); border-left: 3px solid transparent;
      background: #fff; padding: 12px 14px; cursor: pointer; font: inherit; color: inherit; transition: background .15s ease;
    }
    .ac-conv:hover { background: var(--adm-sky, #EEF2F7); }
    .ac-conv.sel { background: var(--adm-sky, #EEF2F7); border-left-color: var(--adm-red, #B0102F); }
    .row1 { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
    .who { font-size: 13px; font-weight: 700; color: var(--adm-navy, #0A1633); }
    .prev { display: block; max-width: 100%; font-size: 13px; color: var(--adm-muted, #5C677D); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .time { font-size: 11px; color: var(--adm-muted, #5C677D); opacity: .8; }

    .badge { font-size: 11px; padding: 2px 10px; border-radius: 999px; background: var(--adm-bg-alt, #F7F8FA); border: 1px solid var(--adm-border, #DCE2EC); color: var(--adm-muted, #5C677D); font-weight: 600; flex-shrink: 0; }
    .st-waiting_human { background: var(--adm-danger-bg, rgba(176, 16, 47, 0.09)); border-color: var(--adm-danger-border, rgba(176, 16, 47, 0.24)); color: var(--adm-danger, #B0102F); font-weight: 700; }
    .st-human { background: var(--adm-success-bg, rgba(22, 163, 74, 0.1)); border-color: var(--adm-success-border, rgba(22, 163, 74, 0.25)); color: var(--adm-success, #15803D); }
    .st-bot { background: rgba(27, 79, 156, 0.08); border-color: rgba(27, 79, 156, 0.25); color: var(--adm-blue, #1B4F9C); }
    .st-closed { background: var(--adm-bg-alt, #F7F8FA); border-color: var(--adm-border, #DCE2EC); color: var(--adm-muted, #5C677D); }

    .ac-main { display: flex; flex-direction: column; min-height: 0; min-width: 0; width: 100%; box-sizing: border-box; }
    .ac-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding: 14px 18px; border-bottom: 1px solid var(--adm-line, #E3E8F0); background: #fff; min-width: 0; box-sizing: border-box; }
    .ac-head-info { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
    .ac-head-text { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
    .back-btn {
      display: none; align-items: center; justify-content: center; width: 36px; height: 36px; padding: 0; flex-shrink: 0;
      border-radius: 10px; border: 1px solid var(--adm-border, #DCE2EC); background: var(--adm-bg-alt, #F7F8FA); color: var(--adm-navy, #0A1633); cursor: pointer;
    }
    .ac-head strong { color: var(--adm-navy, #0A1633); font-size: 1.02rem; }
    .ac-head small { color: var(--adm-muted, #5C677D); overflow-wrap: anywhere; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }

    button.primary {
      background: linear-gradient(135deg, var(--adm-red, #B0102F), var(--adm-red-600, #8D0C25)); color: #fff;
      border: 1px solid rgba(176, 16, 47, 0.3); box-shadow: 0 4px 14px rgba(176, 16, 47, 0.28);
      border-radius: 10px; padding: 8px 16px; cursor: pointer; font: inherit; font-weight: 700; transition: all .2s ease;
    }
    button.primary:hover:not(:disabled) { background: var(--adm-red-600, #8D0C25); box-shadow: 0 6px 20px rgba(176, 16, 47, 0.38); transform: translateY(-1px); }
    button.primary:disabled { opacity: .5; cursor: default; box-shadow: none; }
    .actions button:not(.primary) {
      border: 1px solid var(--adm-border, #DCE2EC); background: #fff; color: var(--adm-navy, #0A1633);
      border-radius: 10px; padding: 8px 16px; cursor: pointer; font: inherit; font-weight: 600; transition: all .2s ease;
    }
    .actions button:not(.primary):hover { border-color: var(--adm-blue, #1B4F9C); color: var(--adm-blue, #1B4F9C); background: var(--adm-bg-alt, #F7F8FA); }
    .actions button.danger { color: var(--adm-red, #B0102F); border-color: var(--adm-danger-border, rgba(176, 16, 47, 0.24)); }
    .actions button.danger:hover { background: var(--adm-danger-bg, rgba(176, 16, 47, 0.09)); border-color: var(--adm-red, #B0102F); color: var(--adm-red, #B0102F); }

    .ac-msgs { flex: 1; overflow-y: auto; padding: 18px; background: var(--adm-bg-alt, #F7F8FA); display: flex; flex-direction: column; gap: 10px; min-width: 0; box-sizing: border-box; }
    .msg { display: flex; flex-direction: column; max-width: 75%; min-width: 0; }
    .msg .who { font-size: 11px; color: var(--adm-muted, #5C677D); margin-bottom: 3px; font-weight: 400; }
    .bubble { padding: 9px 14px; border-radius: 14px; background: #fff; border: 1px solid var(--adm-line, #E3E8F0); white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; line-height: 1.5; color: var(--adm-text, #0A1633); }
    .from-customer { align-self: flex-start; }
    .from-customer .bubble { border-top-left-radius: 4px; }
    .from-bot { align-self: flex-end; align-items: flex-end; }
    .from-bot .bubble { background: rgba(27, 79, 156, 0.08); border-color: rgba(27, 79, 156, 0.22); border-top-right-radius: 4px; }
    .from-admin { align-self: flex-end; align-items: flex-end; }
    .from-admin .bubble { background: var(--adm-navy, #0A1633); border-color: var(--adm-navy, #0A1633); color: #fff; border-top-right-radius: 4px; }
    .sys { align-self: center; font-size: 12px; color: var(--adm-muted, #5C677D); background: #fff; border: 1px solid var(--adm-line, #E3E8F0); padding: 3px 12px; border-radius: 999px; max-width: 100%; text-align: center; }

    .ac-form { display: flex; gap: 10px; padding: 12px 14px; border-top: 1px solid var(--adm-line, #E3E8F0); background: #fff; min-width: 0; box-sizing: border-box; }
    .ac-form input {
      flex: 1; min-width: 0; width: 100%; box-sizing: border-box; border: 1px solid var(--adm-border, #DCE2EC); border-radius: 10px; padding: 10px 14px; font: inherit;
      color: var(--adm-text, #0A1633); transition: border-color .2s ease, box-shadow .2s ease;
    }
    .ac-form button { flex-shrink: 0; }
    .ac-form input:focus { outline: none; border-color: var(--adm-blue, #1B4F9C); box-shadow: 0 0 0 3px rgba(27, 79, 156, 0.12); }
    .hint { padding: 14px 18px; color: var(--adm-muted, #5C677D); margin: 0; border-top: 1px solid var(--adm-line, #E3E8F0); background: #fff; }
    .err { color: var(--adm-danger, #B0102F); background: var(--adm-danger-bg, rgba(176, 16, 47, 0.09)); padding: 8px 18px; font-size: 13px; overflow-wrap: anywhere; }
    .empty { color: var(--adm-muted, #5C677D); padding: 18px; }
    .center { margin: auto; }
    .toast { position: absolute; top: 14px; inset-inline-end: 14px; max-width: calc(100% - 28px); background: var(--adm-navy, #0A1633); color: #fff; padding: 10px 18px; border-radius: 12px; box-shadow: var(--adm-shadow-lg, 0 12px 32px rgba(10, 22, 51, 0.25)); z-index: 10; }

    @media (max-width: 800px) {
      .ac {
        display: flex;
        flex-direction: column;
        height: calc(100dvh - 150px);
        min-height: 460px;
        border-radius: 14px;
      }

      .ac:not(.chat-open) .ac-main { display: none; }
      .ac.chat-open .ac-list { display: none; }

      .ac-list {
        flex: 1 1 auto;
        min-height: 0;
        border-right: none;
      }

      .ac-filters {
        flex-wrap: nowrap;
        overflow-x: auto;
        padding: 10px;
        -webkit-overflow-scrolling: touch;
      }

      .ac-filters button {
        flex-shrink: 0;
        white-space: nowrap;
        font-size: 12px;
        padding: 5px 11px;
      }

      .ac-main {
        flex: 1 1 auto;
        min-height: 0;
      }

      .back-btn {
        display: inline-flex;
      }

      .ac-head {
        padding: 12px;
        gap: 10px;
        flex-direction: column;
        align-items: stretch;
      }

      .ac-head strong {
        font-size: 0.96rem;
      }

      .actions {
        width: 100%;
      }

      .actions button {
        flex: 1 1 auto;
        min-height: 38px;
        padding: 7px 12px;
        font-size: 13px;
        text-align: center;
      }

      .ac-msgs {
        padding: 12px;
        gap: 8px;
      }

      .msg {
        max-width: 88%;
      }

      .ac-form {
        padding: 10px 12px;
        gap: 8px;
      }

      .ac-form input {
        padding: 9px 12px;
        font-size: 14px;
      }

      .ac-form button {
        padding: 9px 14px;
      }

      .hint {
        padding: 12px;
        font-size: 13px;
      }
    }
  `]
})
export class AdminChatComponent implements OnInit, AfterViewChecked {
  readonly svc = inject(AdminChatService);
  @ViewChild('scroller') scroller?: ElementRef<HTMLDivElement>;

  readonly filter = signal<Filter>('all');
  readonly error = signal<string | null>(null);
  readonly mobileShowChat = signal<boolean>(false);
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
    this.mobileShowChat.set(true);
    await this.svc.open(c.id);
  }

  backToList(): void {
    this.mobileShowChat.set(false);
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
