import { Component, computed, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { EvaluationService } from '../../core/evaluation.service';
import { EvaluationItem, EvaluationRecord } from '../../core/models';
import { exportEvaluationXlsx } from '../../core/xlsx-export';

@Component({
  selector: 'app-evaluation-detail',
  imports: [RouterLink],
  templateUrl: './evaluation-detail.component.html',
  styleUrls: ['./evaluation-detail.component.scss', './evaluation-detail.modal.scss'],
})
export class EvaluationDetailComponent {
  readonly record = signal<EvaluationRecord | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly selectedImage = signal<string | null>(null);
  readonly result = computed(() => this.evaluations.calculate(this.record()?.scores ?? {}));
  readonly sections = ['สภาพทั่วไป', 'บุคลิกภาพ', 'การดำเนินการสอน', 'การวัดและประเมินผล'];

  constructor(
    readonly evaluations: EvaluationService,
    readonly auth: AuthService,
    route: ActivatedRoute,
    private readonly router: Router,
  ) {
    const id = route.snapshot.paramMap.get('id') ?? '';
    void this.load(id);
  }

  itemsFor(section: string): EvaluationItem[] {
    return this.evaluations.items.filter(item => item.section === section);
  }

  dateText(value: string): string {
    if (!value) return '-';
    return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long' }).format(new Date(`${value}T00:00:00`));
  }

  exportExcel(): void {
    const record = this.record();
    if (record) exportEvaluationXlsx(record, this.evaluations.items, this.result());
  }

  exportPdf(): void {
    const record = this.record();
    if (!record) return;
    const previousTitle = document.title;
    const cleanup = () => { document.body.classList.remove('exporting-evaluation'); document.title = previousTitle; };
    document.body.classList.add('exporting-evaluation');
    document.title = 'แบบนิเทศการจัดการเรียนการสอน';
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    setTimeout(() => { if (document.body.classList.contains('exporting-evaluation')) cleanup(); }, 30000);
  }

  canEditOwn(record: EvaluationRecord): boolean { return !this.auth.isAdmin() && record.account === this.auth.currentAccount()?.username; }
  async editText(record: EvaluationRecord): Promise<void> { try { await this.evaluations.beginTextEdit(record.id); await this.router.navigate(['/evaluations', record.id, 'edit']); } catch (error) { this.error.set(this.auth.errorMessage(error, 'ไม่สามารถเริ่มแก้ไขข้อมูลได้')); } }
  async requestScoreEdit(record: EvaluationRecord): Promise<void> { const reason = window.prompt('ระบุเหตุผลที่ต้องการแก้ไขคะแนน'); if (!reason?.trim()) return; try { await this.evaluations.requestScoreEdit(record.id, reason.trim()); this.record.set({ ...record, scoreEditRequestStatus: 'pending' }); } catch (error) { this.error.set(this.auth.errorMessage(error, 'ส่งคำขอไม่สำเร็จ')); } }
  async adminEdit(record: EvaluationRecord): Promise<void> { try { await this.evaluations.unlock(record.id, 'แก้ไขเอกสารโดยผู้ดูแลระบบ'); await this.router.navigate(['/evaluations', record.id, 'edit']); } catch (error) { this.error.set(this.auth.errorMessage(error, 'ไม่สามารถปลดล็อกเอกสารได้')); } }

  private async load(id: string): Promise<void> {
    try {
      const record = await this.evaluations.get(id);
      if (record.status !== 'completed') {
        await this.router.navigate(['/evaluations']);
        return;
      }
      this.record.set(record);
    } catch (error) {
      this.error.set(this.auth.errorMessage(error, 'ไม่สามารถเปิดรายละเอียดแบบประเมินได้'));
    } finally {
      this.loading.set(false);
    }
  }
}
