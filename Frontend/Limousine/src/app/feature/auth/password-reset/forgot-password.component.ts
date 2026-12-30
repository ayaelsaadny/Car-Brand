import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { API_URL } from '../../../core/tokens/api-url.token';
import { LanguageService } from '../../../core/services/language.service';

@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './password-reset.css',
  template: `
    <div class="wrap"><div class="card">
      <h1>{{ fr ? 'Mot de passe oublié' : 'Forgot password' }}</h1>
      @if (sent()) {
        <p>{{ fr ? 'Si ce courriel a un compte, un lien vient d’être envoyé.' : 'If this email has an account, a reset link has been sent.' }}</p>
      } @else {
        <form (ngSubmit)="send()">
          <div class="field"><input type="email" name="email" [(ngModel)]="email" required email autocomplete="email" [placeholder]="fr ? 'Courriel' : 'Email'" /></div>
          @if (error()) { <span class="warn">{{ error() }}</span> }
          <button class="go" type="submit" [disabled]="busy()">{{ fr ? 'Envoyer le lien' : 'Send reset link' }}</button>
        </form>
      }
      <a [routerLink]="['/', lang, 'auth', 'login']">{{ fr ? 'Retour à la connexion' : 'Back to sign in' }}</a>
    </div></div>`
})
export class ForgotPasswordComponent {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly language = inject(LanguageService);
  email = '';
  readonly sent = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  get lang() { return this.language.currentLang(); }
  get fr() { return this.lang === 'fr'; }

  send(): void {
    if (!this.email.trim()) return;
    this.busy.set(true);
    this.error.set('');
    this.http.post(`${this.apiUrl}/PasswordReset/forgot`, { email: this.email.trim(), language: this.lang }).subscribe({
      next: () => this.sent.set(true),
      error: () => {
        this.busy.set(false);
        this.error.set(this.fr ? 'Envoi impossible. Vérifiez le courriel ou réessayez plus tard.' : 'Could not send. Check the email or try again later.');
      }
    });
  }
}
