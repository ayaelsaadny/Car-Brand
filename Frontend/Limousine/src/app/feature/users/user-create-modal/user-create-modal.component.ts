import { Component, ChangeDetectionStrategy, inject, input, output, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { UsersService } from '../../../core/services/users.service';
import { ToastService } from '../../../core/services/toast.service';
import { CreateUserRequest, UserItem } from '../../../core/interfaces/api.models';
import { northAmericanPhoneValidator, formatNorthAmericanPhone } from '../../../core/utils/phone.utils';

@Component({
  selector: 'app-user-create-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isOpen()) {
      <div class="modal-backdrop" (click)="onClose()">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3 class="modal-title">{{ 'users.createModalTitle' | transloco }}</h3>
            <button type="button" class="btn-close" (click)="onClose()" aria-label="Close">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>

          @if (errorMessage()) {
            <div class="alert-error">{{ errorMessage() }}</div>
          }

          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="modal-form">
            <div class="form-group">
              <label class="form-label" for="uFullName">{{ 'auth.fullName' | transloco }} *</label>
              <input id="uFullName" type="text" class="form-control" formControlName="fullName" [placeholder]="'auth.fullNamePlaceholder' | transloco" />
            </div>

            <div class="form-group">
              <label class="form-label" for="uEmail">{{ 'auth.email' | transloco }} *</label>
              <input id="uEmail" type="email" class="form-control" formControlName="email" [placeholder]="'auth.emailPlaceholder' | transloco" />
            </div>

            <div class="form-group">
              <label class="form-label" for="uPhone">{{ 'auth.phoneNumber' | transloco }} *</label>
              <input id="uPhone" type="text" class="form-control" formControlName="phoneNumber" [placeholder]="'auth.phonePlaceholder' | transloco" />
            </div>

            <div class="form-group">
              <label class="form-label" for="uPassword">{{ 'users.password' | transloco }} *</label>
              <input id="uPassword" type="password" class="form-control" formControlName="password" [placeholder]="'users.passwordPlaceholder' | transloco" />
            </div>

            <div class="form-row">
              <div class="form-group flex-1">
                <label class="form-label" for="uRole">{{ 'users.roleLabel' | transloco }} *</label>
                <select id="uRole" class="form-control" formControlName="role">
                  <option value="Customer">{{ 'users.roleCustomer' | transloco }}</option>
                  <option value="Employee">{{ 'users.roleEmployee' | transloco }}</option>
                  <option value="Admin">{{ 'users.roleAdmin' | transloco }}</option>
                </select>
              </div>
              <div class="form-group flex-1 toggle-wrap">
                <label class="checkbox-label">
                  <input type="checkbox" formControlName="isActive" />
                  <span>{{ 'users.active' | transloco }}</span>
                </label>
              </div>
            </div>

            <div class="modal-footer">
              <button type="button" class="btn-secondary" (click)="onClose()">{{ 'common.cancel' | transloco }}</button>
              <button type="submit" class="btn-primary" [disabled]="saving()">
                @if (saving()) {
                  <span>{{ 'common.loading' | transloco }}</span>
                } @else {
                  <span>{{ 'common.save' | transloco }}</span>
                }
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
  styles: [`
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(10, 31, 68, 0.55);
      backdrop-filter: blur(4px);
      z-index: 1200;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .modal-card {
      width: 100%;
      max-width: 500px;
      background: #ffffff;
      border-radius: 16px;
      border: 1px solid #dfe6f1;
      box-shadow: 0 24px 60px rgba(10, 31, 68, 0.25);
      overflow: hidden;
    }

    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 18px 24px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }

    .modal-title {
      margin: 0;
      font-size: 1.1rem;
      font-weight: 700;
      color: #0a1f44;
    }

    .btn-close {
      border: none;
      background: transparent;
      color: #64748b;
      cursor: pointer;
      padding: 4px;
      border-radius: 6px;
    }

    .btn-close:hover {
      color: #0a1f44;
      background: #e2e8f0;
    }

    .alert-error {
      margin: 16px 24px 0;
      padding: 10px 14px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      border-radius: 8px;
      font-size: 0.85rem;
    }

    .modal-form {
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .form-row {
      display: flex;
      gap: 14px;
      align-items: flex-end;
    }

    .flex-1 {
      flex: 1;
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .form-label {
      font-size: 0.84rem;
      font-weight: 600;
      color: #0a1f44;
    }

    .form-control {
      padding: 9px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
      color: #0a1f44;
      font-size: 0.9rem;
    }

    .form-control:focus {
      outline: none;
      border-color: #92701F;
      box-shadow: 0 0 0 3px rgba(146, 112, 31, 0.12);
    }

    .toggle-wrap {
      padding-bottom: 10px;
    }

    .checkbox-label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.9rem;
      font-weight: 600;
      color: #0a1f44;
      cursor: pointer;
    }

    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
    }

    .btn-secondary {
      padding: 9px 16px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0a1f44;
      font-weight: 600;
      cursor: pointer;
    }

    .btn-primary {
      padding: 9px 18px;
      border-radius: 8px;
      border: none;
      background: #92701F;
      color: #ffffff;
      font-weight: 600;
      cursor: pointer;
    }

    .btn-primary:hover:not(:disabled) {
      background: #735817;
    }

    .btn-primary:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  `]
})
export class UserCreateModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly usersService = inject(UsersService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  isOpen = input<boolean>(false);
  created = output<UserItem>();
  closed = output<void>();

  readonly saving = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form: FormGroup = this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    phoneNumber: ['', [Validators.required, northAmericanPhoneValidator()]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    role: ['Customer', [Validators.required]],
    isActive: [true]
  });

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.form.reset({
          fullName: '',
          email: '',
          phoneNumber: '',
          password: '',
          role: 'Customer',
          isActive: true
        });
        this.errorMessage.set(null);
      }
    });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);

    const val = this.form.value;
    const payload: CreateUserRequest = {
      fullName: val.fullName.trim(),
      email: val.email.trim(),
      phoneNumber: formatNorthAmericanPhone(val.phoneNumber.trim()),
      password: val.password,
      role: val.role,
      isActive: Boolean(val.isActive)
    };

    this.usersService.createUser(payload).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.toast.success(this.transloco.translate('users.createSuccess'));
        this.created.emit(res.data);
      },
      error: (err: any) => {
        this.saving.set(false);
        const msg = err?.error?.message || this.transloco.translate('users.createError');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }

  onClose(): void {
    this.closed.emit();
  }
}
