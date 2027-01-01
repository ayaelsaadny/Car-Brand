import { API_URL } from '../../core/tokens/api-url.token';
import { Component, OnInit, OnDestroy, AfterViewInit, HostListener, inject, signal, computed, effect, PLATFORM_ID } from '@angular/core';
import { CommonModule, DecimalPipe, isPlatformBrowser } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PublicService } from '../../core/services/public.service';
import { AuthService } from '../../core/services/auth.service';
import { LanguageService } from '../../core/services/language.service';
import { CurrencyService } from '../../core/services/currency.service';
import { SeoService } from '../../core/services/seo.service';
import { ViewName, linkFor, viewForPath, serviceViewFor, isServiceView, CategoryView, categoryViewFor, isCategoryView, isPackageView, packageViewFor } from '../../core/routing/page-routes';
import { RevealDirective } from './reveal.directive';
import { SocialLinksComponent } from '../../shared/components/social-links/social-links.component';
import { PackagePageComponent } from './package-page/package-page.component';
import { AddressSuggestDirective } from './address-suggest.directive';
import { ImageSliderComponent } from '../../shared/components/image-slider/image-slider.component';
import { Vehicle, ServiceItem, Category, Review, BookingRequestItem, ServicePackage } from '../../core/interfaces/api.models';

import { BookingsService, GuestBookingRequest } from '../../core/services/bookings.service';
import { AdminBadgeService } from '../../core/services/admin-badge.service';
import { isValidNorthAmericanPhone, formatNorthAmericanPhone } from '../../core/utils/phone.utils';

import { HelpComponent } from '../help/help.component';
import { Title, Meta } from '@angular/platform-browser';


import { BillingComponent } from '../billing/billing.component';
import { TermsComponent } from '../terms/terms.component';


// `image` = the main photo (always). `images` (optional) = more photos: when it has 2 or more, a slider appears.
interface MenuItem { view: ViewName; titleKey: string; descKey: string; pageDescKey?: string; image: string; images?: string[]; btnKey?: string;
  // filled from the API (when the API is down these stay empty and the translation keys above are used)
  title?: string; desc?: string; page?: string; buttonText?: string; serviceId?: number; fromApi?: boolean;
  // package pages / package cards
  packageId?: number; serviceTitle?: string; meta?: string; details?: PackageBlock[]; photos?: string[]; }
/** A group of lines of a package: an optional title (line starting with ##) and its items */
interface PackageBlock { title?: string; items: string[]; }
type GroupKey = 'airport' | 'experiences' | 'cityToCity' | 'vip' | CategoryView;
interface MenuGroup { key: GroupKey; titleKey: string; items: MenuItem[]; title?: string; desc?: string; image?: string; order?: number; }   // CHANGED: order added
interface ChooseCard { view: ViewName; titleKey: string; descKey: string; btnKey: string; image: string; images?: string[]; title?: string; desc?: string; }

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    SocialLinksComponent,
    CommonModule,
    FormsModule,
    RouterLink,
    DecimalPipe,
    TranslocoPipe,
    RevealDirective,
    AddressSuggestDirective, ImageSliderComponent,
    PackagePageComponent,
    HelpComponent,
    BillingComponent,
    TermsComponent
  ],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css', './journey.css', './service-page.css', './nav-menu.css', './choose-panels.css']
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly publicService = inject(PublicService);
  private readonly bookingsService = inject(BookingsService);
  private readonly adminBadgeService = inject(AdminBadgeService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LanguageService);
  readonly currencyService = inject(CurrencyService);
  private readonly transloco = inject(TranslocoService);
  private readonly seoService = inject(SeoService);
    private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  // ===== Navbar: transparent over the hero, turns white after scrolling =====
  scrolled = signal(false);
  showTop = signal(false);
  scrollTop(): void { if (isPlatformBrowser(this.platformId)) window.scrollTo({ top: 0, behavior: 'smooth' }); }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.scrolled.set(window.scrollY > 40);
    this.showTop.set(window.scrollY > 700);
    this.updateJourney();
  }

  // ===== Services dropdown (small, opens on click; Montréal only) =====
  megaOpen = signal(false);
  activeGroup = signal<GroupKey | null>(null);

  // ===== Page views: now taken from the URL (e.g. /en/vip-chauffeur, /fr/chauffeur-vip) =====
  // The URL → view mapping lives in core/routing/page-routes.ts
  private readonly urlSegments = toSignal(this.route.url, { initialValue: this.route.snapshot.url });
  readonly view = computed<ViewName>(
    () => viewForPath(this.urlSegments().map(s => s.path).join('/')) ?? 'home'
  );

  /** Router link (array) for a page in the current language, e.g. link('vip') */
  link(v: ViewName): string[] { return linkFor(v, this.langService.currentLang()); }

  // The 4 services under the hero ("Luxury in Every Journey"). To add one: add an item here + its texts (choose.cNTitle / cNDesc / cNBtn) in en.json and fr.json.
  // Photos: public/assets/menu/
  // To show a slider on a card: add `images: ['assets/menu/a.jpg', 'assets/menu/b.jpg', ...]` (2 or more). With only `image` it stays a single photo.
  private readonly staticChooseCards: ChooseCard[] = [
    { view: 'airport',     titleKey: 'choose.c1Title', descKey: 'choose.c1Desc', btnKey: 'choose.c1Btn', image: 'assets/menu/airport.jpg' },
    { view: 'experiences', titleKey: 'choose.c2Title', descKey: 'choose.c2Desc', btnKey: 'choose.c2Btn', image: 'assets/menu/city.jpg' },
    { view: 'cityToCity',  titleKey: 'choose.c3Title', descKey: 'choose.c3Desc', btnKey: 'choose.c3Btn', image: 'assets/menu/city-to-city.jpg' },
    { view: 'vip',         titleKey: 'choose.c4Title', descKey: 'choose.c4Desc', btnKey: 'choose.c4Btn', image: 'assets/menu/private-chauffeur.jpg' }
  ];

  // Put the photos in public/assets/menu/ (airport.jpg, city.jpg, vip.jpg, montreal.jpg)
  // Example of a slider (put the main photo first in `images` too):
  //   { view: 'ottawa', ..., image: 'assets/menu/intercity-ride.jpg',
  //     images: ['assets/menu/intercity-ride.jpg', 'assets/menu/ottawa-2.jpg', 'assets/menu/ottawa-3.jpg'] }
  private readonly staticGroups: MenuGroup[] = [
    {
      key: 'airport',
      titleKey: 'megaMenu.airport',
      items: [
        { view: 'airportPickup',  titleKey: 'sections.airportPickup',  descKey: 'sections.airportPickupDesc',  image: 'assets/menu/airport-pickup.jpg' },
        { view: 'airportDropoff', titleKey: 'sections.airportDropoff', descKey: 'sections.airportDropoffDesc', image: 'assets/menu/airport-dropoff.jpg' }
      ]
    },
    {
      key: 'experiences',
      titleKey: 'megaMenu.experiences',
      items: [
        { view: 'montreal', titleKey: 'sections.montrealCity', descKey: 'sections.montrealCityDesc', image: 'assets/menu/montreal.jpg', btnKey: 'megaMenu.exploreMontreal' }
      ]
    },
    {
      key: 'cityToCity',
      titleKey: 'megaMenu.cityToCity',
      items: [
        { view: 'ottawa',  titleKey: 'sections.ottawa',  descKey: 'sections.ottawaDesc',  image: 'assets/menu/Ottawa.jpg',
           images: [
    'assets/menu/Ottawa.jpg',  
    'assets/menu/Ottawa-1.jpg',
    'assets/menu/Ottawa-2.jpg',
    'assets/menu/Ottawa-3.jpg'
  ]
         },
        { view: 'quebec',  titleKey: 'sections.quebec',  descKey: 'sections.quebecDesc',  image: 'assets/menu/quebec-city.jpg',
                   images: [
    'assets/menu/quebec-city.jpg',  
    'assets/menu/quebec-1.jpg',
    'assets/menu/quebec-2.jpg',
    'assets/menu/quebec-3.jpg'
  ]
         },
        { view: 'tremblant', titleKey: 'sections.tremblant', descKey: 'sections.tremblantDesc', image: 'assets/menu/mont-tremblant.jpg',
            images: [
    'assets/menu/mont-tremblant.jpg',  
    'assets/menu/monttremblant-1.jpg',
    'assets/menu/monttremblant-2.jpg',
    'assets/menu/monttremblant-3.jpg'
  ]
          
         },
        { view: 'toronto', titleKey: 'sections.toronto', descKey: 'sections.torontoDesc', image: 'assets/menu/toronto.jpg',
            images: [
    'assets/menu/toronto.jpg',  
    'assets/menu/toronto-1.jpg',
    'assets/menu/toronto-2.jpg',
    'assets/menu/toronto-3.jpg'
  ]
         },
        { view: 'cityOther', titleKey: 'sections.cityOther', descKey: 'sections.cityOtherDesc', image: 'assets/menu/other-city.jpg', btnKey: 'common.bookNow',
          images: [
    'assets/menu/other-city.jpg',  
    'assets/menu/other-1.jpg',
    'assets/menu/other-2.jpg',
   'assets/menu/other-3.jpg'
  ]
         }
      ]
    },
    {
      key: 'vip',
      titleKey: 'megaMenu.vip',
      items: [
        { view: 'weddings',    titleKey: 'sections.weddings',    descKey: 'sections.weddingsDesc',    image: 'assets/menu/wedding.jpg' },
        { view: 'graduations', titleKey: 'sections.graduations', descKey: 'sections.graduationsDesc', image: 'assets/menu/graduations.jpg' },
        { view: 'events',      titleKey: 'sections.events',      descKey: 'sections.eventsDesc',      image: 'assets/menu/events-parties.jpg' },
        { view: 'shopping',    titleKey: 'sections.shopping',    descKey: 'sections.shoppingDesc',    image: 'assets/menu/shopping-errands.jpg' },
        { view: 'hourly',      titleKey: 'sections.hourly',      descKey: 'sections.hourlyDesc',      image: 'assets/menu/business-hourly.jpg' }
      ]
    }
  ];

  // ===== Sections and services from the API (the static lists above stay as a fallback if the API is down) =====
  // Links stay the same as before: each service slug in the database is tied to its page (view) here.
  private static readonly SLUG_VIEW: Record<string, ViewName> = {
    'airport-pickup': 'airportPickup',
    'airport-dropoff': 'airportDropoff',
    'montreal-city-tour': 'montreal',
    'montreal-to-ottawa': 'ottawa',
    'montreal-to-quebec-city': 'quebec',
    'montreal-to-mont-tremblant': 'tremblant',
    'montreal-to-toronto': 'toronto',
    'other-city': 'cityOther',
    'weddings': 'weddings',
    'graduations': 'graduations',
    'events-parties': 'events',
    'shopping-errands': 'shopping',
    'hourly-chauffeur': 'hourly'
  };

  private readonly apiOrigin = String(inject(API_URL)).replace(/\/api\/?$/i, '');

  /** Uploaded images come back as /uploads/... (relative to the API), so point them at the API server */
  private img(u?: string | null): string {
    if (!u) return '';
    return u.startsWith('/uploads/') && this.apiOrigin ? this.apiOrigin + u : u;
  }

  private parseGallery(json?: string | null): string[] {
    if (!json) return [];
    try {
      const arr = JSON.parse(json);
      return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map(x => this.img(x)) : [];
    } catch {
      return [];
    }
  }

  readonly groups = computed<MenuGroup[]>(() => {
    const bySlug = new Map<ViewName, ServiceItem>();
    for (const s of this.services()) {
      const v = s.slug ? HomeComponent.SLUG_VIEW[s.slug] : undefined;
      if (v) bySlug.set(v, s);
    }
    const cats = this.categories();
    const sections = this.staticGroups.map((g): MenuGroup => {
      // When the API answered, a service that is not in its list is hidden (deactivated / deleted). The static list is used only if the API is down.
      const apiUp = this.services().length > 0;
      const items = g.items.filter(it => !apiUp || bySlug.has(it.view)).map((it): MenuItem => {
        const s = bySlug.get(it.view);
        if (!s) return it;
        const gallery = this.parseGallery(s.galleryJson);
        return {
          ...it,
          serviceId: s.id,
          title: s.name || undefined,
          desc: s.description || undefined,
          page: s.pageContent || undefined,
          buttonText: s.buttonText || undefined,
          image: this.img(s.imageUrl || s.image) || it.image,
          images: gallery.length > 1 ? gallery : undefined,
          fromApi: true
        };
      });
      // the section (category) of this group = the category of its services
      const firstSvc = g.items.map(it => bySlug.get(it.view)).find(x => !!x);
      const cat = firstSvc ? cats.find(c => c.id === firstSvc.categoryId) : undefined;
      // Services added from the admin (no static page): they get their own page /{lang}/service/{slug}, shown at the end of their section
      const extras: MenuItem[] = cat
        ? this.services()
            .filter(s => !!s.slug && !HomeComponent.SLUG_VIEW[s.slug!] && s.categoryId === cat.id)
            .map((s): MenuItem => {
              const gallery = this.parseGallery(s.galleryJson);
              return {
                view: serviceViewFor(s.slug!),
                titleKey: '',
                descKey: '',
                serviceId: s.id,
                title: s.name || undefined,
                desc: s.description || undefined,
                page: s.pageContent || undefined,
                buttonText: s.buttonText || undefined,
                image: this.img(s.imageUrl || s.image),
                images: gallery.length > 1 ? gallery : undefined,
                fromApi: true
              };
            })
        : [];
            return {
        ...g,
        items: [...items, ...extras],
        title: cat?.name || undefined,
        desc: cat?.description || undefined,
        image: cat?.imageUrl || cat?.image || undefined,
        order: cat?.displayOrder   // CHANGED
      };
    });
    // sections added from the admin come after the four fixed ones
    return [...sections, ...this.categoryGroups(cats)];
  });

  /** A section for every category that has services and is not one of the four fixed sections */
  private categoryGroups(cats: Category[]): MenuGroup[] {
    const all = this.services();
    const used = new Set(all.filter(s => !!s.slug && !!HomeComponent.SLUG_VIEW[s.slug]).map(s => s.categoryId));
    if (!used.size) return [];   // fixed sections unknown (API down or still loading)

    return cats.filter(c => !used.has(c.id)).flatMap((c): MenuGroup[] => {
      const items = all
        .filter(s => !!s.slug && s.categoryId === c.id)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((s): MenuItem => {
          const gallery = this.parseGallery(s.galleryJson);
          return {
            view: serviceViewFor(s.slug!),
            titleKey: '',
            descKey: '',
            serviceId: s.id,
            title: s.name || undefined,
            desc: s.description || undefined,
            page: s.pageContent || undefined,
            buttonText: s.buttonText || undefined,
            image: this.img(s.imageUrl || s.image),
            images: gallery.length > 1 ? gallery : undefined,
            fromApi: true
          };
        });
      if (!items.length) return [];
      return [{
        key: categoryViewFor(c.id),
        titleKey: '',
        title: c.name,
        desc: c.description || undefined,
        image: this.img(c.imageUrl || c.image) || items[0].image,
        order: c.displayOrder,
        items
      }];
    });
  }
   // The 4 cards under the hero follow the 4 sections, in the display order set in the admin (static order if the API is down).
  // Each card is matched to its section by view (not by position), so the title / image / link always belong together.
  readonly chooseCards = computed<ChooseCard[]>(() => {
    const gs = this.groups();
    const cards = this.staticChooseCards.map((c, i) => {
      const g = gs.find(x => x.key === c.view);
      return {
        card: {
          ...c,
          title: g?.title,
          desc: g?.desc,
          image: g?.image || c.image
        } as ChooseCard,
        order: g?.order ?? 1000 + i   // sections without an API category stay after the ones that have one, in static order
      };
    });
    const added = gs.filter(g => isCategoryView(g.key)).map(g => ({
      card: {
        view: g.key,
        titleKey: '',
        descKey: '',
        btnKey: 'megaMenu.readMore',
        image: g.image || '',
        title: g.title,
        desc: g.desc
      } as ChooseCard,
      order: g.order ?? 2000
    }));
    return [...cards, ...added].sort((a, b) => a.order - b.order).map(x => x.card);
  });
  // The Montréal page lists only the services of its own section
  readonly montrealServices = computed<ServiceItem[]>(() => {
    const views = this.staticGroups.find(g => g.key === 'experiences')?.items.map(i => i.view) ?? [];
    return this.services().filter(s => !!s.slug && views.includes(HomeComponent.SLUG_VIEW[s.slug!]));
  });

  // Montreal page: tours grouped by duration. Hours come from the admin field "Duration (hours)";
  // if it is empty, the end of the slug (-2h, -4h, -8h) is used as a fallback.
  private static tourHours(slug?: string | null): number | null {
    const m = /-(\d{1,2})h$/i.exec(slug ?? '');
    return m ? Number(m[1]) : null;
  }

  readonly montrealSections = computed(() => {
    const all = this.services();
    const base = all.find(s => s.slug === 'montreal-city-tour');   // keeps the tours inside the Montreal section
    const byHours = new Map<number, ServiceItem[]>();
    for (const s of all) {
      if (!s.slug || HomeComponent.SLUG_VIEW[s.slug]) continue;
      if (base && s.categoryId !== base.categoryId) continue;
      const h = s.durationHours ?? HomeComponent.tourHours(s.slug);
      if (!h) continue;
      byHours.set(h, [...(byHours.get(h) ?? []), s]);
    }
    return [...byHours.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([hours, items]) => ({ hours, items: [...items].sort((a, b) => a.displayOrder - b.displayOrder) }));
  });

  tourSectionTitle(h: number): string {
    const fr = this.langService.currentLang() === 'fr';
    if (h === 2) return fr ? 'Exp\u00e9riences de 2 heures' : 'Two-Hour Experiences';
    if (h === 4) return fr ? 'Exp\u00e9riences d\u2019une demi-journ\u00e9e' : 'Half-Day Experiences';
    if (h === 8) return fr ? 'Exp\u00e9riences d\u2019une journ\u00e9e compl\u00e8te' : 'Full-Day Experiences';
    return fr ? 'Exp\u00e9riences de ' + h + ' heures' : h + '-Hour Experiences';
  }

  tourImage(s: ServiceItem): string { return this.img(s.imageUrl || s.image); }
  tourLink(s: ServiceItem): string[] { return this.link(serviceViewFor(s.slug as string)); }

  // flat list for the mobile menu
  readonly mobileServiceItems = computed<MenuItem[]>(() => this.groups().flatMap((g: MenuGroup) => g.items));
  mobileSection = signal<'services' | null>(null);
  toggleMobileSection(k: 'services'): void {
    this.mobileSection.update(cur => (cur === k ? null : k));
  }

  currentItem = computed(() => {
    const v = this.view();
    if (isPackageView(v)) return this.packagePageItem();
    return [...this.groups().flatMap((g: MenuGroup) => g.items)].find(i => i.view === v) ?? null;
  });

  /** Long text of a section page (sections.<name>Page). If it does not exist, the short text is used. */
  pageText(it: MenuItem): string {
    if (it.fromApi) return it.page || it.desc || '';
    const key = it.pageDescKey ?? it.descKey.replace(/Desc$/, 'Page');
    const text = this.transloco.translate(key);
    return text && text !== key ? text : this.transloco.translate(it.descKey);
  }

  /** The service a section page belongs to (null on service pages and home) */
  readonly parentGroup = computed<MenuGroup | null>(() => this.groups().find(g => g.items.some(i => i.view === this.view())) ?? null);

  /** Title of the page (section title, or the service title on a service page) */
  readonly pageTitleKey = computed(() => this.currentItem()?.titleKey ?? this.groups().find(g => g.key === this.view())?.titleKey ?? (isCategoryView(this.view()) || isPackageView(this.view()) ? '' : 'megaMenu.airport'));
  /** Title from the API (section or service). Empty => the translation key above is used. */
  readonly pageTitle = computed(() => this.currentItem()?.title ?? this.groups().find(g => g.key === this.view())?.title ?? '');

  // ===== Packages (trips) of a service =====
  /** Active packages of the service of the current page (service pages and the Montreal page) */
  readonly servicePackages = signal<ServicePackage[]>([]);
  /** Service id whose packages have arrived (null while loading) */
  private readonly packagesLoadedFor = signal<number | null>(null);
  /** False until the services and the packages of this page are loaded, so the fallback cards do not flash first */
  readonly montrealReady = computed(() => {
    const id = this.pageServiceId();
    return !this.loadingServices() && (!id || this.packagesLoadedFor() === id);
  });
  /** The package of a package page (/{lang}/package/{id}) and its loading state */
  readonly pagePackage = signal<ServicePackage | null>(null);
  readonly pagePackageState = signal<'loading' | 'ready' | 'missing'>('loading');

  private readonly pageServiceId = computed<number | null>(() => {
    if (isPackageView(this.view())) return null;
    return this.currentItem()?.serviceId ?? null;
  });

  /** Package text: a line starting with ## is a group title, every other line is one item of the list */
  private packageBlocks(content?: string | null): PackageBlock[] {
    const blocks: PackageBlock[] = [];
    let cur: PackageBlock | null = null;
    for (const raw of String(content ?? '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('##')) {
        cur = { title: line.replace(/^#+\s*/, ''), items: [] };
        blocks.push(cur);
      } else {
        if (!cur) { cur = { items: [] }; blocks.push(cur); }
        cur.items.push(line);
      }
    }
    return blocks;
  }

  /** A package as a page item: its own text, on top of the photos of its service */
  private packageItem(pk: ServicePackage, s: ServiceItem, index: number): MenuItem {
    // the photos of the package itself; when it has none, the photos of its service are used
    const own = this.parseGallery(pk.galleryJson);
    const gallery = own.length ? own : this.parseGallery(s.galleryJson);
    const main = this.img(s.imageUrl || s.image);
    const pics = own.length ? [...own] : [main, ...gallery.filter(g => g !== main)].filter(x => !!x);
    return {
      view: packageViewFor(pk.id),
      titleKey: '',
      descKey: '',
      title: pk.name,
      desc: pk.description || undefined,
      page: pk.description || undefined,
      serviceId: s.id,
      serviceTitle: s.name || undefined,
      packageId: pk.id,
      meta: pk.durationHours + (this.langService.currentLang() === 'fr' ? ' heure' : ' hour') + (pk.durationHours > 1 ? 's' : ''),
      details: this.packageBlocks(pk.content),
      photos: Array.from(new Set([this.img(pk.imageUrl), ...pics].filter(x => !!x))),
      image: pk.imageUrl ? this.img(pk.imageUrl) : (pics.length ? pics[index % pics.length] : ''),
      images: !pk.imageUrl && gallery.length > 1 ? gallery : undefined,
      fromApi: true
    };
  }

  /** The page item of a package page (null until the package and the services are loaded) */
  private readonly packagePageItem = computed<MenuItem | null>(() => {
    const pk = this.pagePackage();
    if (!pk) return null;
    const s = this.services().find(x => x.id === pk.serviceId);
    return s ? this.packageItem(pk, s, 0) : null;
  });

  /** Private City Experiences pages (no booking form): the packages of the service, one card per stop of the road */
  readonly packageJourney = computed<MenuItem[]>(() => {
    const it = this.currentItem();
    const list = this.servicePackages();
    if (!it || !it.serviceId || isPackageView(this.view()) || this.isBookable() || list.length === 0) return [];
    const s = this.services().find(x => x.id === it.serviceId);
    if (!s) return [];
    return list.map((p, i) => this.packageItem(p, s, i));
  });

  /** Back link of a package page: the page of its service */
  readonly packageBack = computed<{ view: ViewName; label: string } | null>(() => {
    const it = this.currentItem();
    if (!it?.packageId || !it.serviceId) return null;
    const s = this.services().find(x => x.id === it.serviceId);
    if (!s?.slug) return null;
    return { view: HomeComponent.SLUG_VIEW[s.slug] ?? serviceViewFor(s.slug), label: s.name };
  });

  // ===== Booking request form (Airport / City-to-City / VIP pages) =====
  // The request opens WhatsApp with the details already written (no server needed).
  // Sections of Airport / City-to-City / Private Chauffeur show the booking form. Private City Experiences does not.
  readonly isBookable = computed(() => {
    if (isPackageView(this.view())) return !!this.currentItem();   // a package page always has the booking form
    const g = this.parentGroup();
    return !!g && g.key !== 'experiences';
  });
  readonly minDate = new Date().toISOString().slice(0, 10);   // earliest date the calendar allows (today)

  private getDefaultBooking() {
    return {
      name: '', email: '', phone: '', from: '', to: '', date: '', time: '', message: '', flightNumber: '',
      stops: [] as { value: string }[],          // optional stops between pickup and drop-off
      adults: 1, children: 0, infants: 0, bigBags: 0, smallBags: 0,        // passengers by type
      carSeat: 'no' as 'yes' | 'no',
      carSeatType: 'infant' as 'infant' | 'child' | 'booster',
      packageId: null as number | null           // package chosen on services that have packages
    };
  }

  booking = this.getDefaultBooking();
  bookingSent = signal(false);
  bookingPhoneError = signal(false);
  lastWhatsappUrl = signal<string>('');

    bookingSubmitting = signal(false);
  bookingError = signal<string | null>(null);

  isAirportPage(): boolean { return this.parentGroup()?.key === 'airport'; }

  resetBookingForm(): void {
    this.booking = this.getDefaultBooking();
    this.bookingSent.set(false);
    this.bookingPhoneError.set(false);
  }

  onBookingPhoneBlur(): void {
    if (this.booking.phone && this.booking.phone.trim()) {
      if (isValidNorthAmericanPhone(this.booking.phone)) {
        this.booking.phone = formatNorthAmericanPhone(this.booking.phone);
        this.bookingPhoneError.set(false);
      } else {
        this.bookingPhoneError.set(true);
      }
    } else {
      this.bookingPhoneError.set(false);
    }
  }

  // The three passenger counters shown in the form
  readonly paxTypes = [
    { key: 'adults'   as const, label: 'bookingForm.adults',   hint: 'bookingForm.adultsHint',   min: 1 },
    { key: 'children' as const, label: 'bookingForm.children', hint: 'bookingForm.childrenHint', min: 0 },
    { key: 'infants'  as const, label: 'bookingForm.infants',  hint: 'bookingForm.infantsHint',  min: 0 }
  ];

  /** Stops along the way (max 3) */
  addStop(): void {
    if (this.booking.stops.length < 3) this.booking.stops.push({ value: '' });
  }
  removeStop(i: number): void { this.booking.stops.splice(i, 1); }

  /** + / - buttons of the passenger counters */
  changeCount(key: 'adults' | 'children' | 'infants', delta: number): void {
    const min = key === 'adults' ? 1 : 0;
    if (delta > 0 && this.totalPassengers() >= 6) return;
    this.booking[key] = Math.max(min, this.booking[key] + delta);
    if (!this.hasKids()) this.booking.carSeat = 'no';   // no child / infant => no car seat
  }
  changeBags(key: 'bigBags' | 'smallBags', delta: number): void {
    this.booking[key] = Math.min(6, Math.max(0, this.booking[key] + delta));
  }
  hasKids(): boolean { return this.booking.children + this.booking.infants > 0; }
  totalPassengers(): number { return this.booking.adults + this.booking.children + this.booking.infants; }

  scrollToBooking(ev?: Event): void {
    ev?.preventDefault();
    if (isPlatformBrowser(this.platformId)) document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

    submitBooking(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.bookingSubmitting()) return;   // prevent double clicks
    const b = this.booking;

    if (!b.phone || !isValidNorthAmericanPhone(b.phone)) {
      this.bookingPhoneError.set(true);
      return;
    }
    this.bookingPhoneError.set(false);
    this.bookingError.set(null);
    b.phone = formatNorthAmericanPhone(b.phone);

    const item = this.currentItem();

    // The package of this booking: fixed on a package page, chosen in the form on a service that has packages
    const chosenPackage: ServicePackage | null = item?.packageId
      ? this.pagePackage()
      : (this.servicePackages().find(p => p.id === b.packageId) ?? null);
    if (!chosenPackage && !item?.packageId && this.servicePackages().length > 0) {
      const msg = this.langService.currentLang() === 'fr' ? 'Veuillez choisir un forfait.' : 'Please choose a package.';
      this.bookingError.set(msg);
      alert(msg);
      return;
    }
    const service = item ? (item.serviceTitle ?? item.title ?? this.transloco.translate(item.titleKey)) : '';
    const stops = b.stops.map(s => s.value.trim()).filter(Boolean);
    const seatNames = { infant: 'Infant seat (rear-facing)', child: 'Child seat', booster: 'Booster seat' };
    const pax = [
      `${b.adults} adult(s)`,
      b.children ? `${b.children} child(ren)` : '',
      b.infants ? `${b.infants} infant(s)` : ''
    ].filter(Boolean).join(', ');

    const flight = this.isAirportPage() ? b.flightNumber.trim() : '';

    const text = [
      `New booking request: ${service}`,
      chosenPackage && ('Package: ' + chosenPackage.name + ' (' + chosenPackage.durationHours + 'h)'),
      `Name: ${b.name}`,
      `Phone: ${b.phone}`,
      b.email && `Email: ${b.email}`,
      `From: ${b.from}`,
      ...stops.map((s, i) => `Stop ${i + 1}: ${s}`),
      `To: ${b.to}`,
      b.date && `Date: ${b.date}`,
      b.time && `Time: ${b.time}`,
      flight && `Flight: ${flight}`,
      `Passengers: ${this.totalPassengers()} (${pax})`,
      `Luggage: ${b.bigBags} large, ${b.smallBags} small`,
      this.hasKids() && `Car seat: ${b.carSeat === 'yes' ? 'Yes - ' + seatNames[b.carSeatType] : 'No'}`,
      b.message && `Message: ${b.message}`
    ].filter(Boolean).join('\n');
    const waUrl = `${this.contact.whatsappUrl}?text=${encodeURIComponent(text)}`;
    this.lastWhatsappUrl.set(waUrl);

    // Booking data for the backend (Admin Dashboard)
    const notesParts: string[] = [];
    if (service) notesParts.push(`Service: ${service}`);
    if (chosenPackage) notesParts.push('Package: ' + chosenPackage.name + ' (' + chosenPackage.durationHours + 'h)');
    if (stops.length > 0) notesParts.push(`Stops: ${stops.join(' -> ')}`);
    notesParts.push(`Passengers: ${this.totalPassengers()} (${pax})`);
    notesParts.push(`Luggage: ${b.bigBags} large, ${b.smallBags} small`);
    if (this.hasKids()) notesParts.push(`Car seat: ${b.carSeat === 'yes' ? seatNames[b.carSeatType] : 'No'}`);
    if (flight) notesParts.push(`Flight: ${flight}`);
    if (b.message) notesParts.push(`Client Note: ${b.message}`);

    let serviceId = 1;
    const availableServices = this.services();
    if (availableServices && availableServices.length > 0) {
      const matched = availableServices.find(s =>
        s.name?.toLowerCase().includes((service || '').toLowerCase()) ||
        (service || '').toLowerCase().includes(s.name?.toLowerCase())
      );
      serviceId = matched ? matched.id : availableServices[0].id;
    }

    // the service of the page the customer is on (no guessing by name)
    if (item?.serviceId) serviceId = item.serviceId;

    const pickupDateTime = (b.date && b.time)
      ? `${b.date}T${b.time}:00`
      : (b.date ? `${b.date}T12:00:00` : new Date(Date.now() + 2 * 3600000).toISOString());

    const guestPayload: GuestBookingRequest = {
      fullName: (b.name || '').trim() || 'Guest Customer',
      email: (b.email && b.email.trim()) ? b.email.trim() : 'guest@limousine.com',
      phoneNumber: (b.phone || '').trim() || '+1 647 952 5412',
      serviceId: serviceId,
      pickupLocation: (b.from || '').trim() || 'Client Location',
      dropoffLocation: (b.to || '').trim() || 'Destination',
      pickupDateTime: pickupDateTime,
      numberOfPassengers: Math.max(1, this.totalPassengers()),
      numberOfLuggage: b.bigBags + b.smallBags,
      packageId: chosenPackage?.id,
      flightNumber: flight || undefined,
      customerNotes: notesParts.join('\n')
    };

    const bookingObs = this.authService.isLoggedIn()
      ? this.bookingsService.createBooking(guestPayload)
      : this.bookingsService.createGuestBooking(guestPayload);

    // Open an empty tab right now (inside the click) so the browser does not block it as a popup.
    // WhatsApp is loaded into it ONLY after the booking is saved.
    const waWindow = window.open('', '_blank');
    if (waWindow) waWindow.opener = null;

    this.bookingSubmitting.set(true);

    bookingObs.subscribe({
      next: () => {
        // ✅ Saved: now open WhatsApp
        this.bookingSubmitting.set(false);
        this.adminBadgeService.refresh();

        if (waWindow && !waWindow.closed) {
          waWindow.location.href = waUrl;
        } else {
          window.open(waUrl, '_blank', 'noopener');
        }

        this.bookingSent.set(true);
        // Clear the form only after success, so it cannot be resubmitted by mistake
        this.booking = this.getDefaultBooking();
        this.bookingPhoneError.set(false);
      },
      error: (err) => {
        // ❌ Not saved: close the empty tab, do NOT open WhatsApp, keep the form data
        this.bookingSubmitting.set(false);
        waWindow?.close();
        console.error('Booking submission error:', err);

        const msg =
          err?.error?.errors?.[0] ||
          err?.error?.message ||
          'Sorry, your booking could not be sent. Please check your details and try again.';
        this.bookingError.set(msg);
        alert(msg);
      }
    });
  }

  // ===== Journey (road + pins + car) for the service pages =====
  // To add a new card: add an item to groups[x].items above. The road, the pins and the car grow by themselves.
  readonly isMobile = signal(false);   // true on phones / small tablets (the road is drawn differently)
  private readonly ROAD_SWAY = 7;   // how far the road leans left / right (in % of the width)

  /** The cards of the current page (empty on pages that are not a journey) */
  readonly journeyItems = computed<MenuItem[]>(() => {
    const pj = this.packageJourney();   // packages of the service, when it has some
    if (pj.length) return pj;
    const v = this.view();
    return this.groups().find(g => g.key === v)?.items ?? [];
  });

  /** x position (in % of the width) of the pin of card i: left, right, left, right... */
  pinX(i: number): number {
    // phone: the road runs on the right of the 1st card, on the left of the 2nd, and so on
    if (this.isMobile()) return i % 2 === 0 ? 87 : 13;
    return 50 + (i % 2 === 0 ? this.ROAD_SWAY : -this.ROAD_SWAY);
  }

  /** x of the road at height y. One card = 100 units, the pin of card i sits at y = i * 100 + 50 */
  private roadX(y: number, n: number): number {
    if (y <= 50) return this.pinX(0);
    if (y >= n * 100 - 50) return this.pinX(n - 1);
    const t = (y - 50) / 100;
    const i = Math.floor(t);
    const u = t - i;
    // desktop: a gentle S-curve over the whole distance
    // phone: a soft, wide wave (starts bending early, ends late, so there are no sharp turns)
    const w = this.isMobile() ? Math.min(1, Math.max(0, (u - 0.12) / 0.76)) : u;
    const s = this.isMobile() ? (1 - Math.cos(Math.PI * w)) / 2 : w * w * (3 - 2 * w);
    return this.pinX(i) + (this.pinX(i + 1) - this.pinX(i)) * s;
  }

  /** The SVG path of the road (drawn in a 100 x (n*100) box) */
  readonly journeyPath = computed(() => {
    const n = this.journeyItems().length;
    if (!n) return '';
    let d = `M ${this.roadX(0, n)} 0`;
    for (let y = 2; y <= n * 100; y += 2) d += ` L ${this.roadX(y, n).toFixed(2)} ${y}`;
    return d;
  });

  /** Car state: x (% of width), p (0..1 along the road), rot (degrees) */
  readonly journeyCar = signal({ x: 50, p: 0, rot: 0 });
  private lastP = 0;
  private goingDown = true;

  private updateJourney(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const el = document.getElementById('journey');
    const n = this.journeyItems().length;
    if (!el || !n) return;
    const r = el.getBoundingClientRect();
    if (!r.height) return;

    // the car sits where the middle of the screen is, along the road
    const p = Math.min(1, Math.max(0, (window.innerHeight * 0.55 - r.top) / r.height));
    if (Math.abs(p - this.lastP) > 0.0005) { this.goingDown = p >= this.lastP; this.lastP = p; }

    const y = p * n * 100;
    const x = this.roadX(y, n);
    // direction of the road in real pixels, so the car turns with the curve
    const dxPx = ((this.roadX(y + 1, n) - this.roadX(y - 1, n)) / 100) * r.width;
    const dyPx = (2 / (n * 100)) * r.height;
    const heading = (Math.atan2(dxPx, dyPx) * 180) / Math.PI;
    this.journeyCar.set({ x, p, rot: this.goingDown ? -heading : 180 - heading });
  }

  toggleMega(): void {
    this.megaOpen.update(v => !v);
    if (!this.megaOpen()) this.activeGroup.set(null);
  }
  closeMega(): void { this.megaOpen.set(false); this.activeGroup.set(null); }
  /** Click a group => its small sub-menu opens (click again to close it) */
  toggleGroup(k: GroupKey): void {
    this.activeGroup.update(cur => (cur === k ? null : k));
  }

  /** Click on a service: opens its page (the sections open on hover). On touch screens there is no hover, so the first tap opens the sections and the second tap opens the page. */
  onGroupClick(k: GroupKey, ev?: Event): void {
    const touch = isPlatformBrowser(this.platformId) && !!window.matchMedia?.('(hover: none)').matches;
    if (touch && this.activeGroup() !== k) {
      ev?.preventDefault();
      ev?.stopPropagation();
      this.activeGroup.set(k);
      return;
    }
    this.openView(k, ev);
  }

  /** Closes the dropdowns and the mobile menu (used after clicking a link) */
  closeNav(): void {
    this.closeMega();
    this.isMobileMenuOpen.set(false);
  }

  /** Click anywhere outside the dropdown => close it */
  @HostListener('document:click')
  onDocumentClick(): void { this.closeMega(); }

  /** Opens a page by navigating to its real URL (back button + sharing work) */
  openView(v: ViewName, ev?: Event): void {
    ev?.preventDefault();
    this.closeNav();
    this.router.navigate(this.link(v));
  }

  /** Nav anchors: go back to the home page, then scroll to the section */
  goTo(id: string, ev?: Event): void {
    ev?.preventDefault();
    this.closeNav();
    const scroll = () => {
      if (!isPlatformBrowser(this.platformId)) return;
      setTimeout(() => {
        if (id === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
        else document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 30);
    };
    if (this.view() === 'home') scroll();
    else this.router.navigate(this.link('home')).then(scroll);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.showWelcomeModal()) {
      this.closeWelcomeModal();
    } else if (this.showAuthModal()) {
      this.closeAuthModal();
    } else {
      this.closeMega();
    }
  }

  // ===== Language: ONE button. Shows current language (EN first), click => switches to the other =====
  readonly otherLang = computed(() => (this.langService.currentLang() === 'en' ? 'fr' : 'en'));

  toggleLanguage(): void {
    // Stays on the same page and uses the translated URL (vip-chauffeur → chauffeur-vip)
    this.router.navigate(linkFor(this.view(), this.otherLang()), { queryParamsHandling: 'preserve' });
  }

  // ===== Hero slider =====
  // Put your photos in public/assets/hero/ named hero-1.jpg, hero-2.jpg, hero-3.jpg
  // (until you add them, the matching .svg illustration is shown instead)
  readonly heroSlides = [
    { titleKey: 'hero.s1T', subKey: 'hero.s1S', targetId: 'choose', image: 'assets/hero/hero-1.jpg' },
    { titleKey: 'hero.s2T', subKey: 'hero.s2S', targetId: 'choose', image: 'assets/hero/hero-2.jpg' },
    { titleKey: 'hero.s3T', subKey: 'hero.s3S', targetId: 'choose', image: 'assets/hero/hero-3.jpg' },
    { titleKey: 'hero.s4T', subKey: 'hero.s4S', targetId: 'choose', image: 'assets/hero/hero-4.jpg' },
    { titleKey: 'hero.s5T', subKey: 'hero.s5S', targetId: 'choose', image: 'assets/hero/hero-5.jpg' },
    { titleKey: 'hero.s6T', subKey: 'hero.s6S', targetId: 'choose', image: 'assets/hero/hero-6.jpg' }
  ];
  // false until the page is on screen, so the first slide also plays its zoom-in
  heroReady = signal(false);
  currentSlide = signal(0);
  private sliderTimer: ReturnType<typeof setInterval> | null = null;

  // ===== Reviews (Loaded dynamically from database) =====
  readonly reviews = signal<Review[]>([]);
  readonly completedBooking = signal<BookingRequestItem | null>(null);
  currentReview = signal(0);
  private reviewTimer: ReturnType<typeof setInterval> | null = null;

  // How many review cards are visible at once (3 desktop / 2 tablet / 1 mobile)
  perView = signal(3);
  private maxReviewIndex = computed(() => Math.max(0, this.reviews().length - this.perView()));
  reviewDots = computed(() => Array.from({ length: this.maxReviewIndex() + 1 }, (_, i) => i));

  @HostListener('window:resize')
  onResize(): void { this.updatePerView(); this.updateJourney(); }

  private updatePerView(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const w = window.innerWidth;
    this.isMobile.set(w <= 860);
    this.perView.set(w <= 640 ? 1 : w <= 992 ? 2 : 3);
    if (this.currentReview() > this.maxReviewIndex()) this.currentReview.set(this.maxReviewIndex());
  }

  nextReview(): void {
    this.currentReview.update(i => (i >= this.maxReviewIndex() ? 0 : i + 1));
    this.restartReviews();
  }
  prevReview(): void {
    this.currentReview.update(i => (i <= 0 ? this.maxReviewIndex() : i - 1));
    this.restartReviews();
  }
  goToReview(i: number): void {
    this.currentReview.set(i);
    this.restartReviews();
  }
  pauseReviews(): void { if (this.reviewTimer) { clearInterval(this.reviewTimer); this.reviewTimer = null; } }
  resumeReviews(): void { this.restartReviews(); }
  private restartReviews(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.reviewTimer) clearInterval(this.reviewTimer);
    this.reviewTimer = setInterval(() => this.currentReview.update(i => (i >= this.maxReviewIndex() ? 0 : i + 1)), 6000);
  }

  // ===== Stats (count-up animation when the section scrolls into view) =====
  // PLACEHOLDER numbers: replace with Oudy's real figures.
  readonly stats = [
    { target: 10211, suffix: '', labelKey: 'stats.rides', decimals: false },
    { target: 5, suffix: ' ★', labelKey: 'stats.rating', decimals: false },
    { target: 98, suffix: '%', labelKey: 'stats.acceptance', decimals: false },
    { target: 0, suffix: '%', labelKey: 'stats.cancellation', decimals: false },
    { target: 99.8, suffix: '%', labelKey: 'stats.onTime', decimals: true },
    { target: 53, suffix: '', labelKey: 'stats.tours', decimals: false },
    { target: 17, suffix: '', labelKey: 'stats.crossCity', decimals: false }
  ];

  statValues = signal<number[]>(this.stats.map(s => s.target));
  private statsPlayed = false;
  private statsRaf = 0;
  private observer: IntersectionObserver | null = null;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const el = document.getElementById('stats');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!el || reduce || !('IntersectionObserver' in window)) {
      this.statValues.set(this.stats.map(s => s.target));
      return;
    }
    // Counts once, when the section first appears, then stops on the final numbers.
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting) && !this.statsPlayed) {
        this.statsPlayed = true;
        this.playStats();
        this.observer?.disconnect();
      }
    }, { threshold: 0.3 });
    this.observer.observe(el);
  }

  private playStats(): void {
    const duration = 9000;   // total count time in ms. Bigger number = slower.
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 2);   // gentle slow-down at the end
      this.statValues.set(this.stats.map(s => s.decimals ? Math.round(s.target * eased * 10) / 10 : Math.round(s.target * eased)));
      if (p < 1) this.statsRaf = requestAnimationFrame(tick);
    };
    this.statsRaf = requestAnimationFrame(tick);
  }

  // ===== Contact (edit here) =====
  // Values come from Admin settings; the text after || is only a fallback
   // Values come from Admin settings; the text after || is only a fallback
   // Values come from Admin settings; the text after || is only a fallback
    // 12638999998 => +1 263 899 9998
  private formatPhone(value: string): string {
    const d = value.replace(/\D/g, '');
    const m = d.match(/^1(\d{3})(\d{3})(\d{4})$/);
    return m ? `+1 ${m[1]} ${m[2]} ${m[3]}` : '+' + d.replace(/(\d{3})(?=\d)/g, '$1 ');
  }

  get contact() {
    const s = this.settings();
    const phone = (s['ContactPhone'] || '12638999998').replace(/\D/g, '');
    const whatsapp = (s['WhatsAppNumber'] || '12638999998').replace(/\D/g, '');

    return {
      email: s['ContactEmail'] || 'info@oudylimousine.com',
      phone: this.formatPhone(phone),
      phoneHref: `tel:+${phone}`,
      whatsappUrl: `https://wa.me/${whatsapp}`,
      whatsappDisplay: this.formatPhone(whatsapp)
    };
  }

  // ===== Our Car: ONE vehicle (the first one returned by the API) =====
  readonly carImage = 'assets/car/car.jpg';   // put your car photo here
  car = computed(() => this.vehicles()[0] ?? null);

  nextSlide(): void {
    this.currentSlide.update(i => (i + 1) % this.heroSlides.length);
    this.restartSlider();
  }
  prevSlide(): void {
    this.currentSlide.update(i => (i - 1 + this.heroSlides.length) % this.heroSlides.length);
    this.restartSlider();
  }
  goToSlide(i: number): void {
    this.currentSlide.set(i);
    this.restartSlider();
  }
  private restartSlider(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.sliderTimer) clearInterval(this.sliderTimer);
    this.sliderTimer = setInterval(() => this.currentSlide.update(i => (i + 1) % this.heroSlides.length), 7500);
  }
  ngOnDestroy(): void {
    if (this.sliderTimer) clearInterval(this.sliderTimer);
    if (this.reviewTimer) clearInterval(this.reviewTimer);
    this.observer?.disconnect();
    if (this.statsRaf) cancelAnimationFrame(this.statsRaf);
  }

  // Data from Public APIs
  services = signal<ServiceItem[]>([]);
  vehicles = signal<Vehicle[]>([]);
  categories = signal<Category[]>([]);
  settings = signal<Record<string, string>>({});

  loadingServices = signal(true);

  /** /{lang}/service/{slug} for a slug that does not exist (after the API answered) goes back to home */
  private readonly unknownServiceRedirect = effect(() => {
    const v = this.view();
    if (!isServiceView(v)) return;
    const staticView = HomeComponent.SLUG_VIEW[v.slice(4)];
    if (staticView) {
      this.router.navigate(this.link(staticView), { replaceUrl: true });
      return;
    }
    if (this.loadingServices()) return;
    const list = this.services();
    if (list.length === 0) return;
    const slug = v.slice(4);
    if (!list.some(s => (s.slug || '').toLowerCase() === slug)) {
      this.router.navigate(this.link('home'), { replaceUrl: true });
    }
  });
  loadingVehicles = signal(true);
  loadingCategories = signal(true);

  // Auth Modal State
  showAuthModal = signal(false);
  authTab = signal<'login' | 'register'>('login');
  authError = signal<string | null>(null);
  authSuccess = signal<string | null>(null);
  authLoading = signal(false);

  // Welcome Promo Modal State
  showWelcomeModal = signal(false);

  closeWelcomeModal(): void {
    this.showWelcomeModal.set(false);
  }

  openRegisterFromWelcome(): void {
    this.closeWelcomeModal();
    this.openAuthModal('register');
  }

  openLoginFromWelcome(): void {
    this.closeWelcomeModal();
    this.openAuthModal('login');
  }

  // Mobile Dropdown Menu State
  readonly isMobileMenuOpen = signal<boolean>(false);

  toggleMobileMenu(): void {
    this.isMobileMenuOpen.update(open => !open);
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  // Form Models
  loginData = {
    email: '',
    password: ''
  };

  registerData = {
    fullName: '',
    email: '',
    phoneNumber: '',
    password: ''
  };
  registerPhoneError = signal(false);

  onRegisterPhoneBlur(): void {
    if (this.registerData.phoneNumber && this.registerData.phoneNumber.trim()) {
      if (isValidNorthAmericanPhone(this.registerData.phoneNumber)) {
        this.registerData.phoneNumber = formatNorthAmericanPhone(this.registerData.phoneNumber);
        this.registerPhoneError.set(false);
      } else {
        this.registerPhoneError.set(true);
      }
    } else {
      this.registerPhoneError.set(false);
    }
  }

  constructor() {
    // Category pages: browser tab title, and go home if the category does not exist
    effect(() => {
      const v = this.view();
      if (!isCategoryView(v)) return;
      const g = this.groups().find(x => x.key === v);
      if (g?.title) {
        setTimeout(() => this.titleService.setTitle(g.title + ' | OUDY Limousine'));
        return;
      }
      if (this.loadingServices() || this.loadingCategories()) return;
      if (!this.services().length || !this.categories().length) return;
      this.router.navigate(this.link('home'), { replaceUrl: true });
    });

    // Re-position the car when the page (view) changes
    effect(() => {
      this.view();
      this.journeyItems();
      if (isPlatformBrowser(this.platformId)) setTimeout(() => this.updateJourney(), 80);
    });

        // SEO (title, description, canonical, hreflang) follows the page AND the language.
    // On a service page (data from the API) the title and description come from the service name and description (EN/FR).
    effect(() => {
      const lang = this.langService.currentLang();
      const view = this.view();
      const item = this.currentItem();   // re-runs when the services load or the language changes
      this.seoService.updateSeo(lang, isPackageView(view) ? (this.packageBack()?.view ?? 'home') : view);
      if (view === 'terms') this.titleService.setTitle((lang === 'fr' ? 'Conditions générales' : 'Terms & Conditions') + ' | OUDY Limousine');

      if (item?.fromApi && item.title) {
        const title = item.title.trim();
        const raw = (item.desc || item.page || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const desc = raw.length > 160 ? raw.slice(0, 157).trimEnd() + '...' : raw;

        this.titleService.setTitle(title);
        this.metaService.updateTag({ property: 'og:title', content: title });
        if (desc) {
          this.metaService.updateTag({ name: 'description', content: desc });
          this.metaService.updateTag({ property: 'og:description', content: desc });
        }
      }
    });

    // Packages of the service of this page (service pages and the Montreal page); texts come back in the page language
    effect(() => {
      this.langService.currentLang();
      const id = this.pageServiceId();
      this.servicePackages.set([]);
      this.packagesLoadedFor.set(null);
      this.booking.packageId = null;
      if (!id) return;
      this.publicService.getServicePackages(id).subscribe(list => {
        this.servicePackages.set(list);
        this.packagesLoadedFor.set(id);
      });
    });

    // Package page: loads the package from the URL
    effect(() => {
      this.langService.currentLang();
      const v = this.view();
      if (!isPackageView(v)) { this.pagePackage.set(null); return; }
      this.pagePackageState.set('loading');
      this.publicService.getPackage(Number(v.slice(4))).subscribe(p => {
        this.pagePackage.set(p);
        this.pagePackageState.set(p ? 'ready' : 'missing');
      });
    });

    // A package that does not exist (or whose service is hidden) goes back to the home page
    effect(() => {
      if (!isPackageView(this.view())) return;
      const state = this.pagePackageState();
      const missing = state === 'missing' ||
        (state === 'ready' && !this.loadingServices() && this.services().length > 0 && !this.packagePageItem());
      if (missing) this.router.navigate(this.link('home'), { replaceUrl: true });
    });

    // Public data is reloaded only when the language changes (not on every page change)
    effect(() => {
      this.langService.currentLang();
      this.loadPublicData();
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      setTimeout(() => this.heroReady.set(true), 60);
      if (!this.authService.isLoggedIn()) {
        setTimeout(() => this.showWelcomeModal.set(true), 4000);
      } else {
        this.checkCompletedBooking();
      }
    }
    this.route.queryParams.subscribe(params => {
      if (params['token']) {
        this.router.navigate(['/', this.langService.currentLang(), 'review'], {
          queryParams: { token: params['token'] }
        });
      }
    });
    this.updatePerView();
    this.restartSlider();
    this.restartReviews();
  }

  checkCompletedBooking(): void {
    this.bookingsService.getMyBookings().subscribe({
      next: (res) => {
        const list = res.data || [];
        const completed = list.find(b => {
          const s = String(b.statusName || b.status || '').toLowerCase();
          return s === 'completed' || s === 'confirmed' || s === 'accepted' || s === '4' || s === '2';
        });
        if (completed) {
          this.completedBooking.set(completed);
        }
      }
    });
  }

  loadPublicData(): void {
    this.loadingServices.set(true);
    this.loadingVehicles.set(true);
    this.loadingCategories.set(true);

    this.publicService.getServices().subscribe({
      next: (data) => {
        this.services.set(data);
        this.loadingServices.set(false);
      },
      error: () => this.loadingServices.set(false)
    });

    this.publicService.getVehicles().subscribe({
      next: (data) => {
        this.vehicles.set(data);
        this.loadingVehicles.set(false);
      },
      error: () => this.loadingVehicles.set(false)
    });

    this.publicService.getCategories().subscribe({
      next: (data) => {
        this.categories.set(data);
        this.loadingCategories.set(false);
      },
      error: () => this.loadingCategories.set(false)
    });

    this.publicService.getReviews().subscribe({
      next: (data) => {
        const sorted = [...(data || [])].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        this.reviews.set(sorted);
        if (this.currentReview() > this.maxReviewIndex()) {
          this.currentReview.set(0);
        }
        this.restartReviews();
      }
    });

    this.publicService.getSettings().subscribe({
      next: (data) => {
        const dict: Record<string, string> = {};
        data.forEach(s => {
          if (s.key) dict[s.key] = s.value;
        });
        this.settings.set(dict);
      }
    });
  }

  openAuthModal(tab: 'login' | 'register' = 'login'): void {
    this.authTab.set(tab);
    this.authError.set(null);
    this.authSuccess.set(null);
    this.showAuthModal.set(true);
  }

  closeAuthModal(): void {
    this.showAuthModal.set(false);
    this.authError.set(null);
    this.authSuccess.set(null);
  }

  onLogin(): void {
    if (!this.loginData.email || !this.loginData.password) {
      this.authError.set(this.transloco.translate('auth.validationError'));
      return;
    }

    this.authLoading.set(true);
    this.authError.set(null);

    this.authService.login(this.loginData).subscribe({
      next: () => {
        this.authLoading.set(false);
        this.authSuccess.set(this.transloco.translate('auth.loginSuccess'));
        if (this.authService.isAdmin() || this.authService.isEmployee()) {
          this.closeAuthModal();
          const lang = this.langService.currentLang();
          this.router.navigateByUrl(`/${lang}/dashboard`);
          return;
        }
        setTimeout(() => {
          this.closeAuthModal();
        }, 1200);
      },
      error: (err) => {
        this.authLoading.set(false);
        const msg = err?.error?.message || this.transloco.translate('auth.invalidCredentials');
        this.authError.set(msg);
      }
    });
  }

  isWeakPassword(): boolean {
    const p = this.registerData.password;
    return !!p && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(p);
  }

  onRegister(): void {
    if (!this.registerData.fullName || !this.registerData.email || !this.registerData.phoneNumber?.trim() || !this.registerData.password) {
      this.authError.set(this.transloco.translate('auth.validationError'));
      return;
    }

    if (this.registerData.phoneNumber && this.registerData.phoneNumber.trim()) {
      if (!isValidNorthAmericanPhone(this.registerData.phoneNumber)) {
        this.registerPhoneError.set(true);
        this.authError.set(this.transloco.translate('auth.phoneInvalid'));
        return;
      }
      this.registerData.phoneNumber = formatNorthAmericanPhone(this.registerData.phoneNumber);
      this.registerPhoneError.set(false);
    }

    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(this.registerData.password)) {
      this.authError.set(this.transloco.translate('auth.passwordStrong'));
      return;
    }

    this.authLoading.set(true);
    this.authError.set(null);

    const payload = {
      fullName: this.registerData.fullName,
      email: this.registerData.email,
      password: this.registerData.password,
      phoneNumber: this.registerData.phoneNumber?.trim() || undefined
    };

    this.authService.register(payload).subscribe({
      next: () => {
        this.authLoading.set(false);
        this.authSuccess.set(this.transloco.translate('auth.registerSuccess'));
        setTimeout(() => {
          this.closeAuthModal();
        }, 1200);
      },
      error: (err) => {
        this.authLoading.set(false);
        const msg = err?.error?.message || this.transloco.translate('auth.registerError');
        this.authError.set(msg);
      }
    });
  }

  logout(): void {
    this.authService.logout();
  }
}
