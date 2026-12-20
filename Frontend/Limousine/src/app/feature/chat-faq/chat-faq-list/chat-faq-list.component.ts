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
    .page { max-width: 900px; margin: 0 auto; padding: 24px 16px 64px; }
    .page-head { display: flex; gap: 16px; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; margin-bottom: 16px; }
    h1 { margin: 0 0 4px; font-size: 1.5rem; }
    .hint, .muted { color: #6b645a; font-size: .9rem; margin: 0; }
    .search { width: 100%; padding: 10px 12px; border: 1px solid #d9d3c7; border-radius: 8px; margin-bottom: 16px; font: inherit; box-sizing: border-box; }
    .list { display: grid; gap: 12px; }
    .card { background: #fff; border: 1px solid #e6e0d4; border-radius: 12px; padding: 14px 16px; }
    .card.inactive { opacity: .6; }
    .card h3 { margin: 8px 0 4px; font-size: 1rem; }
    .card h4 { margin: 8px 0 4px; font-size: .95rem; }
    .card p { margin: 0; white-space: pre-wrap; }
    .card-top { display: flex; gap: 8px; align-items: center; }
    .spacer { flex: 1; }
    .tag { background: #f1ead8; color: #6e5410; border-radius: 999px; padding: 2px 10px; font-size: .75rem; }
    .tag.off { background: #eee; color: #555; }
    details { margin-top: 8px; font-size: .9rem; }
    summary { cursor: pointer; color: #6b645a; }
    .btn { border: 1px solid #cfc7b6; background: #fff; border-radius: 8px; padding: 8px 14px; cursor: pointer; font: inherit; }
    .btn.primary { background: #b8923a; border-color: #b8923a; color: #fff; }
    .btn.danger { background: #b3261e; border-color: #b3261e; color: #fff; }
    .btn:disabled { opacity: .6; cursor: default; }
    .link { background: none; border: 0; color: #6e5410; cursor: pointer; font: inherit; text-decoration: underline; padding: 0 4px; }
    .link.danger { color: #b3261e; }
    .alert { border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; font-size: .9rem; }
    .alert.error { background: #fdecea; color: #8a1c14; }
    .alert.ok { background: #e8f5e9; color: #1b5e20; }
    .backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 900; }
    .modal { position: fixed; z-index: 901; top: 50%; left: 50%; transform: translate(-50%, -50%);
             width: min(620px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto;
             background: #fff; border-radius: 14px; padding: 20px; box-sizing: border-box; }
    .modal.small { width: min(440px, calc(100vw - 24px)); }
    .modal h2 { margin: 0 0 12px; font-size: 1.2rem; }
    .modal label { display: block; font-size: .85rem; color: #4a443b; margin-bottom: 10px; }
    .modal input[type=text], .modal textarea { display: block; width: 100%; margin-top: 4px; padding: 9px 10px;
             border: 1px solid #d9d3c7; border-radius: 8px; font: inherit; box-sizing: border-box; }
    .modal label.check { display: flex; gap: 8px; align-items: center; }
    .actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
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