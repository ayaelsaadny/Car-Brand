import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { API_URL } from '../../../core/tokens/api-url.token';
import { LanguageService } from '../../../core/services/language.service';

@Component({
  selector: 'app-reset-password',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './password-reset.css',
  template: `
    <div class="wrap"><div class="card">
      <h1>{{ fr ? 'Nouveau mot de passe' : 'New password' }}</h1>
      @if (done()) {
        <p>{{ fr ? 'Mot de passe modifié. Vous pouvez vous connecter.' : 'Password changed. You can sign in now.' }}</p>
      } @else {
        <form (ngSubmit)="save()">
          <div class="field">
            <input [type]="show() ? 'text' : 'password'" name="password" [(ngModel)]="password" autocomplete="new-password" [placeholder]="fr ? 'Nouveau mot de passe' : 'New password'" />
            <button type="button" class="eye" (click)="show.set(!show())" aria-label="Show password">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>@if (show()) {<line x1="3" y1="3" x2="21" y2="21"/>}</svg>
            </button>
          </div>
          @if (password && !strong) { <span class="warn">{{ fr ? 'Au moins 12 caractères, avec majuscules, minuscules, un chiffre et un symbole.' : 'At least 12 characters, with uppercase and lowercase letters, a number and a symbol.' }}</span> }
          <div class="field"><input [type]="show() ? 'text' : 'password'" name="confirm" [(ngModel)]="confirm" autocomplete="new-password" [placeholder]="fr ? 'Confirmer le mot de passe' : 'Confirm password'" /></div>
          @if (confirm && confirm !== password) { <span class="warn">{{ fr ? 'Les mots de passe ne correspondent pas.' : 'Passwords do not match.' }}</span> }
          @if (error()) { <span class="warn">{{ error() }}</span> }
          <button class="go" type="submit" [disabled]="busy()">{{ fr ? 'Enregistrer' : 'Save password' }}</button>
        </form>
      }
      <a [routerLink]="['/', lang, 'auth', 'login']">{{ fr ? 'Connexion' : 'Sign in' }}</a>
    </div></div>`
})
export class ResetPasswordComponent {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly language = inject(LanguageService);
  private readonly token = inject(ActivatedRoute).snapshot.fragment ?? '';
  password = '';
  confirm = '';
  readonly show = signal(false);
  readonly done = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  get lang() { return this.language.currentLang(); }
  get fr() { return this.lang === 'fr'; }
  get strong() { return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,100}$/.test(this.password); }

  save(): void {
    if (!this.strong || this.password !== this.confirm) return;
    this.busy.set(true);
    this.error.set('');
    this.http.post(`${this.apiUrl}/PasswordReset/reset`, { token: this.token, newPassword: this.password }).subscribe({
      next: () => this.done.set(true),
      error: () => {
        this.busy.set(false);
        this.error.set(this.fr ? 'Ce lien est invalide ou expiré. Demandez-en un nouveau.' : 'This link is invalid or has expired. Ask for a new one.');
      }
    });
  }
}
