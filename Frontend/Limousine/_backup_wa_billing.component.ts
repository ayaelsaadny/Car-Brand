import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Steps and policy numbers. Text lives in en.json / fr.json under "billing". */
const STEPS = ['book', 'reminder', 'ride', 'pay'] as const;
const POLICIES = ['free', 'late', 'wait'] as const;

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
  readonly policies = POLICIES;
}