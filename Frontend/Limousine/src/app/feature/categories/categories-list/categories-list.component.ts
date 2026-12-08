import { Component, ChangeDetectionStrategy, PLATFORM_ID, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminCategoriesService } from '../../../core/services/admin-categories.service';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { ToastService } from '../../../core/services/toast.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { Category } from '../../../core/interfaces/api.models';
import { CategoryFormComponent } from '../category-form/category-form.component';
import { AdminLoadingStateComponent } from '../../../shared/components/admin-state/admin-loading-state.component';
import { AdminErrorStateComponent } from '../../../shared/components/admin-state/admin-error-state.component';
import { AdminEmptyStateComponent } from '../../../shared/components/admin-state/admin-empty-state.component';
import { resolveMediaUrl } from '../../../core/utils/media.utils';

@Component({
  selector: 'app-categories-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoPipe,
    CategoryFormComponent,
    AdminLoadingStateComponent,
    AdminErrorStateComponent,
    AdminEmptyStateComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './categories-list.component.html',
  styleUrls: ['./categories-list.component.css']
})
export class CategoriesListComponent implements OnInit {
  private readonly categoriesService = inject(AdminCategoriesService);
  readonly authService = inject(AuthService);
  private readonly langService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toast = inject(ToastService);
  readonly currencyService = inject(CurrencyService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly categories = signal<Category[]>([]);
  readonly loading = signal<boolean>(true);
  readonly loadError = signal<boolean>(false);
  readonly errorKey = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly failedImages = signal<Record<number, boolean>>({});

  // Form Modal State
  readonly isFormOpen = signal<boolean>(false);
  readonly editingCategory = signal<Category | null>(null);

  // Delete Confirm Modal State
  readonly isDeleteConfirmOpen = signal<boolean>(false);
  readonly deletingCategoryId = signal<number | null>(null);

  // Services Inspection Modal State (Useful for both Admin and Staff)
  readonly selectedCategoryServices = signal<Category | null>(null);
  readonly servicesList = signal<any[]>([]);
  readonly servicesLoading = signal<boolean>(false);
  readonly draggedCategoryId = signal<number | null>(null);
  readonly dragOverCategoryId = signal<number | null>(null);
  readonly reorderingId = signal<number | null>(null);

  // Search & Filter
  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');

  // Role Permissions
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly isEmployee = computed(() => this.authService.isEmployee());

  get currentLang(): string {
    return this.langService.currentLang();
  }

  readonly stats = computed(() => {
    const list = this.categories();
    return {
      total: list.length,
      active: list.filter(c => c.isActive).length,
      inactive: list.filter(c => !c.isActive).length
    };
  });

  readonly filteredCategories = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const filter = this.statusFilter();

    return this.categories().filter(c => {
      const matchesQuery = !query ||
        c.name.toLowerCase().includes(query) ||
        (c.description && c.description.toLowerCase().includes(query));

      const matchesStatus = filter === 'all' ||
        (filter === 'active' && c.isActive) ||
        (filter === 'inactive' && !c.isActive);

      return matchesQuery && matchesStatus;
    });
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadCategories();
    }
  }

  loadCategories(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.errorKey.set(null);
    this.errorMessage.set(null);
    this.failedImages.set({});

    const adminRole = this.isAdmin();
    this.categoriesService.getAllCategories(undefined, true, adminRole).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.loadError.set(false);
        this.categories.set(res.data || []);
      },
      error: (err: any) => {
        this.loading.set(false);
        this.loadError.set(true);
        const serverMsg = err?.error?.message;
        if (serverMsg) {
          this.errorMessage.set(serverMsg);
        } else {
          this.errorKey.set('categoriesPage.errorLoading');
        }
      }
    });
  }

  openCreateModal(): void {
    this.editingCategory.set(null);
    this.isFormOpen.set(true);
  }

  openEditModal(category: Category): void {
    this.editingCategory.set(category);
    this.isFormOpen.set(true);
  }

  closeFormModal(): void {
    this.isFormOpen.set(false);
    this.editingCategory.set(null);
  }

  onCategorySaved(savedCategory: Category): void {
    const isEdit = !!this.editingCategory();
    this.closeFormModal();
    const key = isEdit ? 'categoriesPage.updatedSuccess' : 'categoriesPage.createdSuccess';
    const msg = this.transloco.translate(key);
    this.successMessage.set(msg);
    this.toast.success(msg);
    setTimeout(() => this.successMessage.set(null), 4000);
    this.loadCategories();
  }

  toggleStatus(category: Category): void {
    if (!this.isAdmin()) return;

    const nextStatus = !category.isActive;
    this.errorMessage.set(null);

    this.categoriesService.updateStatus(category.id, nextStatus).subscribe({
      next: () => {
        this.categories.update(list =>
          list.map(c => c.id === category.id ? { ...c, isActive: nextStatus } : c)
        );
        const msg = this.transloco.translate('categoriesPage.statusSuccess');
        this.successMessage.set(msg);
        this.toast.success(msg);
        setTimeout(() => this.successMessage.set(null), 3000);
      },
      error: (err: any) => {
        const msg = err?.error?.message || this.transloco.translate('categoriesPage.errorSaving');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }

  confirmDelete(id: number): void {
    if (!this.isAdmin()) return;
    this.deletingCategoryId.set(id);
    this.isDeleteConfirmOpen.set(true);
  }

  closeDeleteConfirm(): void {
    this.isDeleteConfirmOpen.set(false);
    this.deletingCategoryId.set(null);
  }

  executeDelete(): void {
    const id = this.deletingCategoryId();
    if (!id || !this.isAdmin()) return;

    this.categoriesService.deleteCategory(id, false).subscribe({
      next: () => {
        this.closeDeleteConfirm();
        this.categories.update(list => list.filter(c => c.id !== id));
        const msg = this.transloco.translate('categoriesPage.deletedSuccess');
        this.successMessage.set(msg);
        this.toast.success(msg);
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err: any) => {
        this.closeDeleteConfirm();
        const msg = err?.error?.message || this.transloco.translate('categoriesPage.errorDeleting');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }

  viewCategoryServices(category: Category): void {
    this.selectedCategoryServices.set(category);
    this.servicesLoading.set(true);
    this.servicesList.set([]);

    this.categoriesService.getCategoryServices(category.id).subscribe({
      next: (res) => {
        this.servicesLoading.set(false);
        this.servicesList.set(res.data || []);
      },
      error: () => {
        this.servicesLoading.set(false);
      }
    });
  }

  closeServicesModal(): void {
    this.selectedCategoryServices.set(null);
    this.servicesList.set([]);
  }

  getCategoryImage(category: Category): string | null {
    if (this.failedImages()[category.id]) return null;
    return resolveMediaUrl(category.imageUrl || category.image);
  }

  markImageFailed(categoryId: number): void {
    this.failedImages.update(map => ({ ...map, [categoryId]: true }));
  }

  onDragStart(id: number): void {
    if (!this.isAdmin()) return;
    this.draggedCategoryId.set(id);
  }

  onDragOver(event: DragEvent, targetId: number): void {
    if (!this.isAdmin() || this.draggedCategoryId() === null) return;
    event.preventDefault();
    if (this.dragOverCategoryId() !== targetId) {
      this.dragOverCategoryId.set(targetId);
    }
  }

  onDragEnd(): void {
    this.draggedCategoryId.set(null);
    this.dragOverCategoryId.set(null);
  }

  onDrop(event: DragEvent, targetId: number): void {
    event.preventDefault();
    const sourceId = this.draggedCategoryId();
    this.onDragEnd();
    if (!this.isAdmin() || sourceId === null || sourceId === targetId) return;
    this.reorderCategories(sourceId, targetId);
  }

  moveOrder(category: Category, delta: -1 | 1): void {
    if (!this.isAdmin()) return;
    const list = this.filteredCategories();
    const idx = list.findIndex(c => c.id === category.id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return;
    this.reorderCategories(category.id, list[targetIdx].id);
  }

  private reorderCategories(sourceId: number, targetId: number): void {
    const all = [...this.categories()].sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
    const fromIdx = all.findIndex(c => c.id === sourceId);
    const toIdx = all.findIndex(c => c.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    const [moved] = all.splice(fromIdx, 1);
    all.splice(toIdx, 0, moved);

    const updated = all.map((item, idx) => ({ ...item, displayOrder: idx + 1 }));
    this.categories.set(updated);
    this.reorderingId.set(sourceId);

    this.categoriesService.updateDisplayOrder(sourceId, toIdx + 1).subscribe({
      next: () => {
        this.reorderingId.set(null);
        this.toast.success(this.transloco.translate('categoriesPage.orderUpdated'));
        this.loadCategories();
      },
      error: (err: any) => {
        this.reorderingId.set(null);
        this.toast.error(err?.error?.message || this.transloco.translate('categoriesPage.errorSaving'));
        this.loadCategories();
      }
    });
  }
}
