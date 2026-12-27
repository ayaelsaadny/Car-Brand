import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../tokens/api-url.token';
import {
  ApiResponse,
  UserItem,
  ToggleUserStatusRequest,
  CreateUserRequest,
  UpdateUserRoleRequest
} from '../interfaces/api.models';

@Injectable({
  providedIn: 'root'
})
export class UsersService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /**
   * Retrieves all users (Admin only)
   */
  getUsers(): Observable<ApiResponse<UserItem[]>> {
    return this.http.get<ApiResponse<UserItem[]>>(`${this.apiUrl}/Users`);
  }

  /**
   * Retrieves a single user by ID (Admin only)
   */
  getUserById(id: number): Observable<ApiResponse<UserItem>> {
    return this.http.get<ApiResponse<UserItem>>(`${this.apiUrl}/Users/${id}`);
  }

  /**
   * Creates a new user account (Admin only)
   */
  createUser(dto: CreateUserRequest): Observable<ApiResponse<UserItem>> {
    return this.http.post<ApiResponse<UserItem>>(`${this.apiUrl}/Users`, dto);
  }

  /**
   * Toggles activation status for a user (Admin only)
   */
  deleteUser(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.apiUrl}/Users/${id}`);
  }

  toggleStatus(id: number, isActive: boolean): Observable<ApiResponse<void>> {
    const body: ToggleUserStatusRequest = { isActive };
    return this.http.put<ApiResponse<void>>(`${this.apiUrl}/Users/${id}/status`, body);
  }

  /**
   * Updates user role (Admin only)
   */
  updateRole(id: number, role: string): Observable<ApiResponse<UserItem>> {
    const body: UpdateUserRoleRequest = { role };
    return this.http.put<ApiResponse<UserItem>>(`${this.apiUrl}/Users/${id}/role`, body);
  }
}
