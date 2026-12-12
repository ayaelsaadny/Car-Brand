export interface ReviewTexts {
  badge: string;
  welcomeTitle: string;
  rateBtn: string;
  formTitle: string;
  formSub: string;
  stations: { title: string; hint: string }[];
  arrived: string;
  nameLabel: string;
  commentLabel: string;
  commentPlaceholder: string;
  send: string;
  sending: string;
  rateAll: string;
  stars: string;
  thanksTitle: string;
  thanksText: string;
  backHome: string;
  alreadyTitle: string;
  alreadyText: string;
  expiredTitle: string;
  expiredText: string;
  invalidTitle: string;
  invalidText: string;
  loading: string;
  genericError: string;
}

export const REVIEW_TEXTS: Record<'en' | 'fr', ReviewTexts> = {
  en: {
    badge: 'Trip review',
    welcomeTitle: 'We hope we lived up to your expectations',
    rateBtn: 'Rate my ride',
    formTitle: 'How was your ride?',
    formSub: 'Tap the stars at each stop. It takes less than a minute.',
    stations: [
      { title: 'Punctuality & Reliability', hint: 'On time, every time' },
      { title: 'Professionalism', hint: 'Courtesy and appearance' },
      { title: 'Comfort & Cleanliness', hint: 'The car and the ride' },
      { title: 'Safety & Discretion', hint: 'Driving and privacy' },
      { title: 'Personalized Experience', hint: 'Attention to your needs' }
    ],
    arrived: 'Arrived',
    nameLabel: 'Your name',
    commentLabel: 'Anything you would like to add? (optional)',
    commentPlaceholder: 'Tell us what you loved or what we could improve',
    send: 'Send my review',
    sending: 'Sending…',
    rateAll: 'Rate all 5 stops to send your review.',
    stars: 'stars',
    thanksTitle: 'Thank you!',
    thanksText: 'Your review has been received. We truly appreciate your time.',
    backHome: 'Back to the website',
    alreadyTitle: 'Already received',
    alreadyText: 'We have already received a review for this trip. Thank you!',
    expiredTitle: 'Link expired',
    expiredText: 'This review link is no longer valid. Please contact us if you would still like to share your feedback.',
    invalidTitle: 'Link not valid',
    invalidText: 'This review link is not valid. Please use the link we sent you.',
    loading: 'Loading…',
    genericError: 'Something went wrong. Please try again.'
  },
  fr: {
    badge: 'Avis sur le trajet',
    welcomeTitle: 'Nous espérons avoir été à la hauteur de vos attentes',
    rateBtn: 'Évaluer mon trajet',
    formTitle: 'Comment s’est passé votre trajet ?',
    formSub: 'Touchez les étoiles à chaque étape. Cela prend moins d’une minute.',
    stations: [
      { title: 'Ponctualité et fiabilité', hint: 'À l’heure, à chaque fois' },
      { title: 'Professionnalisme', hint: 'Courtoisie et présentation' },
      { title: 'Confort et propreté', hint: 'Le véhicule et le trajet' },
      { title: 'Sécurité et discrétion', hint: 'Conduite et confidentialité' },
      { title: 'Expérience personnalisée', hint: 'Attention à vos besoins' }
    ],
    arrived: 'Arrivé',
    nameLabel: 'Votre nom',
    commentLabel: 'Un mot à ajouter ? (facultatif)',
    commentPlaceholder: 'Dites-nous ce que vous avez aimé ou ce que nous pourrions améliorer',
    send: 'Envoyer mon avis',
    sending: 'Envoi…',
    rateAll: 'Notez les 5 étapes pour envoyer votre avis.',
    stars: 'étoiles',
    thanksTitle: 'Merci !',
    thanksText: 'Votre avis a bien été reçu. Nous vous remercions du temps accordé.',
    backHome: 'Retour au site',
    alreadyTitle: 'Déjà reçu',
    alreadyText: 'Nous avons déjà reçu un avis pour ce trajet. Merci !',
    expiredTitle: 'Lien expiré',
    expiredText: 'Ce lien d’avis n’est plus valide. Contactez-nous si vous souhaitez tout de même partager votre avis.',
    invalidTitle: 'Lien non valide',
    invalidText: 'Ce lien d’avis n’est pas valide. Veuillez utiliser le lien que nous vous avons envoyé.',
    loading: 'Chargement…',
    genericError: 'Une erreur est survenue. Veuillez réessayer.'
  }
};
