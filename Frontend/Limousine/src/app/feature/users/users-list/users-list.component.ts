import { Component, ChangeDetectionStrategy, PLATFORM_ID, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { UsersService } from '../../../core/services/users.service';
import { AdminBadgeService } from '../../../core/services/admin-badge.service';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { ToastService } from '../../../core/services/toast.service';
import { resolveMediaUrl } from '../../../core/utils/media.utils';
import { UserItem } from '../../../core/interfaces/api.models';
import { UserDetailModalComponent } from '../user-detail-modal/user-detail-modal.component';
import { UserCreateModalComponent } from '../user-create-modal/user-create-modal.component';
import { AdminLoadingStateComponent } from '../../../shared/components/admin-state/admin-loading-state.component';
import { AdminErrorStateComponent } from '../../../shared/components/admin-state/admin-error-state.component';
import { AdminEmptyStateComponent } from '../../../shared/components/admin-state/admin-empty-state.component';
import { AdminPaginationComponent } from '../../../shared/components/admin-pagination/admin-pagination.component';
import { exportToCsv } from '../../../core/utils/export.utils';

@Component({
  selector: 'app-users-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoPipe,
    UserDetailModalComponent,
    UserCreateModalComponent,
    AdminLoadingStateComponent,
    AdminErrorStateComponent,
    AdminEmptyStateComponent,
    AdminPaginationComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users-list.component.html',
  styleUrls: ['./users-list.component.css']
})
export class UsersListComponent implements OnInit {
  private readonly usersService = inject(UsersService);
  private readonly adminBadgeService = inject(AdminBadgeService);
  readonly authService = inject(AuthService);
  private readonly langService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);

  readonly users = signal<UserItem[]>([]);
  readonly loading = signal<boolean>(true);
  readonly loadError = signal<boolean>(false);
  readonly errorKey = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly togglingId = signal<number | null>(null);
  readonly roleUpdatingId = signal<number | null>(null);

  // Search & Role filters
  readonly searchQuery = signal<string>('');
  readonly selectedRole = signal<string>('all');

  // Modal State
  readonly selectedUserForModal = signal<UserItem | null>(null);
  readonly isModalOpen = signal<boolean>(false);
  readonly isCreateModalOpen = signal<boolean>(false);

  // Current logged in admin
  readonly currentUser = computed(() => this.authService.currentUser());
  readonly isAdmin = computed(() => this.authService.isAdmin());

  get currentLang(): string {
    return this.langService.currentLang();
  }

  getRoleName(u: UserItem): string {
    if (u.roleName) return u.roleName;
    const r = (u as any).role;
    if (r === 1 || r === '1' || r === 'Admin') return 'Admin';
    if (r === 3 || r === '3' || r === 'Employee') return 'Employee';
    if (r === 2 || r === '2' || r === 'Customer') return 'Customer';
    return String(r || 'Customer');
  }

  getUserAvatar(u: UserItem): string | null {
    return resolveMediaUrl(u.avatarUrl);
  }

  readonly filteredUsers = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const roleFilter = this.selectedRole().toLowerCase();

    return this.users().filter(u => {
      const roleStr = this.getRoleName(u).toLowerCase();
      const matchesQuery = !query ||
        u.fullName?.toLowerCase().includes(query) ||
        u.email?.toLowerCase().includes(query) ||
        u.phoneNumber?.toLowerCase().includes(query);

      const matchesRole = roleFilter === 'all' || roleStr === roleFilter;

      return matchesQuery && matchesRole;
    });
  });

  readonly stats = computed(() => {
    const all = this.users();
    return {
      total: all.length,
      admins: all.filter(u => this.getRoleName(u).toLowerCase() === 'admin').length,
      employees: all.filter(u => this.getRoleName(u).toLowerCase() === 'employee').length,
      customers: all.filter(u => this.getRoleName(u).toLowerCase() === 'customer').length,
      active: all.filter(u => u.isActive).length
    };
  });

  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  readonly paginatedUsers = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredUsers().slice(start, start + this.pageSize());
  });

  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(1);
  }

  exportCsv(): void {
    const headers = ['Full Name', 'Email', 'Phone', 'Role', 'Status', 'Created At'];
    const rows = this.filteredUsers().map(u => [
      u.fullName, u.email, u.phoneNumber || '', this.getRoleName(u), u.isActive ? 'Active' : 'Inactive', u.createdAt
    ]);
    exportToCsv(`users-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    this.toast.success(this.transloco.translate('common.exportSuccess'));
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadUsers();
    }
    this.route.queryParams.subscribe(params => {
      if (typeof params['search'] === 'string') {
        this.searchQuery.set(params['search']);
        this.currentPage.set(1);
      }
    });
  }

  loadUsers(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.errorKey.set(null);
    this.errorMessage.set(null);

    this.usersService.getUsers().subscribe({
      next: (res) => {
        this.loading.set(false);
        this.loadError.set(false);
        this.users.set(res.data || []);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(true);
        const serverMsg = err?.error?.message;
        if (serverMsg) {
          this.errorMessage.set(serverMsg);
        } else {
          this.errorKey.set('users.errorLoading');
        }
      }
    });
  }

  openUserModal(user: UserItem): void {
    this.selectedUserForModal.set(user);
    this.isModalOpen.set(true);
  }

  closeUserModal(): void {
    this.isModalOpen.set(false);
    this.selectedUserForModal.set(null);
  }

  openCreateModal(): void {
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.isCreateModalOpen.set(false);
  }

  onUserCreated(createdUser: UserItem): void {
    this.closeCreateModal();
    if (createdUser) {
      this.users.update(list => [createdUser, ...list]);
    } else {
      this.loadUsers();
    }
    this.adminBadgeService.refresh();
  }

  isCurrentUser(user: UserItem | null): boolean {
    if (!user) return false;
    const cur = this.currentUser();
    return !!cur && cur.id === user.id;
  }

  deleteUser(user: UserItem): void {
    if (this.isCurrentUser(user) || !confirm(`Delete ${user.fullName} (${user.email}) permanently?`)) {
      return;
    }

    this.usersService.deleteUser(user.id).subscribe({
      next: () => {
        this.users.update(list => list.filter(u => u.id !== user.id));
        this.toast.success('User deleted successfully.');
      },
      error: err => this.toast.error(err?.error?.message || 'Could not delete this user.')
    });
  }

  toggleUserStatus(user: UserItem): void {
    if (this.isCurrentUser(user)) {
      const msg = this.transloco.translate('users.cannotDeactivateSelf');
      this.errorMessage.set(msg);
      this.toast.error(msg);
      return;
    }

    const nextStatus = !user.isActive;
    this.togglingId.set(user.id);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.usersService.toggleStatus(user.id, nextStatus).subscribe({
      next: () => {
        this.togglingId.set(null);
        this.users.update(list =>
          list.map(u => u.id === user.id ? { ...u, isActive: nextStatus } : u)
        );

        const curModal = this.selectedUserForModal();
        if (curModal && curModal.id === user.id) {
          this.selectedUserForModal.set({ ...curModal, isActive: nextStatus });
        }

        const msg = this.transloco.translate('users.statusUpdatedSuccess');
        this.successMessage.set(msg);
        this.toast.success(msg);
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err) => {
        this.togglingId.set(null);
        const msg = err?.error?.message || this.transloco.translate('users.statusUpdateError');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      }
    });
  }

  changeUserRole(user: UserItem, newRole: string): void {
    if (this.isCurrentUser(user) || this.getRoleName(user) === newRole) return;

    this.roleUpdatingId.set(user.id);
    this.usersService.updateRole(user.id, newRole).subscribe({
      next: (res) => {
        this.roleUpdatingId.set(null);
        const updatedRole = res.data?.roleName || res.data?.role || newRole;
        this.users.update(list =>
          list.map(u => u.id === user.id ? { ...u, role: updatedRole, roleName: updatedRole } : u)
        );
        this.toast.success(this.transloco.translate('users.roleUpdatedSuccess'));
      },
      error: (err) => {
        this.roleUpdatingId.set(null);
        this.toast.error(err?.error?.message || this.transloco.translate('users.roleUpdateError'));
        this.loadUsers();
      }
    });
  }

  getRoleClass(u: UserItem): string {
    return this.getRoleName(u).toLowerCase();
  }
}
