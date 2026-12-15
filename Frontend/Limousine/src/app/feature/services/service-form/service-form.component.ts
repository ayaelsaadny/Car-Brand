import { Component, ChangeDetectionStrategy, inject, signal, input, output, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminServicesService } from '../../../core/services/admin-services.service';
import { CurrencyService } from '../../../core/services/currency.service';
import {
  ServiceItem,
  Category,
  CreateServiceRequest,
  UpdateServiceRequest,
  EntityTranslation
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
  private readonly transloco = inject(TranslocoService);
  readonly currencyService = inject(CurrencyService);

  service = input<ServiceItem | null>(null);
  categories = input<Category[]>([]);
  isOpen = input<boolean>(false);

  saved = output<ServiceItem>();
  closed = output<void>();

  readonly saving = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly activeTab = signal<'en' | 'fr' | 'ar'>('en');
  readonly showPreview = signal<boolean>(false);
  readonly selectedFile = signal<File | null>(null);
  readonly previewUrl = signal<string | null>(null);
  readonly galleryBusy = signal<boolean>(false);

  // When editing, saving stays disabled until the raw EN/FR translations are loaded,
  // otherwise a quick save would overwrite the stored translations with empty values.
  readonly detailsReady = signal<boolean>(true);

  get previewTitle(): string {
    const v = this.form.value;
    if (this.activeTab() === 'fr') return v.nameFr || v.name || 'Service Preview';
    if (this.activeTab() === 'ar') return v.nameAr || v.name || 'معاينة الخدمة';
    return v.name || 'Service Preview';
  }

  get previewDescription(): string {
    const v = this.form.value;
    if (this.activeTab() === 'fr') return v.descriptionFr || v.description || '';
    if (this.activeTab() === 'ar') return v.descriptionAr || v.description || '';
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
    nameAr: ['', [Validators.maxLength(100)]],
    descriptionAr: ['', [Validators.maxLength(500)]],
    categoryId: [null, [Validators.required]],
    price: [null, [Validators.min(0)]],
    fromLocation: ['', [Validators.maxLength(250)]],
    toLocation: ['', [Validators.maxLength(250)]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],
    durationHours: [null, [Validators.min(1), Validators.max(24)]],
    imageUrl: ['', [Validators.required]],
    isActive: [true],
    allowVehicleSelection: [true]
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      if (!open) return;

      const srv = this.service();
      const cats = this.categories();
      if (srv) {
        const transEn = srv.translations?.['en'];
        const transFr = srv.translations?.['fr'];
        const transAr = srv.translations?.['ar'];
        this.form.patchValue({
          name: srv.name,
          description: srv.description || '',
          pageContent: srv.pageContent || '',
          buttonText: srv.buttonText || '',
          nameFr: '',
          descriptionFr: '',
          pageContentFr: '',
          buttonTextFr: '',
          nameAr: transAr?.name || '',
          descriptionAr: transAr?.description || '',
          slug: srv.slug || '',
          gallery: this.parseGallery(srv.galleryJson).join('\n'),
          categoryId: srv.categoryId,
          price: srv.price ?? null,
          fromLocation: srv.fromLocation || '',
          toLocation: srv.toLocation || '',
          displayOrder: srv.displayOrder,
          durationHours: srv.durationHours ?? null,
          imageUrl: srv.imageUrl || srv.image || '',
          isActive: srv.isActive,
          allowVehicleSelection: srv.allowVehicleSelection
        });
        this.previewUrl.set(resolveMediaUrl(srv.imageUrl || srv.image));
        this.detailsReady.set(false);
        this.loadDetails(srv.id);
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
          nameAr: '',
          descriptionAr: '',
          categoryId: defaultCatId,
          price: null,
          fromLocation: '',
          toLocation: '',
          displayOrder: 0,
          durationHours: null,
          imageUrl: '',
          isActive: true,
          allowVehicleSelection: true
        });
        this.previewUrl.set(null);
        this.detailsReady.set(true);
      }
      this.selectedFile.set(null);
      this.errorMessage.set(null);
      this.activeTab.set('en');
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

  onGallerySelected(event: Event): void {
    const el = event.target as HTMLInputElement;
    const files = Array.from(el.files ?? []);
    if (!files.length) return;
    this.galleryBusy.set(true);
    const added: string[] = [];
    const next = (i: number): void => {
      if (i >= files.length) {
        const cur = String(this.form.value.gallery || '').split(/\r?\n/).map((s: string) => s.trim()).filter((s: string) => s.length > 0);
        this.form.patchValue({ gallery: [...cur, ...added].join('\n') });
        this.form.markAsDirty();
        this.galleryBusy.set(false);
        el.value = '';
        return;
      }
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

    const val = this.form.value;
    const srv = this.service();

    const translations: Record<string, EntityTranslation> = {};
    if (val.name) {
      translations['en'] = {
        name: val.name,
        description: val.description || undefined,
        pageContent: val.pageContent || '',
        buttonText: val.buttonText || ''
      };
    }
    if (val.nameFr || val.descriptionFr || val.pageContentFr || val.buttonTextFr) {
      translations['fr'] = {
        name: val.nameFr || val.name,
        description: val.descriptionFr || undefined,
        pageContent: val.pageContentFr || '',
        buttonText: val.buttonTextFr || ''
      };
    }
    if (val.nameAr || val.descriptionAr) {
      translations['ar'] = {
        name: val.nameAr || val.name,
        description: val.descriptionAr || undefined
      };
    }

    const galleryLines: string[] = String(val.gallery || '')
      .split(/\r?\n/)
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 0);
    const galleryJson = galleryLines.length > 0
      ? JSON.stringify(galleryLines)
      : (srv?.galleryJson ? '[]' : undefined);

    const common = {
      name: val.name,
      description: val.description || undefined,
      categoryId: Number(val.categoryId),
      price: val.price !== null && val.price !== '' ? Number(val.price) : undefined,
      fromLocation: val.fromLocation || undefined,
      toLocation: val.toLocation || undefined,
      displayOrder: Number(val.displayOrder) || 0,
      durationHours: val.durationHours ? Number(val.durationHours) : null,
      imageUrl: val.imageUrl || undefined,
      isActive: Boolean(val.isActive),
      allowVehicleSelection: Boolean(val.allowVehicleSelection),
      slug: val.slug || undefined,
      galleryJson,
      translations: Object.keys(translations).length > 0 ? translations : undefined
    };

    if (srv) {
      const payload: UpdateServiceRequest = { ...common };

      this.servicesService.updateService(srv.id, payload).subscribe({
        next: (res) => {
          if (this.selectedFile()) {
            this.uploadServiceFile(srv.id, res.data);
          } else {
            this.saving.set(false);
            this.saved.emit(res.data);
          }
        },
        error: (err: any) => {
          this.saving.set(false);
          const msg = err?.error?.message || this.transloco.translate('servicesPage.errorSaving');
          this.errorMessage.set(msg);
        }
      });
    } else {
      const payload: CreateServiceRequest = { ...common };

      this.servicesService.createService(payload).subscribe({
        next: (res) => {
          if (this.selectedFile() && res.data?.id) {
            this.uploadServiceFile(res.data.id, res.data);
          } else {
            this.saving.set(false);
            this.saved.emit(res.data);
          }
        },
        error: (err: any) => {
          this.saving.set(false);
          const msg = err?.error?.message || this.transloco.translate('servicesPage.errorSaving');
          this.errorMessage.set(msg);
        }
      });
    }
  }

  private uploadServiceFile(id: number, fallbackData: ServiceItem): void {
    const file = this.selectedFile();
    if (!file) {
      this.saving.set(false);
      this.saved.emit(fallbackData);
      return;
    }

    this.servicesService.uploadImage(id, file).subscribe({
      next: (uploadRes) => {
        this.saving.set(false);
        this.saved.emit(uploadRes.data || fallbackData);
      },
      error: () => {
        this.saving.set(false);
        this.saved.emit(fallbackData);
      }
    });
  }

  onClose(): void {
    this.closed.emit();
  }
}
