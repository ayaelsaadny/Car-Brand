import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../tokens/api-url.token';
import { ApiResponse, Review, ReviewInvitation } from '../interfaces/api.models';

export interface ReviewFilters {
  isApproved?: boolean;
  rating?: number | null;
  fromDate?: string | null;
  toDate?: string | null;
}

export interface GenerateInvitationRequest {
  bookingRequestId?: number | null;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
}

/** Review-link state of one booking: None, Sent, Reviewed or Expired. */
export interface BookingReviewState {
  bookingRequestId: number;
  state: string;
  expiresAt?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AdminReviewsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  private readonly endpoint = `${this.apiUrl}/admin/reviews`;

  /**
   * Retrieves all reviews for moderation with star, date range, and status filters.
   */
  getAllReviews(filters?: ReviewFilters): Observable<ApiResponse<Review[]>> {
    let params = new HttpParams();
    if (filters?.isApproved !== undefined) {
      params = params.set('isApproved', filters.isApproved.toString());
    }
    if (filters?.rating !== undefined && filters.rating !== null) {
      params = params.set('rating', filters.rating.toString());
    }
    if (filters?.fromDate) {
      params = params.set('fromDate', filters.fromDate);
    }
    if (filters?.toDate) {
      params = params.set('toDate', filters.toDate);
    }
    return this.http.get<ApiResponse<Review[]>>(this.endpoint, { params });
  }

  /**
   * Gets the active single-use review link of a completed booking, or creates it.
   */
  getBookingInvitation(bookingId: number): Observable<ApiResponse<ReviewInvitation>> {
    return this.http.post<ApiResponse<ReviewInvitation>>(`${this.endpoint}/booking/${bookingId}/invitation`, {});
  }

  /**
   * Issues a brand new link for a booking. Older unused links stop working.
   */
  resendBookingInvitation(bookingId: number): Observable<ApiResponse<ReviewInvitation>> {
    return this.http.post<ApiResponse<ReviewInvitation>>(`${this.endpoint}/booking/${bookingId}/invitation/resend`, {});
  }

  /**
   * Review-link state (None / Sent / Reviewed / Expired) for a list of bookings.
   */
  getBookingStates(ids: number[]): Observable<ApiResponse<BookingReviewState[]>> {
    let params = new HttpParams();
    for (const id of ids) {
      params = params.append('ids', id.toString());
    }
    return this.http.get<ApiResponse<BookingReviewState[]>>(`${this.endpoint}/booking-states`, { params });
  }

  /**
   * Generates a single-use direct review link.
   */
  generateInvitation(payload: GenerateInvitationRequest): Observable<ApiResponse<ReviewInvitation>> {
    return this.http.post<ApiResponse<ReviewInvitation>>(`${this.endpoint}/invitations`, payload);
  }

  /**
   * Gets the general review link (reusable, not tied to a booking), or creates it.
   */
  getGeneralInvitation(): Observable<ApiResponse<ReviewInvitation>> {
    return this.http.post<ApiResponse<ReviewInvitation>>(`${this.endpoint}/general-invitation`, {});
  }

  /**
   * Issues a brand new general link. The previous general link stops working.
   */
  regenerateGeneralInvitation(): Observable<ApiResponse<ReviewInvitation>> {
    return this.http.post<ApiResponse<ReviewInvitation>>(`${this.endpoint}/general-invitation/regenerate`, {});
  }

  /**
   * Approves a review.
   */
  approveReview(id: number): Observable<ApiResponse> {
    return this.http.put<ApiResponse>(`${this.endpoint}/${id}/approve`, {});
  }

  /**
   * Rejects a review.
   */
  rejectReview(id: number): Observable<ApiResponse> {
    return this.http.put<ApiResponse>(`${this.endpoint}/${id}/reject`, {});
  }

  /**
   * Permanently deletes a review.
   */
  deleteReview(id: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.endpoint}/${id}`);
  }
}