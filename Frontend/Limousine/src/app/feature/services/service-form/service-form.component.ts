import { Component, ChangeDetectionStrategy, inject, signal, input, output, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminServicesService } from '../../../core/services/admin-services.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ServiceItem, Category, CreateServiceRequest, UpdateServiceRequest } from '../../../core/interfaces/api.models';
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
    nameFr: ['', [Validators.maxLength(100)]],
    descriptionFr: ['', [Validators.maxLength(500)]],
    nameAr: ['', [Validators.maxLength(100)]],
    descriptionAr: ['', [Validators.maxLength(500)]],
    categoryId: [null, [Validators.required]],
    price: [null, [Validators.min(0)]],
    fromLocation: ['', [Validators.maxLength(250)]],
    toLocation: ['', [Validators.maxLength(250)]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],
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
          name: transEn?.name || srv.name,
          description: transEn?.description ?? srv.description ?? '',
          nameFr: transFr?.name || '',
          descriptionFr: transFr?.description || '',
          nameAr: transAr?.name || '',
          descriptionAr: transAr?.description || '',
          categoryId: srv.categoryId,
          price: srv.price ?? null,
          fromLocation: srv.fromLocation || '',
          toLocation: srv.toLocation || '',
          displayOrder: srv.displayOrder,
          imageUrl: srv.imageUrl || srv.image || '',
          isActive: srv.isActive,
          allowVehicleSelection: srv.allowVehicleSelection
        });
        this.previewUrl.set(resolveMediaUrl(srv.imageUrl || srv.image));
      } else {
        const defaultCatId = cats.length > 0 ? cats[0].id : null;
        this.form.reset({
          name: '',
          description: '',
          nameFr: '',
          descriptionFr: '',
          nameAr: '',
          descriptionAr: '',
          categoryId: defaultCatId,
          price: null,
          fromLocation: '',
          toLocation: '',
          displayOrder: 0,
          imageUrl: '',
          isActive: true,
          allowVehicleSelection: true
        });
        this.previewUrl.set(null);
      }
      this.selectedFile.set(null);
      this.errorMessage.set(null);
      this.activeTab.set('en');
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
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);

    const val = this.form.value;
    const srv = this.service();

    const translations: Record<string, { name: string; description?: string }> = {};
    if (val.name) {
      translations['en'] = { name: val.name, description: val.description || undefined };
    }
    if (val.nameFr) {
      translations['fr'] = { name: val.nameFr, description: val.descriptionFr || undefined };
    }
    if (val.nameAr) {
      translations['ar'] = { name: val.nameAr, description: val.descriptionAr || undefined };
    }

    if (srv) {
      // Update existing service
      const payload: UpdateServiceRequest = {
        name: val.name,
        description: val.description || undefined,
        categoryId: Number(val.categoryId),
        price: val.price !== null && val.price !== '' ? Number(val.price) : undefined,
        fromLocation: val.fromLocation || undefined,
        toLocation: val.toLocation || undefined,
        displayOrder: Number(val.displayOrder) || 0,
        imageUrl: val.imageUrl || undefined,
        isActive: Boolean(val.isActive),
        allowVehicleSelection: Boolean(val.allowVehicleSelection),
        translations: Object.keys(translations).length > 0 ? translations : undefined
      };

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
      // Create new service
      const payload: CreateServiceRequest = {
        name: val.name,
        description: val.description || undefined,
        categoryId: Number(val.categoryId),
        price: val.price !== null && val.price !== '' ? Number(val.price) : undefined,
        fromLocation: val.fromLocation || undefined,
        toLocation: val.toLocation || undefined,
        displayOrder: Number(val.displayOrder) || 0,
        imageUrl: val.imageUrl || undefined,
        isActive: Boolean(val.isActive),
        allowVehicleSelection: Boolean(val.allowVehicleSelection),
        translations: Object.keys(translations).length > 0 ? translations : undefined
      };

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
