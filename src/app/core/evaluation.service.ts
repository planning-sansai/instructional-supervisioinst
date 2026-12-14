import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from './api.config';
import { AuthService } from './auth.service';
import { EVALUATION_ITEMS } from './mock-data';
import { AuditLogEntry, EvaluationRecord, EvaluationVersion, ManagedAccount, QualityResult, ScoreEditRequest, SigningRecord } from './models';

@Injectable({ providedIn: 'root' })
export class EvaluationService {
  readonly items = EVALUATION_ITEMS;
  readonly evaluations = signal<EvaluationRecord[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  private loadRequest?: Promise<void>;

  constructor(private readonly http: HttpClient, private readonly auth: AuthService) {}

  calculate(scores: Record<string, number>): QualityResult {
    const total = Object.values(scores).reduce((sum, value) => sum + Number(value || 0), 0);
    const rawPercent = (total / 125) * 100;
    const roundedPercent = Math.round(rawPercent);
    const label = roundedPercent >= 91 ? 'ดีมาก' : roundedPercent >= 81 ? 'ดี' : roundedPercent >= 71 ? 'พอใช้' : roundedPercent >= 61 ? 'ควรปรับปรุง' : 'ไม่ผ่าน';
    return { total, rawPercent, roundedPercent, label };
  }

  hasScores(scores: Record<string, number> | null | undefined): boolean {
    return !!scores && Object.keys(scores).length > 0;
  }

  load(force = false): Promise<void> {
    if (this.loadRequest && !force) return this.loadRequest;
    this.loading.set(true);
    this.error.set('');
    this.loadRequest = firstValueFrom(this.http.get<{ records: EvaluationRecord[] }>(`${API_BASE_URL}/evaluations`, { withCredentials: true }))
      .then(response => this.evaluations.set(response.records))
      .catch(error => { this.error.set(this.auth.errorMessage(error)); throw error; })
      .finally(() => { this.loading.set(false); this.loadRequest = undefined; });
    return this.loadRequest;
  }

  async get(id: string): Promise<EvaluationRecord> {
    const response = await firstValueFrom(this.http.get<{ record: EvaluationRecord }>(`${API_BASE_URL}/evaluations/${encodeURIComponent(id)}`, { withCredentials: true }));
    this.upsert(response.record);
    return response.record;
  }

  async save(record: EvaluationRecord): Promise<EvaluationRecord> {
    const exists = this.evaluations().some(item => item.id === record.id);
    const request = exists
      ? this.http.put<{ record: EvaluationRecord }>(`${API_BASE_URL}/evaluations/${encodeURIComponent(record.id)}`, record, this.options())
      : this.http.post<{ record: EvaluationRecord }>(`${API_BASE_URL}/evaluations`, record, this.options());
    const response = await firstValueFrom(request);
    this.upsert(response.record);
    return response.record;
  }

  find(id: string): EvaluationRecord | undefined {
    return this.evaluations().find(item => item.id === id);
  }

  async createSigningLink(id: string): Promise<string> {
    const response = await firstValueFrom(this.http.post<{ token: string }>(`${API_BASE_URL}/evaluations/${encodeURIComponent(id)}/signing-link`, {}, this.options()));
    return response.token;
  }

  async loadSigning(token: string): Promise<SigningRecord> {
    const response = await firstValueFrom(this.http.get<{ record: SigningRecord }>(`${API_BASE_URL}/sign/${encodeURIComponent(token)}`));
    return response.record;
  }

  async submitSignature(token: string, signatureDataUrl: string): Promise<void> {
    await firstValueFrom(this.http.post(`${API_BASE_URL}/sign/${encodeURIComponent(token)}`, { signatureDataUrl }));
  }

  async unlock(id: string, reason: string): Promise<EvaluationRecord> {
    const response = await firstValueFrom(this.http.post<{ record: EvaluationRecord }>(`${API_BASE_URL}/admin/evaluations/${encodeURIComponent(id)}/unlock`, { reason }, this.options()));
    this.upsert(response.record);
    return response.record;
  }

  async cancel(id: string, reason: string): Promise<EvaluationRecord> {
    const response = await firstValueFrom(this.http.post<{ record: EvaluationRecord }>(`${API_BASE_URL}/admin/evaluations/${encodeURIComponent(id)}/cancel`, { reason }, this.options()));
    this.upsert(response.record);
    return response.record;
  }

  async beginTextEdit(id: string): Promise<EvaluationRecord> {
    const response = await firstValueFrom(this.http.post<{ record: EvaluationRecord }>(`${API_BASE_URL}/evaluations/${encodeURIComponent(id)}/begin-text-edit`, {}, this.options()));
    this.upsert(response.record); return response.record;
  }
  async requestScoreEdit(id: string, reason: string): Promise<void> { await firstValueFrom(this.http.post(`${API_BASE_URL}/evaluations/${encodeURIComponent(id)}/score-edit-request`, { reason }, this.options())); await this.load(true); }
  async scoreEditRequests(): Promise<ScoreEditRequest[]> { const response = await firstValueFrom(this.http.get<{ requests: ScoreEditRequest[] }>(`${API_BASE_URL}/admin/score-edit-requests`, { withCredentials: true })); return response.requests; }
  async approveScoreEdit(id: number): Promise<void> { await firstValueFrom(this.http.post(`${API_BASE_URL}/admin/score-edit-requests/${id}/approve`, {}, this.options())); await this.load(true); }
  async versions(id: string): Promise<{ documentNo: string; currentVersion: number; versions: EvaluationVersion[] }> { return firstValueFrom(this.http.get<{ documentNo: string; currentVersion: number; versions: EvaluationVersion[] }>(`${API_BASE_URL}/evaluations/${encodeURIComponent(id)}/versions`, { withCredentials: true })); }
  async auditLogs(page = 1): Promise<{ logs: AuditLogEntry[]; page: number; pages: number; total: number }> { return firstValueFrom(this.http.get<{ logs: AuditLogEntry[]; page: number; pages: number; total: number }>(`${API_BASE_URL}/admin/audit-logs?page=${page}`, { withCredentials: true })); }
  async managedAccounts(): Promise<ManagedAccount[]> { const response = await firstValueFrom(this.http.get<{ accounts: ManagedAccount[] }>(`${API_BASE_URL}/admin/accounts`, { withCredentials: true })); return response.accounts; }
  async resetAccountPassword(id: number, password: string): Promise<void> { await firstValueFrom(this.http.put(`${API_BASE_URL}/admin/accounts/${id}/password`, { password }, this.options())); }
  async updateAccount(id: number, username: string, password: string): Promise<ManagedAccount> { const response = await firstValueFrom(this.http.put<{ account: ManagedAccount }>(`${API_BASE_URL}/admin/accounts/${id}`, { username, password }, this.options())); return response.account; }
  async deleteEvaluation(id: string, reason: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${API_BASE_URL}/admin/evaluations/${encodeURIComponent(id)}`, { ...this.options(), body: { reason } }));
    this.evaluations.update(list => list.filter(item => item.id !== id));
  }

  private options() {
    return { withCredentials: true, headers: this.auth.csrfHeaders() };
  }

  private upsert(record: EvaluationRecord): void {
    const list = this.evaluations();
    this.evaluations.set(list.some(item => item.id === record.id) ? list.map(item => item.id === record.id ? record : item) : [record, ...list]);
  }
}
