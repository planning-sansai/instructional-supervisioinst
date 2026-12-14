import { Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { EvaluationService } from '../../core/evaluation.service';

@Component({ selector: 'app-dashboard', imports: [RouterLink], templateUrl: './dashboard.component.html', styleUrl: './dashboard.component.scss' })
export class DashboardComponent {
  readonly visible = computed(() => {
    const account = this.auth.currentAccount();
    const all = this.evaluations.evaluations();
    return this.auth.canViewSchoolwide() ? all : all.filter(item => item.account === account?.username);
  });
  readonly completed = computed(() => this.visible().filter(item => item.status === 'completed'));
  readonly period = computed(() => {
    const latest = this.visible()[0];
    return latest ? `ภาคเรียนที่ ${latest.term} / ${latest.academicYear}` : 'ยังไม่มีข้อมูล';
  });
  readonly average = computed(() => {
    const results = this.completed().map(item => this.evaluations.calculate(item.scores).rawPercent);
    return results.length ? results.reduce((a, b) => a + b, 0) / results.length : 0;
  });
  readonly quality = computed(() => {
    const labels = ['ดีมาก', 'ดี', 'พอใช้', 'ควรปรับปรุง', 'ไม่ผ่าน'];
    const values = labels.map(label => ({ label, count: this.completed().filter(item => this.evaluations.calculate(item.scores).label === label).length }));
    const max = Math.max(...values.map(item => item.count), 1);
    return values.map(item => ({ ...item, width: Math.max((item.count / max) * 100, item.count ? 10 : 0) }));
  });
  constructor(readonly auth: AuthService, readonly evaluations: EvaluationService) { void evaluations.load(); }
  statusText(status: string): string { return ({ completed: 'เสร็จสมบูรณ์', 'awaiting-signature': 'รอลงนาม', draft: 'ฉบับร่าง', cancelled: 'ยกเลิก' } as Record<string, string>)[status]; }
  day(date: string): string { return new Intl.DateTimeFormat('th-TH', { day: '2-digit' }).format(new Date(`${date}T00:00:00`)); }
  month(date: string): string { return new Intl.DateTimeFormat('th-TH', { month: 'short' }).format(new Date(`${date}T00:00:00`)); }
}
