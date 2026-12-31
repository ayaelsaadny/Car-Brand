import { Component, ChangeDetectionStrategy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminChatFaqService, ChatFaq, ChatFaqRequest } from '../../../core/services/admin-chat-faq.service';

interface FaqForm {
  category: string;
  questionEn: string;
  questionFr: string;
  answerEn: string;
  answerFr: string;
  isActive: boolean;
}

const emptyForm = (): FaqForm => ({
  category: '',
  questionEn: '',
  questionFr: '',
  answerEn: '',
  answerFr: '',
  isActive: true
});

@Component({
  selector: 'app-chat-faq-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <h1>Chat FAQ</h1>
          <p class="hint">
            Questions and answers the chat assistant can use. Changes apply on the next chat message.
            Anything not covered here is handed over to the driver.
          </p>
        </div>
        <button class="btn primary" (click)="openCreate()">+ Add question</button>
      </header>

      @if (errorMessage()) { <div class="alert error">{{ errorMessage() }}</div> }
      @if (successMessage()) { <div class="alert ok">{{ successMessage() }}</div> }

      <input class="search" type="search" placeholder="Search questions or answers..."
             [ngModel]="search()" (ngModelChange)="search.set($event)" />

      @if (loading()) {
        <p class="muted">Loading...</p>
      } @else if (filtered().length === 0) {
        <p class="muted">No entries yet. Click "Add question" to create the first one.</p>
      } @else {
        <div class="list">
          @for (f of filtered(); track f.id) {
            <article class="card" [class.inactive]="!f.isActive">
              <div class="card-top">
                <span class="tag">{{ f.category || 'general' }}</span>
                @if (!f.isActive) { <span class="tag off">Hidden from the bot</span> }
                <span class="spacer"></span>
                <button class="link" (click)="openEdit(f)">Edit</button>
                <button class="link danger" (click)="askDelete(f)">Delete</button>
              </div>
              <h3>{{ f.questionEn }}</h3>
              <p>{{ f.answerEn }}</p>
              @if (f.questionFr || f.answerFr) {
                <details>
                  <summary>French version</summary>
                  <h4>{{ f.questionFr || '(no French question)' }}</h4>
                  <p>{{ f.answerFr || '(no French answer: the English answer will be used)' }}</p>
                </details>
              }
            </article>
          }
        </div>
      }

      @if (isFormOpen()) {
        <div class="backdrop" (click)="closeForm()"></div>
        <div class="modal" role="dialog" aria-modal="true">
          <h2>{{ editing() ? 'Edit question' : 'Add question' }}</h2>

          <label>Category (optional)
            <input type="text" maxlength="50" [(ngModel)]="form.category" placeholder="booking, pricing, payment..." />
          </label>
          <label>Question (English) *
            <input type="text" maxlength="300" [(ngModel)]="form.questionEn" />
          </label>
          <label>Answer (English) *
            <textarea rows="4" maxlength="2000" [(ngModel)]="form.answerEn"></textarea>
          </label>
          <label>Question (French)
            <input type="text" maxlength="300" [(ngModel)]="form.questionFr" />
          </label>
          <label>Answer (French)
            <textarea rows="4" maxlength="2000" [(ngModel)]="form.answerFr"></textarea>
          </label>
          <label class="check">
            <input type="checkbox" [(ngModel)]="form.isActive" />
            Active (the bot can use this answer)
          </label>

          @if (formError()) { <div class="alert error">{{ formError() }}</div> }

          <div class="actions">
            <button class="btn" (click)="closeForm()" [disabled]="saving()">Cancel</button>
            <button class="btn primary" (click)="save()" [disabled]="saving()">
              {{ saving() ? 'Saving...' : 'Save' }}
            </button>
          </div>
        </div>
      }

      @if (deleting()) {
        <div class="backdrop" (click)="deleting.set(null)"></div>
        <div class="modal small" role="dialog" aria-modal="true">
          <h2>Delete this question?</h2>
          <p>"{{ deleting()!.questionEn }}"</p>
          <p class="muted">The bot will no longer be able to answer it. You can also just untick "Active" to hide it.</p>
          <div class="actions">
            <button class="btn" (click)="deleting.set(null)">Cancel</button>
            <button class="btn danger" (click)="confirmDelete()">Delete</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .page { max-width: 1000px; margin: 0 auto; padding: 24px 16px 64px; color: var(--adm-text, #0A1633); }

    .page-head {
      display: flex; gap: 16px; justify-content: space-between; align-items: center; flex-wrap: wrap;
      background: #fff; border: 1px solid var(--adm-line, #E3E8F0); border-radius: 16px;
      box-shadow: var(--adm-shadow, 0 4px 18px rgba(10, 22, 51, 0.05));
      padding: 24px 28px; margin-bottom: 20px;
    }
    h1 {
      margin: 0 0 6px; font-size: 1.6rem; font-weight: 700; color: var(--adm-navy, #0A1633);
      font-family: var(--font-display, 'Marcellus', sans-serif);
    }
    .hint, .muted { color: var(--adm-muted, #5C677D); font-size: .92rem; margin: 0; line-height: 1.6; }
    .page-head > div { flex: 1; min-width: 260px; }

    .search {
      width: 100%; padding: 12px 14px; border: 1px solid var(--adm-border, #DCE2EC); border-radius: 12px;
      margin-bottom: 18px; font: inherit; box-sizing: border-box; background: #fff; color: var(--adm-text, #0A1633);
      transition: border-color .2s ease, box-shadow .2s ease;
    }
    .search:focus { outline: none; border-color: var(--adm-blue, #1B4F9C); box-shadow: 0 0 0 3px rgba(27, 79, 156, 0.12); }

    .list { display: grid; gap: 14px; }
    .card {
      background: #fff; border: 1px solid var(--adm-line, #E3E8F0); border-radius: var(--adm-radius, 14px);
      box-shadow: var(--adm-shadow, 0 4px 18px rgba(10, 22, 51, 0.05)); padding: 16px 20px;
      transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease;
    }
    .card:hover { transform: translateY(-2px); box-shadow: var(--adm-shadow-lg, 0 12px 32px rgba(10, 22, 51, 0.1)); border-color: rgba(201, 165, 92, 0.55); }
    .card.inactive { opacity: .6; }
    .card h3 { margin: 10px 0 6px; font-size: 1.05rem; font-weight: 700; color: var(--adm-navy, #0A1633); }
    .card h4 { margin: 10px 0 4px; font-size: .95rem; color: var(--adm-navy, #0A1633); }
    .card p { margin: 0; white-space: pre-wrap; color: var(--adm-muted, #5C677D); line-height: 1.6; }
    .card-top { display: flex; gap: 10px; align-items: center; }
    .spacer { flex: 1; }

    .tag {
      background: var(--adm-gold-soft, rgba(201, 165, 92, 0.14)); border: 1px solid rgba(201, 165, 92, 0.4);
      color: #8A6920; border-radius: 999px; padding: 2px 12px; font-size: .75rem; font-weight: 700;
    }
    .tag.off { background: var(--adm-bg-alt, #F7F8FA); border-color: var(--adm-border, #DCE2EC); color: var(--adm-muted, #5C677D); }

    details { margin-top: 10px; font-size: .9rem; }
    summary { cursor: pointer; color: var(--adm-blue, #1B4F9C); font-weight: 600; }

    .btn {
      border: 1px solid var(--adm-border, #DCE2EC); background: #fff; color: var(--adm-navy, #0A1633);
      border-radius: 10px; padding: 9px 18px; cursor: pointer; font: inherit; font-weight: 600;
      transition: all .2s ease;
    }
    .btn:hover:not(:disabled) { background: var(--adm-bg-alt, #F7F8FA); border-color: var(--adm-blue, #1B4F9C); color: var(--adm-blue, #1B4F9C); transform: translateY(-1px); }
    .btn.primary {
      background: linear-gradient(135deg, var(--adm-red, #B0102F), var(--adm-red-600, #8D0C25)); color: #fff;
      border-color: rgba(176, 16, 47, 0.3); box-shadow: 0 4px 14px rgba(176, 16, 47, 0.28); font-weight: 700;
    }
    .btn.primary:hover:not(:disabled) { background: var(--adm-red-600, #8D0C25); color: #fff; border-color: rgba(176, 16, 47, 0.3); box-shadow: 0 6px 20px rgba(176, 16, 47, 0.38); }
    .btn.danger { background: var(--adm-red-600, #8D0C25); border-color: var(--adm-red-600, #8D0C25); color: #fff; }
    .btn.danger:hover:not(:disabled) { background: var(--adm-red, #B0102F); border-color: var(--adm-red, #B0102F); color: #fff; }
    .btn:disabled { opacity: .6; cursor: default; }

    .link { background: none; border: 0; color: var(--adm-blue, #1B4F9C); cursor: pointer; font: inherit; font-weight: 600; padding: 0 6px; }
    .link:hover { text-decoration: underline; }
    .link.danger { color: var(--adm-red, #B0102F); }

    .alert { border-radius: 10px; padding: 10px 14px; margin-bottom: 14px; font-size: .9rem; }
    .alert.error { background: var(--adm-danger-bg, rgba(176, 16, 47, 0.09)); border: 1px solid var(--adm-danger-border, rgba(176, 16, 47, 0.24)); color: var(--adm-danger, #B0102F); }
    .alert.ok { background: var(--adm-success-bg, rgba(22, 163, 74, 0.1)); border: 1px solid var(--adm-success-border, rgba(22, 163, 74, 0.25)); color: var(--adm-success, #15803D); }

    .backdrop { position: fixed; inset: 0; background: rgba(10, 22, 51, .55); z-index: 900; }
    .modal {
      position: fixed; z-index: 901; top: 50%; left: 50%; transform: translate(-50%, -50%);
      width: min(620px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto;
      background: #fff; border: 1px solid var(--adm-line, #E3E8F0); border-radius: 16px;
      box-shadow: var(--adm-shadow-lg, 0 12px 32px rgba(10, 22, 51, 0.1)); padding: 24px; box-sizing: border-box;
    }
    .modal.small { width: min(440px, calc(100vw - 24px)); }
    .modal h2 { margin: 0 0 14px; font-size: 1.2rem; color: var(--adm-navy, #0A1633); font-family: var(--font-display, 'Marcellus', sans-serif); }
    .modal label { display: block; font-size: .85rem; font-weight: 600; color: var(--adm-navy, #0A1633); margin-bottom: 12px; }
    .modal input[type=text], .modal textarea {
      display: block; width: 100%; margin-top: 5px; padding: 10px 12px; font: inherit; font-weight: 400; box-sizing: border-box;
      border: 1px solid var(--adm-border, #DCE2EC); border-radius: 10px; background: #fff; color: var(--adm-text, #0A1633);
      transition: border-color .2s ease, box-shadow .2s ease;
    }
    .modal input[type=text]:focus, .modal textarea:focus { outline: none; border-color: var(--adm-blue, #1B4F9C); box-shadow: 0 0 0 3px rgba(27, 79, 156, 0.12); }
    .modal label.check { display: flex; gap: 8px; align-items: center; font-weight: 500; }
    .actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 16px; }
  `]
})
export class ChatFaqListComponent implements OnInit {
  private readonly service = inject(AdminChatFaqService);

  readonly items = signal<ChatFaq[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly search = signal('');
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly formError = signal<string | null>(null);

  readonly isFormOpen = signal(false);
  readonly editing = signal<ChatFaq | null>(null);
  readonly deleting = signal<ChatFaq | null>(null);

  form: FaqForm = emptyForm();

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    if (!q) return this.items();
    return this.items().filter(f =>
      [f.questionEn, f.questionFr, f.answerEn, f.answerFr, f.category]
        .some(v => (v ?? '').toLowerCase().includes(q)));
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.service.getAll().subscribe({
      next: res => {
        this.items.set(res.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Could not load the FAQ. Please try again.');
        this.loading.set(false);
      }
    });
  }

  openCreate(): void {
    this.editing.set(null);
    this.form = emptyForm();
    this.formError.set(null);
    this.isFormOpen.set(true);
  }

  openEdit(f: ChatFaq): void {
    this.editing.set(f);
    this.form = {
      category: f.category ?? '',
      questionEn: f.questionEn,
      questionFr: f.questionFr ?? '',
      answerEn: f.answerEn,
      answerFr: f.answerFr ?? '',
      isActive: f.isActive
    };
    this.formError.set(null);
    this.isFormOpen.set(true);
  }

  closeForm(): void {
    if (this.saving()) return;
    this.isFormOpen.set(false);
  }

  save(): void {
    const questionEn = this.form.questionEn.trim();
    const answerEn = this.form.answerEn.trim();
    if (questionEn.length < 3 || answerEn.length < 3) {
      this.formError.set('The English question and answer are required.');
      return;
    }

    const body: ChatFaqRequest = {
      category: this.form.category.trim() || null,
      questionEn,
      questionFr: this.form.questionFr.trim() || null,
      answerEn,
      answerFr: this.form.answerFr.trim() || null,
      isActive: this.form.isActive
    };

    const current = this.editing();
    const request$ = current ? this.service.update(current.id, body) : this.service.create(body);

    this.saving.set(true);
    this.formError.set(null);
    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.isFormOpen.set(false);
        this.flash(current ? 'Question updated.' : 'Question added.');
        this.load();
      },
      error: () => {
        this.saving.set(false);
        this.formError.set('Could not save. Check the fields and try again.');
      }
    });
  }

  askDelete(f: ChatFaq): void {
    this.deleting.set(f);
  }

  confirmDelete(): void {
    const target = this.deleting();
    if (!target) return;

    this.service.remove(target.id).subscribe({
      next: () => {
        this.deleting.set(null);
        this.flash('Question deleted.');
        this.load();
      },
      error: () => {
        this.deleting.set(null);
        this.errorMessage.set('Could not delete this question.');
      }
    });
  }

  private flash(message: string): void {
    this.errorMessage.set(null);
    this.successMessage.set(message);
    setTimeout(() => this.successMessage.set(null), 3000);
  }
}