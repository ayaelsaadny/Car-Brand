import { Component, ChangeDetectionStrategy, inject, signal, input, output, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminServicesService } from '../../../core/services/admin-services.service';
import { AdminPackagesService } from '../../../core/services/admin-packages.service';
import { CurrencyService } from '../../../core/services/currency.service';
import {
  ServiceItem,
  Category,
  CreateServiceRequest,
  UpdateServiceRequest,
  EntityTranslation,
  ServicePackage,
  PackageTranslation,
  SaveServicePackageRequest
} from '../../../core/interfaces/api.models';
import { resolveMediaUrl } from '../../../core/utils/media.utils';

@Component({
  selector: 'app-service-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    TranslocoPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './service-form.component.html',
  styleUrls: ['./service-form.component.css']
})
export class ServiceFormComponent {
  private readonly fb = inject(FormBuilder);
  private readonly servicesService = inject(AdminServicesService);
  private readonly packagesService = inject(AdminPackagesService);
  private readonly transloco = inject(TranslocoService);
  readonly currencyService = inject(CurrencyService);

  service = input<ServiceItem | null>(null);
  categories = input<Category[]>([]);
  isOpen = input<boolean>(false);

  saved = output<ServiceItem>();
  closed = output<void>();

  readonly saving = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly activeTab = signal<'en' | 'fr'>('en');
  readonly showPreview = signal<boolean>(false);
  readonly selectedFile = signal<File | null>(null);
  readonly previewUrl = signal<string | null>(null);
  readonly galleryBusy = signal<boolean>(false);
  /** Photos of the gallery (the form keeps them as one URL per line; this list is what the thumbnails show) */
  readonly galleryUrls = signal<string[]>([]);
  readonly galleryProgress = signal<string>('');

  // When editing, saving stays disabled until the raw EN/FR translations are loaded,
  // otherwise a quick save would overwrite the stored translations with empty values.
  readonly detailsReady = signal<boolean>(true);

  get previewTitle(): string {
    const v = this.form.value;
    if (this.activeTab() === 'fr') return v.nameFr || v.name || 'Service Preview';
    return v.name || 'Service Preview';
  }

  get previewDescription(): string {
    const v = this.form.value;
    if (this.activeTab() === 'fr') return v.descriptionFr || v.description || '';
    return v.description || '';
  }

  get previewCategoryName(): string {
    const catId = Number(this.form.value.categoryId);
    return this.categories().find(c => c.id === catId)?.name || 'Luxury Fleet';
  }

  readonly form: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', [Validators.maxLength(500)]],
    pageContent: [''],
    buttonText: [''],
    nameFr: ['', [Validators.maxLength(100)]],
    descriptionFr: ['', [Validators.maxLength(500)]],
    pageContentFr: [''],
    buttonTextFr: [''],
    slug: ['', [Validators.maxLength(150), Validators.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)]],
    gallery: [''],
    categoryId: [null, [Validators.required]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],
    durationHours: [null, [Validators.min(1), Validators.max(24)]],
    imageUrl: ['', [Validators.required]],
    isActive: [true],
    allowVehicleSelection: [true]
  });

  // ---------- Packages (trips) of this service ----------
  readonly packages = signal<ServicePackage[]>([]);
  readonly packagesLoading = signal<boolean>(false);
  readonly packageError = signal<string | null>(null);
  readonly pkgEditorOpen = signal<boolean>(false);
  readonly pkgEditingId = signal<number | null>(null);
  readonly pkgSaving = signal<boolean>(false);
  readonly pkgTab = signal<'en' | 'fr'>('en');

  readonly pkgForm: FormGroup = this.fb.group({
    durationHours: [2, [Validators.required, Validators.min(1), Validators.max(24)]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],
    isActive: [true],
    name: ['', [Validators.required, Validators.maxLength(150)]],
    description: ['', [Validators.maxLength(1000)]],
    content: [''],
    nameFr: ['', [Validators.maxLength(150)]],
    descriptionFr: ['', [Validators.maxLength(1000)]],
    contentFr: ['']
  });

  readonly pkgFile = signal<File | null>(null);
  readonly pkgImage = signal<string | null>(null);
  /** Photos of the package gallery (urls) while the package editor is open */
  readonly pkgGallery = signal<string[]>([]);
  readonly pkgGalleryBusy = signal<boolean>(false);
  readonly pkgGalleryProgress = signal<string>('');

  onPackageGallerySelected(event: Event): void {
    const el = event.target as HTMLInputElement;
    const srv = this.service();
    const files = Array.from(el.files ?? []);
    if (!files.length || !srv) return;
    this.pkgGalleryBusy.set(true);
    this.packageError.set(null);
    const added: string[] = [];
    const next = (i: number): void => {
      if (i >= files.length) {
        this.pkgGallery.update(cur => [...cur, ...added]);
        this.pkgGalleryBusy.set(false);
        this.pkgGalleryProgress.set('');
        el.value = '';
        return;
      }
      this.pkgGalleryProgress.set((i + 1) + ' / ' + files.length);
      this.packagesService.uploadGalleryImage(srv.id, files[i]).subscribe({
        next: (r) => { if (r.data) added.push(r.data as unknown as string); next(i + 1); },
        error: (err: any) => { this.packageError.set(err?.error?.message || ('Could not upload ' + files[i].name)); next(i + 1); }
      });
    };
    next(0);
  }

  removePkgPhoto(i: number): void { this.pkgGallery.update(l => l.filter((_, k) => k !== i)); }

  movePkgPhoto(i: number, step: number): void {
    const list = [...this.pkgGallery()];
    const j = i + step;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.pkgGallery.set(list);
  }

  clearPkgGallery(): void { this.pkgGallery.set([]); }

  onPackageImageSelected(event: Event): void {
    this.pkgFile.set((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  private loadPackages(serviceId: number): void {
    this.packagesLoading.set(true);
    this.packageError.set(null);
    this.packagesService.getPackages(serviceId).subscribe({
      next: (res) => {
        this.packages.set(res.data || []);
        this.packagesLoading.set(false);
      },
      error: () => {
        this.packagesLoading.set(false);
        this.packageError.set('Could not load the packages.');
      }
    });
  }

  openPackageEditor(pkg?: ServicePackage): void {
    this.packageError.set(null);
    this.pkgTab.set('en');
    this.pkgFile.set(null);
    this.pkgImage.set(pkg?.imageUrl ? resolveMediaUrl(pkg.imageUrl) : null);
    this.pkgGallery.set(this.parseGallery(pkg?.galleryJson));
    this.pkgGalleryBusy.set(false);
    if (pkg) {
      const en = pkg.translations?.['en'];
      const fr = pkg.translations?.['fr'];
      this.pkgEditingId.set(pkg.id);
      this.pkgForm.reset({
        durationHours: pkg.durationHours,
        displayOrder: pkg.displayOrder,
        isActive: pkg.isActive,
        name: en?.name ?? pkg.name,
        description: en?.description ?? '',
        content: en?.content ?? '',
        nameFr: fr?.name ?? '',
        descriptionFr: fr?.description ?? '',
        contentFr: fr?.content ?? ''
      });
    } else {
      this.pkgEditingId.set(null);
      this.pkgForm.reset({
        durationHours: 2,
        displayOrder: this.packages().length,
        isActive: true,
        name: '',
        description: '',
        content: '',
        nameFr: '',
        descriptionFr: '',
        contentFr: ''
      });
    }
    this.pkgEditorOpen.set(true);
  }

  closePackageEditor(): void {
    this.pkgEditorOpen.set(false);
    this.pkgEditingId.set(null);
  }

  savePackage(): void {
    const srv = this.service();
    if (!srv) return;
    if (this.pkgForm.invalid) {
      this.pkgForm.markAllAsTouched();
      return;
    }
    const v = this.pkgForm.value;
    const translations: Record<string, PackageTranslation> = {
      en: {
        name: String(v.name).trim(),
        description: v.description?.trim() || undefined,
        content: v.content || ''
      }
    };
    if (v.nameFr || v.descriptionFr || v.contentFr) {
      translations['fr'] = {
        name: String(v.nameFr || v.name).trim(),
        description: v.descriptionFr?.trim() || undefined,
        content: v.contentFr || ''
      };
    }
    const payload: SaveServicePackageRequest = {
      durationHours: Number(v.durationHours),
      displayOrder: Number(v.displayOrder) || 0,
      isActive: Boolean(v.isActive),
      gallery: this.pkgGallery(),
      translations
    };
    const id = this.pkgEditingId();
    const request$ = id
      ? this.packagesService.updatePackage(srv.id, id, payload)
      : this.packagesService.createPackage(srv.id, payload);

    this.pkgSaving.set(true);
    this.packageError.set(null);
    const file = this.pkgFile();
    const done = () => {
      this.pkgSaving.set(false);
      this.closePackageEditor();
      this.loadPackages(srv.id);
    };
    request$.subscribe({
      next: (res) => {
        if (!file) { done(); return; }
        // the package is saved first, then its photo
        this.pkgEditingId.set(res.data.id);
        this.packagesService.uploadImage(srv.id, res.data.id, file).subscribe({
          next: done,
          error: (err: any) => {
            this.pkgSaving.set(false);
            this.loadPackages(srv.id);
            this.packageError.set(err?.error?.message || 'The package was saved, but the photo was not uploaded.');
          }
        });
      },
      error: (err: any) => {
        this.pkgSaving.set(false);
        this.packageError.set(err?.error?.message || 'Could not save the package.');
      }
    });
  }

  // Packages are hidden instead of deleted, so old bookings keep their package
  togglePackageActive(pkg: ServicePackage): void {
    const srv = this.service();
    if (!srv || !pkg.translations?.['en']) return;
    this.packageError.set(null);
    const payload: SaveServicePackageRequest = {
      durationHours: pkg.durationHours,
      displayOrder: pkg.displayOrder,
      isActive: !pkg.isActive,
      translations: pkg.translations as Record<string, PackageTranslation>
    };
    this.packagesService.updatePackage(srv.id, pkg.id, payload).subscribe({
      next: () => this.loadPackages(srv.id),
      error: (err: any) => this.packageError.set(err?.error?.message || 'Could not update the package.')
    });
  }

  private slugify(text: string): string {
    return (text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 150).replace(/^-+|-+$/g, '');
  }

  constructor() {
    this.form.controls['gallery'].valueChanges.subscribe((v: string) =>
      this.galleryUrls.set(String(v || '').split(/\r?\n/).map((s: string) => s.trim()).filter((s: string) => s.length > 0)));
    this.form.get('name')!.valueChanges.subscribe((name: string) => {
      const slug = this.form.get('slug')!;
      if (!this.service() && !slug.dirty) slug.setValue(this.slugify(name));
    });

    effect(() => {
      const open = this.isOpen();
      if (!open) return;

      const srv = this.service();
      const cats = this.categories();
      if (srv) {
        const transEn = srv.translations?.['en'];
        const transFr = srv.translations?.['fr'];
        this.form.patchValue({
          name: srv.name,
          description: srv.description || '',
          pageContent: srv.pageContent || '',
          buttonText: srv.buttonText || '',
          nameFr: '',
          descriptionFr: '',
          pageContentFr: '',
          buttonTextFr: '',
          slug: srv.slug || '',
          gallery: this.parseGallery(srv.galleryJson).join('\n'),
          categoryId: srv.categoryId,
          displayOrder: srv.displayOrder,
          durationHours: srv.durationHours ?? null,
          imageUrl: srv.imageUrl || srv.image || '',
          isActive: srv.isActive,
          allowVehicleSelection: srv.allowVehicleSelection
        });
        this.previewUrl.set(resolveMediaUrl(srv.imageUrl || srv.image));
        this.detailsReady.set(false);
        this.loadDetails(srv.id);
        this.loadPackages(srv.id);
      } else {
        const defaultCatId = cats.length > 0 ? cats[0].id : null;
        this.form.reset({
          name: '',
          description: '',
          pageContent: '',
          buttonText: '',
          nameFr: '',
          descriptionFr: '',
          pageContentFr: '',
          buttonTextFr: '',
          slug: '',
          gallery: '',
          categoryId: defaultCatId,
          displayOrder: 0,
          durationHours: null,
          imageUrl: '',
          isActive: true,
          allowVehicleSelection: true
        });
        this.previewUrl.set(null);
        this.detailsReady.set(true);
        this.packages.set([]);
      }
      this.selectedFile.set(null);
      this.errorMessage.set(null);
      this.activeTab.set('en');
      this.closePackageEditor();
    });
  }

  private parseGallery(json?: string | null): string[] {
    if (!json) return [];
    try {
      const arr = JSON.parse(json);
      return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  mediaUrl(u: string): string { return resolveMediaUrl(u) ?? u; }

  private setGallery(list: string[]): void {
    this.form.patchValue({ gallery: list.join('\n') });
    this.form.markAsDirty();
  }

  removeGalleryPhoto(i: number): void {
    this.setGallery(this.galleryUrls().filter((_, k) => k !== i));
  }

  moveGalleryPhoto(i: number, step: number): void {
    const list = [...this.galleryUrls()];
    const j = i + step;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.setGallery(list);
  }

  clearGallery(): void { this.setGallery([]); }

  onGallerySelected(event: Event): void {
    const el = event.target as HTMLInputElement;
    const files = Array.from(el.files ?? []);
    if (!files.length) return;
    this.galleryBusy.set(true);
    this.galleryProgress.set('1 / ' + files.length);
    const added: string[] = [];
    const next = (i: number): void => {
      if (i >= files.length) {
        const cur = String(this.form.value.gallery || '').split(/\r?\n/).map((s: string) => s.trim()).filter((s: string) => s.length > 0);
        this.form.patchValue({ gallery: [...cur, ...added].join('\n') });
        this.form.markAsDirty();
        this.galleryBusy.set(false);
        this.galleryProgress.set('');
        el.value = '';
        return;
      }
      this.galleryProgress.set((i + 1) + ' / ' + files.length);
      this.servicesService.uploadGalleryImage(files[i]).subscribe({
        next: (r) => { if (r.data) added.push(r.data as unknown as string); next(i + 1); },
        error: () => { this.errorMessage.set('Could not upload ' + files[i].name); next(i + 1); }
      });
    };
    next(0);
  }

  private loadDetails(id: number): void {
    this.servicesService.getServiceById(id).subscribe({
      next: (res) => {
        const d = res.data;
        const en = d?.translations?.['en'];
        const fr = d?.translations?.['fr'];
        this.form.patchValue({
          name: en?.name || d.name,
          description: en?.description ?? d.description ?? '',
          pageContent: en?.pageContent ?? d.pageContent ?? '',
          buttonText: en?.buttonText ?? d.buttonText ?? '',
          nameFr: fr?.name ?? '',
          descriptionFr: fr?.description ?? '',
          pageContentFr: fr?.pageContent ?? '',
          buttonTextFr: fr?.buttonText ?? '',
          slug: d.slug ?? '',
          gallery: this.parseGallery(d.galleryJson).join('\n')
        });
        this.detailsReady.set(true);
      },
      error: () => {
        this.errorMessage.set('Could not load the service translations. Close and reopen the form before saving.');
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.selectedFile.set(file);
      this.form.patchValue({ imageUrl: file.name });
      this.form.get('imageUrl')?.updateValueAndValidity();
      const reader = new FileReader();
      reader.onload = () => {
        this.previewUrl.set(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  }

  onSubmit(): void {
    if (this.form.invalid || !this.detailsReady()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);

    const file = this.selectedFile();
    if (!file) {
      this.save(this.form.value.imageUrl);
      return;
    }
    // Upload the image first, so a failed upload never saves a broken service
    this.servicesService.uploadGalleryImage(file).subscribe({
      next: (r) => this.save(r.data as unknown as string),
      error: (err: any) => this.showError(err)
    });
  }

  private showError(err: any): void {
    this.saving.set(false);
    this.errorMessage.set(err?.error?.message || this.transloco.translate('servicesPage.errorSaving'));
  }

  private save(imageUrl: string): void {
    const val = this.form.value;
    const srv = this.service();

    const translations: Record<string, EntityTranslation> = {
      en: {
        name: val.name,
        description: val.description || undefined,
        pageContent: val.pageContent || '',
        buttonText: val.buttonText || ''
      }
    };
    if (val.nameFr || val.descriptionFr || val.pageContentFr || val.buttonTextFr) {
      translations['fr'] = {
        name: val.nameFr || val.name,
        description: val.descriptionFr || undefined,
        pageContent: val.pageContentFr || '',
        buttonText: val.buttonTextFr || ''
      };
    }

    const lines: string[] = String(val.gallery || '').split(/\r?\n/).map((s: string) => s.trim()).filter((s: string) => s.length > 0);

    const payload = {
      name: val.name,
      description: val.description || undefined,
      categoryId: Number(val.categoryId),
      // Not edited in the form: keep whatever an existing service already has
      price: srv?.price ?? undefined,
      fromLocation: srv?.fromLocation || undefined,
      toLocation: srv?.toLocation || undefined,
      displayOrder: Number(val.displayOrder) || 0,
      durationHours: val.durationHours ? Number(val.durationHours) : null,
      imageUrl: imageUrl || undefined,
      isActive: Boolean(val.isActive),
      allowVehicleSelection: Boolean(val.allowVehicleSelection),
      slug: val.slug || (srv ? undefined : this.slugify(val.name) || undefined),
      galleryJson: lines.length > 0 ? JSON.stringify(lines) : (srv?.galleryJson ? '[]' : undefined),
      translations
    };

    const request$ = srv
      ? this.servicesService.updateService(srv.id, payload as UpdateServiceRequest)
      : this.servicesService.createService(payload as CreateServiceRequest);

    request$.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.saved.emit(res.data);
      },
      error: (err: any) => this.showError(err)
    });
  }

  onClose(): void {
    this.closed.emit();
  }
}
