import { UrlMatchResult, UrlSegment } from '@angular/router';
import type { SupportedLanguage } from '../services/language.service';

export type StaticViewName =
  | 'home' | 'airport' | 'experiences' | 'cityToCity' | 'vip'
  | 'airportPickup' | 'airportDropoff' |'montreal' | 'ottawa'
  | 'quebec' | 'toronto' | 'tremblant'| 'cityOther'|  'weddings' | 'graduations' | 'events'
  | 'shopping' | 'hourly'
  | 'help'| 'billing' | 'terms'

/** A service that exists only in the database (added from the admin). Its page is /{lang}/service/{slug} */
export type ServiceView = `svc:${string}`;
/** A section (category) that exists only in the database (added from the admin). Its page is /{lang}/category/{id} */
export type CategoryView = `cat:${number}`;
/** A package (trip) of a service, added from the admin. Its page is /{lang}/package/{id} */
export type PackageView = `pkg:${number}`;
export type ViewName = StaticViewName | ServiceView | CategoryView | PackageView;
export type PageView = Exclude<StaticViewName, 'home'>;

export const SERVICE_PATH = 'service';
export const isServiceView = (v: string): v is ServiceView => v.startsWith('svc:');
export const CATEGORY_PATH = 'category';
export const isCategoryView = (v: string): v is CategoryView => v.startsWith('cat:');
export const categoryViewFor = (id: number): CategoryView => `cat:${id}`;
export const PACKAGE_PATH = 'package';
export const isPackageView = (v: string): v is PackageView => v.startsWith('pkg:');
export const packageViewFor = (id: number): PackageView => `pkg:${id}`;
export const serviceViewFor = (slug: string): ServiceView => `svc:${slug.trim().toLowerCase()}`;

/** The page name in the URL, for each language */
export const PAGE_SLUGS: Record<PageView, Record<'en' | 'fr', string>> = {
  airport:         { en: "airport-transfers", fr: "transferts-aeroport" },
  experiences:     { en: "private-city-experiences", fr: "experiences-privees-en-ville" },
  cityToCity:      { en: "city-to-city", fr: "transferts-entre-villes" },
  vip:             { en: "private-chauffeur", fr: "chauffeur-prive" },
  airportPickup:   { en: "airport-transfers/airport-pickup", fr: "transferts-aeroport/prise-en-charge-aeroport" },
  airportDropoff:  { en: "airport-transfers/airport-drop-off", fr: "transferts-aeroport/depose-aeroport" },

  montreal:        { en: "private-city-experiences/montreal-city", fr: "experiences-privees-en-ville/montreal" },
  ottawa:          { en: "city-to-city/montreal-to-ottawa", fr: "transferts-entre-villes/montreal-ottawa" },
  quebec:          { en: "city-to-city/montreal-to-quebec-city", fr: "transferts-entre-villes/montreal-quebec" },
  toronto:         { en: "city-to-city/montreal-to-toronto", fr: "transferts-entre-villes/montreal-toronto" },
  tremblant: { en: "city-to-city/montreal-to-mont-tremblant", fr: "transferts-entre-villes/montreal-mont-tremblant" },
  cityOther: { en: "city-to-city/other-destinations", fr: "transferts-entre-villes/autres-destinations" },
  weddings:        { en: "private-chauffeur/weddings", fr: "chauffeur-prive/mariages" },
  graduations:     { en: "private-chauffeur/graduations", fr: "chauffeur-prive/remises-de-diplomes" },
  events:          { en: "private-chauffeur/events-parties", fr: "chauffeur-prive/evenements-fetes" },
  shopping:        { en: "private-chauffeur/shopping-errands", fr: "chauffeur-prive/magasinage-courses" },
  hourly:          { en: "private-chauffeur/business-by-the-hour", fr: "chauffeur-prive/affaires-a-l-heure" },
  help: { en: "help", fr: "aide" },
  billing: { en: "billing", fr: "facturation" },
  terms: { en: "terms", fr: "conditions" }
};

/** Old links (bookmarks, Google) that still work: they redirect to the new address */
const LEGACY_SLUGS: Record<string, PageView> = {
  'airport-city-transfers': 'airport',
  'transferts-aeroport-ville': 'airport',
  'vip-chauffeur': 'vip',
  'chauffeur-vip': 'vip',
  'montreal': 'montreal'
};

export function slugFor(view: ViewName, lang: SupportedLanguage): string {
  if (view === 'home') return '';
  if (isServiceView(view)) return `${SERVICE_PATH}/${view.slice(4)}`;
  if (isCategoryView(view)) return CATEGORY_PATH + '/' + view.slice(4);
  if (isPackageView(view)) return PACKAGE_PATH + '/' + view.slice(4);
  const entry = PAGE_SLUGS[view];
  return lang === 'fr' ? entry.fr : entry.en;
}

/** ['/', 'fr', 'chauffeur-prive'] ready for routerLink and router.navigate */
export function linkFor(view: ViewName, lang: SupportedLanguage): string[] {
  const slug = slugFor(view, lang);
  return slug ? ['/', lang, ...slug.split('/')] : ['/', lang];
}

/** Finds the page from its slug (English or French, or an old slug) */
export function viewForPath(path: string): ViewName | null {
  if (!path) return 'home';
  for (const [view, s] of Object.entries(PAGE_SLUGS)) {
    if (s.en === path || s.fr === path) return view as PageView;
  }
  const m = new RegExp(`^${SERVICE_PATH}/([a-z0-9][a-z0-9-]*)$`, 'i').exec(path);
  if (m) return serviceViewFor(m[1]);
  const c = new RegExp('^' + CATEGORY_PATH + '/([0-9]+)$', 'i').exec(path);
  if (c) return categoryViewFor(Number(c[1]));
  const k = new RegExp('^' + PACKAGE_PATH + '/([0-9]+)$', 'i').exec(path);
  if (k) return packageViewFor(Number(k[1]));
  return LEGACY_SLUGS[path] ?? null;
}

/** Matcher: one route for the home page and all its sub pages */
export function homeMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  const path = segments.map(s => s.path).join('/');
  return viewForPath(path) ? { consumed: segments } : null;
}