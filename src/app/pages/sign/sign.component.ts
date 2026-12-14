import { Component, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EvaluationService } from '../../core/evaluation.service';
import { SigningRecord } from '../../core/models';
import { SignaturePadComponent } from '../../shared/signature-pad.component';

@Component({ selector: 'app-sign', imports: [SignaturePadComponent], templateUrl: './sign.component.html', styleUrl: './sign.component.scss' })
export class SignComponent {
  signed = signal(false); completed = signal(false); signatureData = signal(''); loading = signal(true); error = signal('');
  record?: SigningRecord;
  private readonly token: string;
  constructor(route: ActivatedRoute, private readonly evaluations: EvaluationService) {
    this.token = route.snapshot.paramMap.get('token') ?? '';
    void evaluations.loadSigning(this.token)
      .then(record => this.record = record)
      .catch(() => this.error.set('ลิงก์อาจถูกใช้แล้ว ถูกยกเลิก หรือไม่ถูกต้อง'))
      .finally(() => this.loading.set(false));
  }
  async submit(): Promise<void> {
    if (!this.signed() || !this.signatureData() || !this.record) return;
    try {
      await this.evaluations.submitSignature(this.token, this.signatureData());
      this.completed.set(true);
    } catch {
      this.error.set('ไม่สามารถบันทึกลายเซ็นได้ กรุณาขอลิงก์ใหม่');
    }
  }
}
