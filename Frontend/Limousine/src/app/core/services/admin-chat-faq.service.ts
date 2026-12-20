import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../tokens/api-url.token';
import { ApiResponse } from '../interfaces/api.models';

export interface ChatFaq {
  id: number;
  category: string | null;
  questionEn: string;
  questionFr: string | null;
  answerEn: string;
  answerFr: string | null;
  isActive: boolean;
  displayOrder: number;
  updatedAtUtc: string;
}

export interface ChatFaqRequest {
  category: string | null;
  questionEn: string;
  questionFr: string | null;
  answerEn: string;
  answerFr: string | null;
  isActive: boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminChatFaqService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly endpoint = `${this.apiUrl}/admin/chat-faq`;

  getAll(): Observable<ApiResponse<ChatFaq[]>> {
    return this.http.get<ApiResponse<ChatFaq[]>>(this.endpoint);
  }

  create(body: ChatFaqRequest): Observable<ApiResponse<ChatFaq>> {
    return this.http.post<ApiResponse<ChatFaq>>(this.endpoint, body);
  }

  update(id: number, body: ChatFaqRequest): Observable<ApiResponse<ChatFaq>> {
    return this.http.put<ApiResponse<ChatFaq>>(`${this.endpoint}/${id}`, body);
  }

  remove(id: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.endpoint}/${id}`);
  }
}