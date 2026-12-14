import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from './api.config';
import { Account } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly currentAccount = signal<Account | null>(null);
  readonly isSignedIn = computed(() => !!this.currentAccount());
  readonly canViewSchoolwide = computed(() => ['management', 'admin'].includes(this.currentAccount()?.role ?? ''));
  readonly isAdmin = computed(() => this.currentAccount()?.role === 'admin');
  private sessionRequest?: Promise<boolean>;

  constructor(private readonly http: HttpClient, private readonly router: Router) {}

  ensureSession(): Promise<boolean> {
    if (this.currentAccount()) return Promise.resolve(true);
    if (!this.sessionRequest) {
      this.sessionRequest = firstValueFrom(this.http.get<{ account: Account }>(`${API_BASE_URL}/auth/me`, { withCredentials: true }))
        .then(response => { this.currentAccount.set(response.account); return true; })
        .catch(() => { this.currentAccount.set(null); return false; })
        .finally(() => { this.sessionRequest = undefined; });
    }
    return this.sessionRequest;
  }

  async login(username: string, password: string): Promise<boolean> {
    try {
      const response = await firstValueFrom(this.http.post<{ account: Account }>(`${API_BASE_URL}/auth/login`, { username, password }, { withCredentials: true }));
      this.currentAccount.set(response.account);
      return true;
    } catch {
      this.currentAccount.set(null);
      return false;
    }
  }

  async logout(): Promise<void> {
    const token = this.currentAccount()?.csrfToken ?? '';
    try {
      await firstValueFrom(this.http.post(`${API_BASE_URL}/auth/logout`, {}, { withCredentials: true, headers: this.csrfHeaders(token) }));
    } finally {
      this.currentAccount.set(null);
      await this.router.navigate(['/login']);
    }
  }

  async updateOwnAccount(currentPassword: string, username: string, newPassword: string): Promise<Account> {
    const response = await firstValueFrom(this.http.put<{ account: Account }>(`${API_BASE_URL}/account`, { currentPassword, username, newPassword }, { withCredentials: true, headers: this.csrfHeaders() }));
    this.currentAccount.set(response.account);
    return response.account;
  }

  csrfHeaders(token = this.currentAccount()?.csrfToken ?? ''): HttpHeaders {
    return new HttpHeaders(token ? { 'X-CSRF-Token': token } : {});
  }

  errorMessage(error: unknown, fallback = 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ'): string {
    if (error instanceof HttpErrorResponse) {
      return error.error?.error?.message || fallback;
    }
    return fallback;
  }
}
