import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Steps, payment methods, policy numbers and receipt chips. Text lives in en.json / fr.json under "billing". */
const STEPS = ['book', 'reminder', 'ride', 'pay'] as const;
const METHODS = ['visa', 'mastercard', 'amex', 'debit'] as const;
const POLICIES = ['free', 'late', 'wait'] as const;
const RECEIPT = ['when', 'route', 'fare', 'method'] as const;

@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './billing.component.html',
  styleUrl: './billing.component.css'
})
export class BillingComponent {
  /** Passed from home.component.html, same as <app-help> */
  readonly whatsappUrl = input('');
  readonly email = input('');

  readonly steps = STEPS;
  readonly methods = METHODS;
  readonly policies = POLICIES;
  readonly receipt = RECEIPT;

  readonly termsOpen = signal(false);

  toggleTerms(): void {
    this.termsOpen.update(v => !v);
  }

  /** Smooth scroll to the contact block of the home page */
  goToContact(ev: Event): void {
    ev.preventDefault();
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
  }
}