import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { EvaluationService } from '../../core/evaluation.service';
import { EvaluationRecord } from '../../core/models';

@Component({ selector: 'app-evaluations', imports: [FormsModule, RouterLink], templateUrl: './evaluations.component.html', styleUrl: './evaluations.component.scss' })
export class EvaluationsComponent {
  search = signal(''); status = signal('all'); copied = signal('');
  readonly records = computed(() => {
    const account = this.auth.currentAccount();
    const query = this.search().toLowerCase();
    return this.evaluations.evaluations().filter(item => (this.auth.canViewSchoolwide() || item.account === account?.username) && (this.status() === 'all' || item.status === this.status()) && [item.teacherName, item.evaluatorName, item.subject, item.id].join(' ').toLowerCase().includes(query));
  });
  constructor(readonly auth: AuthService, readonly evaluations: EvaluationService) { void evaluations.load(); }
  statusText(status: string): string { return ({ completed: 'เสร็จสมบูรณ์', 'awaiting-signature': 'รอลงนาม', draft: 'ฉบับร่าง', cancelled: 'ยกเลิก' } as Record<string, string>)[status]; }
  canEdit(item: EvaluationRecord): boolean { return item.status === 'draft' && (this.auth.isAdmin() || item.account === this.auth.currentAccount()?.username); }
  async copyLink(id: string): Promise<void> {
    const record = this.evaluations.find(id);
    if (!record || record.status !== 'awaiting-signature') return;
    try {
      const token = await this.evaluations.createSigningLink(id);
      const basePath = document.querySelector('base')?.getAttribute('href') || '/';
      const signingUrl = new URL(`${basePath.replace(/\/?$/, '/')}sign/${token}`, location.origin).toString();
      await navigator.clipboard?.writeText(signingUrl);
      this.copied.set(id);
      setTimeout(() => this.copied.set(''), 1800);
    } catch (error) {
      this.copied.set(this.auth.errorMessage(error, 'สร้างลิงก์ไม่สำเร็จ'));
    }
  }
}
