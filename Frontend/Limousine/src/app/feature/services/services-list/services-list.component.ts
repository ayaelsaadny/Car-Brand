import { Component, ChangeDetectionStrategy, PLATFORM_ID, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminServicesService } from '../../../core/services/admin-services.service';
import { AdminCategoriesService } from '../../../core/services/admin-categories.service';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { ServiceItem, Category } from '../../../core/interfaces/api.models';
import { ServiceFormComponent } from '../service-form/service-form.component';
import { AdminLoadingStateComponent } from '../../../shared/components/admin-state/admin-loading-state.component';
import { AdminErrorStateComponent } from '../../../shared/components/admin-state/admin-error-state.component';
import { AdminEmptyStateComponent } from '../../../shared/components/admin-state/admin-empty-state.component';
import { ToastService } from '../../../core/services/toast.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { resolveMediaUrl } from '../../../core/utils/media.utils';

@Component({
  selector: 'app-services-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoPipe,
    ServiceFormComponent,
    AdminLoadingStateComponent,
    AdminErrorStateComponent,
    AdminEmptyStateComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './services-list.component.html',
  styleUrls: ['./services-list.component.css']
})
export class ServicesListComponent implements OnInit {
  private readonly servicesService = inject(AdminServicesService);
  private readonly categoriesService = inject(AdminCategoriesService);
  readonly authService = inject(AuthService);
  private readonly langService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toast = inject(ToastService);
  readonly currencyService = inject(CurrencyService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly draggedServiceId = signal<number | null>(null);
  readonly dragOverServiceId = signal<number | null>(null);
  readonly reorderingId = signal<number | null>(null);

  readonly services = signal<ServiceItem[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly loading = signal<boolean>(true);
  readonly loadError = signal<boolean>(false);
  readonly errorKey = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly failedImages = signal<Record<number, boolean>>({});

  // Form Modal State
  readonly isFormOpen = signal<boolean>(false);
  readonly editingService = signal<ServiceItem | null>(null);

  // Delete Confirm Modal State
  readonly isDeleteConfirmOpen = signal<boolean>(false);
  readonly deletingServiceId = signal<number | null>(null);

  // Available Vehicles Inspection Modal State (Useful for both Admin and Staff)
  readonly selectedServiceForVehicles = signal<ServiceItem | null>(null);
  readonly availableVehiclesList = signal<any[]>([]);
  readonly vehiclesLoading = signal<boolean>(false);

  // Filters
  readonly searchQuery = signal<string>('');
  readonly selectedCategoryId = signal<number | 'all'>('all');
  readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');

  // Role Permissions
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly isEmployee = computed(() => this.authService.isEmployee());

  get currentLang(): string {
    return this.langService.currentLang();
  }

  readonly stats = computed(() => {
    const list = this.services();
    return {
      total: list.length,
      active: list.filter(s => s.isActive).length,
      inactive: list.filter(s => !s.isActive).length
    };
  });

  readonly filteredServices = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const catId = this.selectedCategoryId();
    const filter = this.statusFilter();

    return this.services().filter(s => {
      const matchesQuery = !query ||
        s.name.toLowerCase().includes(query) ||
        (s.description && s.description.toLowerCase().includes(query)) ||
        (s.categoryName && s.categoryName.toLowerCase().includes(query)) ||
        (s.fromLocation && s.fromLocation.toLowerCase().includes(query)) ||
        (s.toLocation && s.toLocation.toLowerCase().includes(query));

      const matchesCategory = catId === 'all' || s.categoryId === catId;

      const matchesStatus = filter === 'all' ||
        (filter === 'active' && s.isActive) ||
        (filter === 'inactive' && !s.isActive);

      return matchesQuery && matchesCategory && matchesStatus;
    });
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadData();
    }
  }

  loadData(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.errorKey.set(null);
    this.errorMessage.set(null);
    this.failedImages.set({});

    const adminRole = this.isAdmin();

    // 1. Load categories for dropdown filter
    this.categoriesService.getAllCategories(undefined, false, adminRole).subscribe({
      next: (catRes) => {
        this.categories.set(catRes.data || []);
      }
    });

    // 2. Load services (role-aware: /api/admin/services or /api/Services)
    this.servicesService.getAllServices(adminRole ? { activeOnly: false } : undefined, adminRole).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.loadError.set(false);
        this.services.set(res.data || []);
      },
      error: (err: any) => {
        this.loading.set(false);
        this.loadError.set(true);
        const serverMsg = err?.error?.message;
        if (serverMsg) {
          this.errorMessage.set(serverMsg);
        } else {
          this.errorKey.set('servicesPage.errorLoading');
        }
      }
    });
  }

  openCreateModal(): void {
    this.editingService.set(null);
    this.isFormOpen.set(true);
  }

  openEditModal(service: ServiceItem): void {
    this.editingService.set(service);
    this.isFormOpen.set(true);
  }

  closeFormModal(): void {
    this.isFormOpen.set(false);
    this.editingService.set(null);
  }

  onServiceSaved(savedService: ServiceItem): void {
    const isEdit = !!this.editingService();
    this.closeFormModal();
    const key = isEdit ? 'servicesPage.updatedSuccess' : 'servicesPage.createdSuccess';
    const msg = this.transloco.translate(key);
    this.successMessage.set(msg);
    this.toast.success(msg);
    setTimeout(() => this.successMessage.set(null), 4000);
    this.loadData();
  }

  toggleStatus(service: ServiceItem): void {
    if (!this.isAdmin()) return;

    const nextStatus = !service.isActive;
    this.errorMessage.set(null);

    this.servicesService.updateStatus(service.id, nextStatus).subscribe({
      next: () => {
        this.services.update(list =>
          list.map(s => s.id === service.id ? { ...s, isActive: nextStatus } : s)
        );
        const msg = this.transloco.translate('servicesPage.statusSuccess');
        this.successMessage.set(msg);
        this.toast.success(msg);
        setTimeout(() => this.successMessage.set(null), 3000);
      },
      error: (err: any) => {
        const msg = err?.error?.message || this.transloco.translate('servicesPage.errorSaving');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }

  confirmDelete(id: number): void {
    if (!this.isAdmin()) return;
    this.deletingServiceId.set(id);
    this.isDeleteConfirmOpen.set(true);
  }

  closeDeleteConfirm(): void {
    this.isDeleteConfirmOpen.set(false);
    this.deletingServiceId.set(null);
  }

  executeDelete(): void {
    const id = this.deletingServiceId();
    if (!id || !this.isAdmin()) return;

    this.servicesService.deleteService(id, false).subscribe({
      next: () => {
        this.closeDeleteConfirm();
        this.services.update(list => list.map(s => s.id === id ? { ...s, isActive: false } : s));
        const msg = this.transloco.translate('servicesPage.deletedSuccess');
        this.successMessage.set(msg);
        this.toast.success(msg);
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err: any) => {
        this.closeDeleteConfirm();
        const msg = err?.error?.message || this.transloco.translate('servicesPage.errorDeleting');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }

  onDragStart(id: number): void {
    if (!this.isAdmin()) return;
    this.draggedServiceId.set(id);
  }

  onDragOver(event: DragEvent, targetId: number): void {
    if (!this.isAdmin() || this.draggedServiceId() === null) return;
    event.preventDefault();
    if (this.dragOverServiceId() !== targetId) {
      this.dragOverServiceId.set(targetId);
    }
  }

  onDragEnd(): void {
    this.draggedServiceId.set(null);
    this.dragOverServiceId.set(null);
  }

  onDrop(event: DragEvent, targetId: number): void {
    event.preventDefault();
    const sourceId = this.draggedServiceId();
    this.onDragEnd();
    if (!this.isAdmin() || sourceId === null || sourceId === targetId) return;

    this.reorderServices(sourceId, targetId);
  }

  moveOrder(service: ServiceItem, delta: -1 | 1): void {
    if (!this.isAdmin()) return;
    const list = this.filteredServices();
    const idx = list.findIndex(s => s.id === service.id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return;

    this.reorderServices(service.id, list[targetIdx].id);
  }

  private reorderServices(sourceId: number, targetId: number): void {
    const all = [...this.services()].sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
    const fromIdx = all.findIndex(s => s.id === sourceId);
    const toIdx = all.findIndex(s => s.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    const [moved] = all.splice(fromIdx, 1);
    all.splice(toIdx, 0, moved);

    const updated = all.map((item, idx) => ({ ...item, displayOrder: idx + 1 }));
    this.services.set(updated);
    this.reorderingId.set(sourceId);

    this.servicesService.updateDisplayOrder(sourceId, toIdx + 1).subscribe({
      next: () => {
        this.reorderingId.set(null);
        this.toast.success(this.transloco.translate('servicesPage.orderUpdated'));
        this.loadData();
      },
      error: (err: any) => {
        this.reorderingId.set(null);
        this.toast.error(err?.error?.message || this.transloco.translate('servicesPage.errorSaving'));
        this.loadData();
      }
    });
  }

  viewAvailableVehicles(service: ServiceItem): void {
    this.selectedServiceForVehicles.set(service);
    this.vehiclesLoading.set(true);
    this.availableVehiclesList.set([]);

    const now = new Date();
    const query = {
      pickupDateTime: new Date(now.getTime() + 2 * 3600 * 1000).toISOString(),
      numberOfPassengers: 2,
      numberOfLuggage: 1
    };

    this.servicesService.getAvailableVehicles(service.id, query).subscribe({
      next: (res) => {
        this.vehiclesLoading.set(false);
        this.availableVehiclesList.set(res.data?.availableVehicles || res.data || []);
      },
      error: () => {
        this.vehiclesLoading.set(false);
      }
    });
  }

  closeVehiclesModal(): void {
    this.selectedServiceForVehicles.set(null);
    this.availableVehiclesList.set([]);
  }

  getServiceImage(service: ServiceItem): string | null {
    if (this.failedImages()[service.id]) return null;
    return resolveMediaUrl(service.imageUrl || service.image);
  }

  markImageFailed(serviceId: number): void {
    this.failedImages.update(map => ({ ...map, [serviceId]: true }));
  }
}
