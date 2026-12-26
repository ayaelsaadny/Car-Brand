import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, catchError, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, Vehicle, ServiceItem, Category, WebsiteSetting, Review, CreateReviewRequest, ValidateReviewTokenResult, ServicePackage } from '../interfaces/api.models';

@Injectable({
  providedIn: 'root'
})
export class PublicService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  getServices(): Observable<ServiceItem[]> {
    return this.http.get<ApiResponse<ServiceItem[]>>(`${this.apiUrl}/Services`).pipe(
      map(res => res.data || []),
      catchError(err => {
        console.error('Error fetching services:', err);
        return of([]);
      })
    );
  }

  /** Active packages (trips) of a service, in the current language */
  getServicePackages(serviceId: number): Observable<ServicePackage[]> {
    return this.http.get<ApiResponse<ServicePackage[]>>(this.apiUrl + '/Services/' + serviceId + '/packages').pipe(
      map(res => res.data || []),
      catchError(() => of([] as ServicePackage[]))
    );
  }

  /** One active package by id (null when it does not exist) */
  getPackage(id: number): Observable<ServicePackage | null> {
    return this.http.get<ApiResponse<ServicePackage>>(this.apiUrl + '/packages/' + id).pipe(
      map(res => res.data || null),
      catchError(() => of(null as ServicePackage | null))
    );
  }

  getVehicles(): Observable<Vehicle[]> {
    return this.http.get<ApiResponse<Vehicle[]>>(`${this.apiUrl}/Vehicles`).pipe(
      map(res => res.data || []),
      catchError(err => {
        console.error('Error fetching vehicles:', err);
        return of([]);
      })
    );
  }

  getCategories(): Observable<Category[]> {
    return this.http.get<ApiResponse<Category[]>>(`${this.apiUrl}/Categories`).pipe(
      map(res => res.data || []),
      catchError(err => {
        console.error('Error fetching categories:', err);
        return of([]);
      })
    );
  }

  getSettings(): Observable<WebsiteSetting[]> {
    return this.http.get<ApiResponse<WebsiteSetting[]>>(`${this.apiUrl}/Settings`).pipe(
      map(res => res.data || []),
      catchError(err => {
        console.error('Error fetching settings:', err);
        return of([]);
      })
    );
  }

  getReviews(): Observable<Review[]> {
    return this.http.get<ApiResponse<Review[]>>(`${this.apiUrl}/Reviews`).pipe(
      map(res => res.data || []),
      catchError(err => {
        console.error('Error fetching reviews:', err);
        return of([]);
      })
    );
  }

  submitReview(payload: CreateReviewRequest): Observable<ApiResponse<Review>> {
    return this.http.post<ApiResponse<Review>>(`${this.apiUrl}/Reviews`, payload);
  }

  validateReviewToken(token: string): Observable<ApiResponse<ValidateReviewTokenResult>> {
    return this.http.get<ApiResponse<ValidateReviewTokenResult>>(`${this.apiUrl}/Reviews/validate-token?token=${encodeURIComponent(token)}`);
  }
}
