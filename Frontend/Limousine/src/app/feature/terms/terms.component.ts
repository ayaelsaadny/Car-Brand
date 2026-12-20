import { Component, HostListener, afterNextRender, input, signal } from '@angular/core';

/** string = paragraph, string[] = bullet list, { h } = sub-heading */
type Block = string | string[] | { h: string };
interface Terms {
  title: string;
  intro: string[];
  sections: { title: string; blocks: Block[] }[];
}

// Full client text. It is separate from help.faq: when a rule changes, update both.
const EN: Terms = {
  title: 'Terms & Conditions',
  intro: [
    'OUDY Limousine',
    'Welcome to OUDY Limousine. We strive to provide luxury and professional transportation services, while adhering to the highest standards of comfort, safety and quality. Please read the following terms and conditions carefully, as they govern the use of our services and the completion of bookings.'
  ],
  sections: [
    { title: 'Bookings and Trip Confirmation', blocks: [[
      'Bookings are made by contacting OUDY Limousine directly through the available means of communication.',
      'The customer must provide correct and complete information about the trip, including the departure time, location, destination, and number of passengers and pieces of luggage.',
      'A booking is not considered confirmed until the company has approved it and confirmed the service details and price.',
      'All bookings are subject to the availability of vehicles and drivers.',
      'The customer may be asked to pay an amount in advance to confirm the booking and reserve the vehicle and driver.'
    ]] },
    { title: 'Payment Policy', blocks: [[
      'The company has the right to request an advance payment to confirm the booking, and the customer is informed of its amount before the booking is confirmed.',
      'The remaining trip fare is paid directly to the driver at the end of the service, unless a different arrangement has been agreed in advance.',
      'Payments are accepted through the payment methods available at the company.',
      'Additional fees may apply to extra stops or changes to the trip route, and the customer is informed of the cost before the changes are carried out whenever possible.',
      'Applicable taxes are added in accordance with the laws in force in Quebec.',
      'Gratuity is not included in the trip price and is at the customer’s discretion.'
    ]] },
    { title: 'Cancellation and Refund Policy', blocks: [[
      'The customer may be asked to pay an amount in advance to confirm the booking and reserve the vehicle and driver.',
      'If you wish to cancel a booking, please notify the company as soon as possible, and no later than one hour before the trip.',
      'Each cancellation request is reviewed separately in accordance with the laws in force in the province of Quebec.',
      'If the cancellation is made after the permitted time, that is, less than one hour before the trip, the company may deduct the amounts legally due as a result of the cancellation and of reserving a vehicle and driver for the trip, and will return any remaining balance of the advance payment to the customer, if any.',
      'This policy applies to all types of bookings and services offered by OUDY Limousine.'
    ]] },
    { title: 'Waiting Policy', blocks: [
      'OUDY Limousine is committed to punctuality and to providing a comfortable and well-organized experience for all customers.',
      { h: 'First: Airport transfer services (to and from airports)' },
      [
        'We offer up to 45 minutes of free waiting time for international and domestic flights.',
        'The waiting period begins when the plane lands, according to the flight information.',
        'After the free waiting period ends, additional waiting fees are charged according to the company’s applicable rate, which is $1.36 CAD per minute.'
      ],
      { h: 'Second: Standard bookings' },
      [
        'The company provides 15 minutes of free waiting time from the pick-up time specified in the booking.',
        'After the free period ends, additional waiting fees are charged according to the applicable rate, which is $1.36 CAD per minute.'
      ],
      { h: 'Third: Hourly bookings' },
      [
        'Service time is counted from the time agreed in the booking.',
        'Any time extension is subject to the company’s approval, and additional fees apply according to the agreed rate, which is $1.36 CAD per minute.'
      ],
      { h: 'Fourth: No-show' },
      ['If the customer does not show up and cannot be reached after the free waiting period ends, the booking is handled according to the cancellation and refund policy and the laws in force in Quebec.']
    ] },
    { title: 'Number of Passengers and Luggage', blocks: [[
      'The maximum number of passengers permitted for the vehicle type must be respected.',
      'The customer must provide accurate information about the number and size of bags when booking.',
      'The company reserves the right to refuse to carry any luggage that exceeds the safe and permitted capacity of the vehicle.'
    ]] },
    { title: 'Safety and Conduct in the Vehicle', blocks: [[
      'OUDY Limousine is committed to providing a safe and comfortable environment for all passengers.',
      'Passengers must comply with safety rules and the driver’s instructions.',
      'Any behaviour that may endanger the safety of the passengers, the driver or the vehicle is prohibited.',
      'The customer is responsible for any material damage resulting from misuse or unacceptable behaviour by the customer or those accompanying them, in accordance with the laws in force.'
    ]] },
    { title: 'Additional Stops and Route Changes', blocks: [[
      'The trip is carried out according to the route and destination agreed when the booking was confirmed.',
      'Any request to add stops, change the destination or modify the trip route must be communicated to the driver or the company.',
      'Changes are subject to the company’s approval and may involve additional fees, which are explained to the customer in advance whenever possible.'
    ]] },
    { title: 'Punctuality and Delays', blocks: [[
      'OUDY Limousine does its utmost to keep to the agreed pick-up and arrival times.',
      'Some delays may occur due to traffic congestion, accidents, road closures, weather conditions or other circumstances beyond the company’s control.',
      'The company is not liable for delays resulting from these circumstances, to the extent permitted by applicable law.'
    ]] },
    { title: 'Liability', blocks: [[
      'The company is committed to providing transportation services according to professional safety and quality standards.',
      'The company is not liable for the loss of or damage to personal belongings left by the customer in the vehicle, except where the law holds the company liable.',
      'No provision of these terms may be interpreted as releasing the company from a liability that the law does not allow to be excluded or limited.'
    ]] },
    { title: 'Privacy and Data Protection', blocks: [[
      'OUDY Limousine respects the privacy of all its customers.',
      'Personal information is collected and used to the extent necessary to manage bookings, communicate with customers and provide services.',
      'Customer data is not shared with other parties except when necessary to provide the service or under applicable legal obligations.',
      'The company handles personal data in accordance with the privacy protection laws in force in Quebec.'
    ]] },
    { title: 'Force Majeure', blocks: [[
      'The company is not liable for an inability to provide the service, or for a delay, resulting from exceptional circumstances beyond its control, such as severe weather, natural disasters, road closures, government decisions or other force majeure events.',
      'In these cases, the company seeks to inform the customer as soon as possible and to work on finding suitable solutions or alternative arrangements, in accordance with the law.'
    ]] },
    { title: 'Acceptance of the Terms and Conditions', blocks: [[
      'Completing a booking constitutes the customer’s acceptance of the terms and conditions set out in this document.',
      'These terms apply to all OUDY Limousine services, unless other terms are agreed in writing.',
      'The company reserves the right to update these terms when needed, provided that the updated version is published on the website.',
      'These terms are subject to the laws and regulations in force in the province of Quebec, Canada.'
    ]] }
  ]
};

const FR: Terms = {
  title: 'Conditions générales',
  intro: [
    'OUDY Limousine',
    'Bienvenue chez OUDY Limousine. Nous nous efforçons d’offrir des services de transport de luxe et professionnels, dans le respect des plus hautes normes de confort, de sécurité et de qualité. Veuillez lire attentivement les conditions générales suivantes, qui régissent l’utilisation de nos services et la conclusion des réservations.'
  ],
  sections: [
    { title: 'Réservations et confirmation des trajets', blocks: [[
      'Les réservations se font en communiquant directement avec OUDY Limousine par les moyens de communication disponibles.',
      'Le client doit fournir des renseignements exacts et complets sur le trajet, notamment l’heure de départ, le lieu, la destination, le nombre de passagers et les bagages.',
      'La réservation n’est considérée comme confirmée qu’après l’approbation de l’entreprise et la confirmation des détails du service et du prix.',
      'Toutes les réservations sont sous réserve de la disponibilité des véhicules et des chauffeurs.',
      'Le client peut être tenu de verser un montant à l’avance pour confirmer la réservation et réserver le véhicule et le chauffeur.'
    ]] },
    { title: 'Politique de paiement', blocks: [[
      'L’entreprise a le droit de demander un acompte pour confirmer la réservation, et le client est informé de son montant avant la confirmation.',
      'Le solde du trajet est payé directement au chauffeur à la fin du service, sauf si un autre arrangement a été convenu à l’avance.',
      'Les paiements sont acceptés par les moyens de paiement offerts par l’entreprise.',
      'Des frais supplémentaires peuvent s’appliquer aux arrêts supplémentaires ou aux changements d’itinéraire, et le client est informé du coût avant leur exécution dans la mesure du possible.',
      'Les taxes applicables sont ajoutées conformément aux lois en vigueur au Québec.',
      'Le pourboire n’est pas inclus dans le prix du trajet et demeure à la discrétion du client.'
    ]] },
    { title: 'Politique d’annulation et de remboursement', blocks: [[
      'Le client peut être tenu de verser un montant à l’avance pour confirmer la réservation et réserver le véhicule et le chauffeur.',
      'Si vous souhaitez annuler une réservation, veuillez aviser l’entreprise dès que possible, et au plus tard une heure avant le trajet.',
      'Chaque demande d’annulation est examinée séparément, conformément aux lois en vigueur dans la province de Québec.',
      'Si l’annulation a lieu après le délai permis, c’est-à-dire moins d’une heure avant le trajet, l’entreprise peut déduire les sommes légalement dues en raison de l’annulation et de la réservation d’un véhicule et d’un chauffeur pour le trajet, et rembourse au client tout solde restant de l’acompte, le cas échéant.',
      'Cette politique s’applique à tous les types de réservations et de services offerts par OUDY Limousine.'
    ]] },
    { title: 'Politique d’attente', blocks: [
      'OUDY Limousine tient à respecter les horaires et à offrir une expérience confortable et organisée à tous ses clients.',
      { h: 'Premièrement : transferts depuis et vers les aéroports' },
      [
        'Nous offrons jusqu’à 45 minutes d’attente gratuite pour les vols internationaux et intérieurs.',
        'La période d’attente commence à l’atterrissage de l’avion, selon les renseignements de vol.',
        'Après la période d’attente gratuite, des frais d’attente supplémentaires sont facturés selon le tarif en vigueur de l’entreprise, soit 1,36 $ CA par minute.'
      ],
      { h: 'Deuxièmement : réservations standard' },
      [
        'L’entreprise accorde 15 minutes d’attente gratuite à compter de l’heure de prise en charge indiquée dans la réservation.',
        'Après la période gratuite, des frais d’attente supplémentaires sont facturés selon le tarif en vigueur, soit 1,36 $ CA par minute.'
      ],
      { h: 'Troisièmement : réservations à l’heure' },
      [
        'Le temps de service est compté à partir de l’heure convenue dans la réservation.',
        'Toute prolongation est soumise à l’approbation de l’entreprise, et des frais supplémentaires s’appliquent selon le tarif convenu, soit 1,36 $ CA par minute.'
      ],
      { h: 'Quatrièmement : non-présentation' },
      ['Si le client ne se présente pas et ne peut être joint après la période d’attente gratuite, la réservation est traitée selon la politique d’annulation et de remboursement et les lois en vigueur au Québec.']
    ] },
    { title: 'Nombre de passagers et bagages', blocks: [[
      'Le nombre maximal de passagers autorisé selon le type de véhicule doit être respecté.',
      'Le client doit fournir des renseignements exacts sur le nombre et la taille des bagages lors de la réservation.',
      'L’entreprise se réserve le droit de refuser de transporter tout bagage dépassant la capacité sécuritaire et autorisée du véhicule.'
    ]] },
    { title: 'Sécurité et conduite dans le véhicule', blocks: [[
      'OUDY Limousine s’engage à offrir un environnement sûr et confortable à tous les passagers.',
      'Les passagers doivent respecter les règles de sécurité et les consignes du chauffeur.',
      'Tout comportement pouvant mettre en danger la sécurité des passagers, du chauffeur ou du véhicule est interdit.',
      'Le client est responsable de tout dommage matériel résultant d’une mauvaise utilisation ou d’un comportement inacceptable de sa part ou de la part des personnes qui l’accompagnent, conformément aux lois en vigueur.'
    ]] },
    { title: 'Arrêts supplémentaires et changements d’itinéraire', blocks: [[
      'Le trajet est effectué selon l’itinéraire et la destination convenus lors de la confirmation de la réservation.',
      'Toute demande d’ajout d’arrêts, de changement de destination ou de modification de l’itinéraire doit être communiquée au chauffeur ou à l’entreprise.',
      'Les modifications sont soumises à l’approbation de l’entreprise et peuvent entraîner des frais supplémentaires, précisés au client à l’avance dans la mesure du possible.'
    ]] },
    { title: 'Ponctualité et retards', blocks: [[
      'OUDY Limousine met tout en œuvre pour respecter les heures de prise en charge et d’arrivée convenues.',
      'Des retards peuvent survenir en raison de la circulation, d’accidents, de fermetures de routes, des conditions météorologiques ou d’autres circonstances indépendantes de la volonté de l’entreprise.',
      'L’entreprise n’est pas responsable des retards résultant de ces circonstances, dans la mesure permise par la loi applicable.'
    ]] },
    { title: 'Responsabilité', blocks: [[
      'L’entreprise s’engage à fournir des services de transport conformes à des normes professionnelles de sécurité et de qualité.',
      'L’entreprise n’est pas responsable de la perte ou de l’endommagement des effets personnels laissés par le client dans le véhicule, sauf dans les cas où la loi établit sa responsabilité.',
      'Aucune disposition des présentes conditions ne peut être interprétée comme exonérant l’entreprise d’une responsabilité que la loi ne permet pas d’exclure ou de limiter.'
    ]] },
    { title: 'Confidentialité et protection des données', blocks: [[
      'OUDY Limousine respecte la vie privée de tous ses clients.',
      'Les renseignements personnels sont recueillis et utilisés dans la mesure nécessaire à la gestion des réservations, à la communication avec les clients et à la prestation des services.',
      'Les données des clients ne sont communiquées à des tiers que si la prestation du service l’exige ou en vertu des obligations légales applicables.',
      'L’entreprise traite les renseignements personnels conformément aux lois sur la protection de la vie privée en vigueur au Québec.'
    ]] },
    { title: 'Force majeure', blocks: [[
      'L’entreprise n’est pas responsable de l’impossibilité de fournir le service ni du retard résultant de circonstances exceptionnelles indépendantes de sa volonté, telles que des conditions météorologiques extrêmes, des catastrophes naturelles, des fermetures de routes, des décisions gouvernementales ou d’autres cas de force majeure.',
      'Dans ces cas, l’entreprise s’efforce d’informer le client dès que possible et de trouver des solutions ou des arrangements de remplacement appropriés, conformément à la loi.'
    ]] },
    { title: 'Acceptation des conditions générales', blocks: [[
      'La conclusion d’une réservation vaut acceptation par le client des conditions générales énoncées dans le présent document.',
      'Les présentes conditions s’appliquent à tous les services d’OUDY Limousine, sauf si d’autres conditions sont convenues par écrit.',
      'L’entreprise se réserve le droit de mettre à jour les présentes conditions au besoin, à condition que la version à jour soit publiée sur le site Web.',
      'Les présentes conditions sont régies par les lois et règlements en vigueur dans la province de Québec, au Canada.'
    ]] }
  ]
};

@Component({
  selector: 'app-terms',
  standalone: true,
  template: `
    @let t = content();
    <header class="hero">
      <h1>{{ t.title }}</h1>
    </header>
    <article>
      @for (p of t.intro; track $index) { <p>{{ p }}</p> }
      <div class="toolbar">
        <button type="button" class="all" (click)="toggleAll()">
          {{ allOpen()
            ? (lang() === 'fr' ? 'Tout fermer' : 'Collapse all')
            : (lang() === 'fr' ? 'Tout ouvrir' : 'Expand all') }}
        </button>
      </div>
      @for (s of t.sections; track $index) {
        <section class="item" [attr.id]="ids[$index]" [class.open]="isOpen($index)">
          <h2>
            <button type="button" class="head" [attr.aria-expanded]="isOpen($index)"
                    (click)="toggle($index)">
              <span>{{ $index + 1 }}- {{ s.title }}</span>
              <span class="sign" aria-hidden="true">{{ isOpen($index) ? '−' : '+' }}</span>
            </button>
          </h2>
          @if (isOpen($index)) {
            <div class="body">
              @for (b of s.blocks; track $index) {
                @if (isList(b)) {
                  <ul>@for (item of b; track $index) { <li>{{ item }}</li> }</ul>
                } @else if (isHeading(b)) {
                  <h3>{{ b.h }}</h3>
                } @else {
                  <p>{{ b }}</p>
                }
              }
              <button type="button" class="copy" (click)="copy($index)">
                {{ copied() === $index
                  ? (lang() === 'fr' ? 'Lien copié' : 'Link copied')
                  : (lang() === 'fr' ? 'Copier le lien' : 'Copy link') }}
              </button>
            </div>
          }
        </section>
      }
    </article>
  `,
  styles: [`
    :host { display: block; }
    .hero { padding: calc(var(--header-h, 68px) + 56px) 20px 48px; background: var(--c-navy); text-align: center; }
    h1 { margin: 0; color: #fff; }
    article { width: calc(100% - clamp(32px, 6vw, 96px)); margin: 40px auto 64px; line-height: 1.8; color: var(--c-text); }
    article > p { margin: 0 0 12px; }
    .toolbar { display: flex; justify-content: flex-end; margin: 24px 0 8px; }
    .all, .copy { background: none; border: 0; padding: 4px 0; cursor: pointer; font: inherit;
      font-size: .9rem; color: var(--c-navy); text-decoration: underline; }
    .copy { margin-top: 8px; }
    .all:focus-visible, .copy:focus-visible { outline: 2px solid var(--c-navy); outline-offset: 2px; }
    .item { scroll-margin-top: calc(var(--header-h, 68px) + 16px); }
    .item { border-bottom: 1px solid rgba(0, 0, 0, .1); }
    h2 { margin: 0; font-size: 1.05rem; font-weight: 600; }
    .head { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 16px;
      padding: 18px 4px; background: none; border: 0; cursor: pointer; text-align: start;
      font: inherit; color: var(--c-navy); }
    .head:focus-visible { outline: 2px solid var(--c-navy); outline-offset: 2px; }
    .sign { font-size: 1.5rem; line-height: 1; }
    .body { padding: 0 4px 20px; }
    .body p { margin: 0 0 8px; }
    h3 { margin: 16px 0 4px; font-size: 1rem; color: var(--c-navy); }
    ul { margin: 0 0 8px; padding-inline-start: 1.2em; list-style: disc; }
  `]
})
export class TermsComponent {
  readonly lang = input<string>('en');
  /** Stable ids so a link like /en/terms#cancellation opens that section. Same order as the sections. */
  readonly ids = ['booking', 'payment', 'cancellation', 'waiting', 'luggage', 'safety',
    'stops', 'delays', 'liability', 'privacy', 'force-majeure', 'acceptance'];
  readonly open = signal<Set<number>>(new Set<number>());
  readonly copied = signal<number | null>(null);

  constructor() { afterNextRender(() => this.openFromHash()); }

  @HostListener('window:hashchange') onHashChange(): void { this.openFromHash(); }

  isOpen(i: number): boolean { return this.open().has(i); }
  allOpen(): boolean { return this.open().size === this.ids.length; }
  toggle(i: number): void {
    const s = new Set(this.open());
    if (!s.delete(i)) s.add(i);
    this.open.set(s);
  }
  toggleAll(): void {
    this.open.set(this.allOpen() ? new Set<number>() : new Set(this.ids.map((_, i) => i)));
  }

  private openFromHash(): void {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const i = this.ids.indexOf(id);
    if (i < 0) return;
    this.open.set(new Set([i]));
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }

  async copy(i: number): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${this.ids[i]}`);
      this.copied.set(i);
      setTimeout(() => this.copied.set(null), 1500);
    } catch { /* clipboard blocked: nothing to do */ }
  }
  content(): Terms { return this.lang() === 'fr' ? FR : EN; }
  isList(b: Block): b is string[] { return Array.isArray(b); }
  isHeading(b: Block): b is { h: string } { return typeof b === 'object' && !Array.isArray(b); }
}
