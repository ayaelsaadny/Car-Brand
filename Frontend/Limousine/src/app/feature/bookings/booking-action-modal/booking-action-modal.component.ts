import { Component, ChangeDetectionStrategy, inject, input, output, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { BookingRequestItem, SendQuoteResult } from '../../../core/interfaces/api.models';

export type BookingActionType = 'accept' | 'reject' | 'complete' | 'cancel' | 'quote';

@Component({
  selector: 'app-booking-action-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    TranslocoPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking-action-modal.component.html',
  styleUrls: ['./booking-action-modal.component.css']
})
export class BookingActionModalComponent {
  private readonly fb = inject(FormBuilder);

  booking = input<BookingRequestItem | null>(null);
  actionType = input<BookingActionType | null>(null);
  isOpen = input<boolean>(false);
  isLoading = input<boolean>(false);
  /** Filled by the parent after a quote was sent: shows the link / WhatsApp panel. */
  quoteResult = input<SendQuoteResult | null>(null);
  currency = input<string>('CAD');

  confirmed = output<{ type: BookingActionType; reason?: string; notes?: string; price?: number; language?: 'en' | 'fr'; sendEmail?: boolean }>();
  closed = output<void>();

  readonly copied = signal<boolean>(false);
  /** how the admin chose to send the quote */
  readonly sendMode = signal<'email' | 'whatsapp' | 'both'>('email');
  private waOpenedFor: SendQuoteResult | null = null;

  readonly form: FormGroup = this.fb.group({
    reason: ['', [Validators.maxLength(500)]],
    notes: ['', [Validators.maxLength(1000)]],
    price: [null, [Validators.min(1), Validators.max(100000)]],
    language: ['en'],
    sendEmail: [true]
  });

  // A package booking cannot be accepted without a price. On a quote the price is optional.
  get priceRequired(): boolean {
    return this.actionType() === 'accept' && !!this.booking()?.packageId;
  }

  get showPriceField(): boolean {
    return this.actionType() === 'quote' || this.priceRequired;
  }

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.copied.set(false);
        const b = this.booking();
        this.sendMode.set(this.hasRealEmail(b) ? 'email' : 'whatsapp');
        this.form.reset({
          reason: '',
          notes: '',
          price: this.actionType() === 'quote' && b?.estimatedPrice ? b.estimatedPrice : null,
          language: 'en',
          sendEmail: this.hasRealEmail(b)
        });
      }
    });
  }

  hasRealEmail(b: BookingRequestItem | null): boolean {
    const e = (b?.customerEmail || '').trim().toLowerCase();
    return !!e && e.includes('@') && e !== 'guest@limousine.com';
  }

  get customerHasEmail(): boolean {
    return this.hasRealEmail(this.booking());
  }
  /** After "Send on WhatsApp": open WhatsApp with the message as soon as the link exists. */
  private readonly openWhatsAppEffect = effect(() => {
    const r = this.quoteResult();
    if (!r || this.sendMode() === 'email' || this.waOpenedFor === r) return;
    this.waOpenedFor = r;
    const url = this.whatsappUrl;
    if (url && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
  });

  submitQuote(mode: 'email' | 'whatsapp' | 'both'): void {
    this.sendMode.set(mode);
    this.form.patchValue({ sendEmail: mode !== 'whatsapp' });
    this.onSubmit();
  }
  onSubmit(): void {
    const type = this.actionType();
    if (!type) return;

    const val = this.form.value;
    const rawPrice = val.price === null || val.price === '' || val.price === undefined ? null : Number(val.price);
    const priceControl = this.form.get('price');
    if (this.priceRequired && !(rawPrice && rawPrice > 0)) {
      priceControl?.markAsTouched();
      return;
    }
    if (priceControl?.invalid) {
      priceControl.markAsTouched();
      return;
    }
    this.confirmed.emit({
      type,
      reason: val.reason?.trim() || undefined,
      notes: val.notes?.trim() || undefined,
      price: (type === 'accept' || type === 'quote') && rawPrice && rawPrice > 0 ? rawPrice : undefined,
      language: type === 'quote' ? (val.language === 'fr' ? 'fr' : 'en') : undefined,
      sendEmail: type === 'quote' ? !!val.sendEmail : undefined
    });
  }

  // ===== Quote result panel =====
  get whatsappUrl(): string | null {
    const r = this.quoteResult();
    const b = this.booking();
    if (!r || !b) return null;
    const phone = (b.customerPhone || '').replace(/\D/g, '');
    if (!phone) return null;

    const fr = this.form.value.language === 'fr';
    const name = (b.customerName || '').trim().split(' ')[0];
    const amount = r.booking?.estimatedPrice;
    const note = (this.form.value.notes || '').trim();
    const lines = fr
      ? [
          `Bonjour ${name},`,
          '',
          'D\u00e9tails de votre r\u00e9servation :',
          '',
          `N\u00b0 de r\u00e9servation : ${b.bookingReference}`,
          ...(amount ? [`Prix : ${amount} ${this.currency()}`] : []),
          '',
          'Pour confirmer votre r\u00e9servation, veuillez ouvrir ce lien :',
          r.quoteUrl,
          ...(note ? ['', note] : []),
          '',
          'Merci,',
          'OUDY Limousine'
        ]
      : [
          `Hello ${name},`,
          '',
          'Your booking details:',
          '',
          `Booking No: ${b.bookingReference}`,
          ...(amount ? [`Price: ${amount} ${this.currency()}`] : []),
          '',
          'To confirm your booking, please open this link:',
          r.quoteUrl,
          ...(note ? ['', note] : []),
          '',
          'Thank you,',
          'OUDY Limousine'
        ];
    const text = lines.join('\n');
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  }

  copyLink(): void {
    const url = this.quoteResult()?.quoteUrl;
    if (!url || typeof navigator === 'undefined') return;
    navigator.clipboard.writeText(url).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 3000);
    });
  }

  onClose(): void {
    this.closed.emit();
  }
}
