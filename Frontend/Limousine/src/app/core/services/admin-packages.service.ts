import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../tokens/api-url.token';
import { ApiResponse, ServicePackage, SaveServicePackageRequest } from '../interfaces/api.models';

@Injectable({
  providedIn: 'root'
})
export class AdminPackagesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  private endpoint(serviceId: number): string {
    return this.apiUrl + '/admin/services/' + serviceId + '/packages';
  }

  /** All packages of a service, including hidden ones (Admin) */
  getPackages(serviceId: number): Observable<ApiResponse<ServicePackage[]>> {
    return this.http.get<ApiResponse<ServicePackage[]>>(this.endpoint(serviceId));
  }

  createPackage(serviceId: number, dto: SaveServicePackageRequest): Observable<ApiResponse<ServicePackage>> {
    return this.http.post<ApiResponse<ServicePackage>>(this.endpoint(serviceId), dto);
  }

  uploadImage(serviceId: number, id: number, file: File): Observable<ApiResponse<ServicePackage>> {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<ApiResponse<ServicePackage>>(this.endpoint(serviceId) + '/' + id + '/image', data);
  }

  /** One photo of the gallery of a package (returns its url) */
  uploadGalleryImage(serviceId: number, file: File): Observable<ApiResponse<string>> {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<ApiResponse<string>>(this.endpoint(serviceId) + '/gallery-image', data);
  }

  updatePackage(serviceId: number, id: number, dto: SaveServicePackageRequest): Observable<ApiResponse<ServicePackage>> {
    return this.http.put<ApiResponse<ServicePackage>>(this.endpoint(serviceId) + '/' + id, dto);
  }
}
