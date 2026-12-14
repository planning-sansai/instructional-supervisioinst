import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { EvaluationService } from '../../core/evaluation.service';
import { EvaluationItem, EvaluationRecord } from '../../core/models';
import { SignaturePadComponent } from '../../shared/signature-pad.component';

@Component({ selector: 'app-evaluation-form', imports: [FormsModule, SignaturePadComponent], templateUrl: './evaluation-form.component.html', styleUrls: ['./evaluation-form.component.scss', './evaluation-form.validation.scss'] })
export class EvaluationFormComponent {
  readonly steps = ['ข้อมูลการนิเทศ', 'สภาพทั่วไป', 'บุคลิกภาพ', 'การดำเนินการสอน', 'การวัดและประเมินผล', 'ข้อเสนอแนะและรูปภาพ', 'ตรวจสอบและลงนาม'];
  readonly sectionByStep: Record<number, string> = { 1: 'สภาพทั่วไป', 2: 'บุคลิกภาพ', 3: 'การดำเนินการสอน', 4: 'การวัดและประเมินผล' };
  step = signal(0);
  message = signal('');
  validationAttempted = signal(false);
  signatureError = signal(false);
  evaluatorSigned = signal(false);
  recipientSigned = signal(false);
  evaluatorSignature = signal('');
  recipientSignature = signal('');
  imagePreviews = signal<string[]>([]);
  imageNames = signal<string[]>([]);
  currentId = signal('');
  scoreEditLocked = signal(false);
  scoreRevision = signal(0);
  scores: Record<string, number> = {};
  form = { term: 1, academicYear: 2569, date: new Date().toISOString().slice(0, 10), startTime: '08:30', endTime: '09:30', evaluatorTitle: 'นาย', evaluatorFirstName: '', evaluatorLastName: '', evaluatorPosition: 'ครู', teacherTitle: 'นาย', teacherFirstName: '', teacherLastName: '', teacherPosition: 'ครู', subject: '', subjectCode: '', classroom: '', strengths: '', improvements: '', additionalNotes: '' };
  readonly answered = computed(() => { this.scoreRevision(); return this.scoreEditLocked() && !this.auth.canViewSchoolwide() ? 25 : Object.keys(this.scores).filter(id => !!this.scores[id]).length; });
  readonly result = computed(() => { this.scoreRevision(); return this.evaluations.calculate(this.scores); });
  readonly editing = computed(() => !!this.currentId());

  constructor(readonly evaluations: EvaluationService, readonly auth: AuthService, route: ActivatedRoute, private readonly router: Router) {
    const id = route.snapshot.paramMap.get('id');
    if (id) void this.loadDraft(id);
  }

  itemsForStep(): EvaluationItem[] { return this.evaluations.items.filter(item => item.section === this.sectionByStep[this.step()]); }
  score(item: EvaluationItem, value: number): void { if (this.scoreEditLocked() && !this.auth.isAdmin()) return; this.scores[item.id] = value; this.scoreRevision.update(revision => revision + 1); this.validationAttempted.set(false); }
  fieldInvalid(value: unknown): boolean { return this.validationAttempted() && !String(value ?? '').trim(); }
  next(): void {
    this.validationAttempted.set(true);
    if (!this.validStep()) return;
    this.validationAttempted.set(false);
    this.step.update(value => Math.min(value + 1, 6));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  back(): void { this.validationAttempted.set(false); this.message.set(''); this.step.update(value => Math.max(value - 1, 0)); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  goTo(index: number): void { if (index <= this.step()) { this.validationAttempted.set(false); this.message.set(''); this.step.set(index); } }

  private validStep(): boolean {
    this.message.set('');
    if (this.step() === 0) {
      const required = [this.form.evaluatorFirstName, this.form.evaluatorLastName, this.form.evaluatorPosition, this.form.teacherFirstName, this.form.teacherLastName, this.form.teacherPosition, this.form.subject, this.form.classroom, this.form.date, this.form.startTime, this.form.endTime];
      if (required.some(value => !String(value).trim())) { this.message.set('กรุณากรอกข้อมูลที่มีเครื่องหมาย * ให้ครบ'); return false; }
      const evaluator = `${this.form.evaluatorFirstName}${this.form.evaluatorLastName}`.replace(/\s/g, '').toLowerCase();
      const teacher = `${this.form.teacherFirstName}${this.form.teacherLastName}`.replace(/\s/g, '').toLowerCase();
      if (evaluator === teacher) { this.message.set('ผู้นิเทศและผู้รับการนิเทศต้องไม่เป็นบุคคลเดียวกัน'); return false; }
      if (!this.form.teacherPosition.includes('ครู')) { this.message.set('ผู้รับการนิเทศต้องเป็นครูเท่านั้น'); return false; }
    }
    if (this.step() >= 1 && this.step() <= 4 && !this.scoreEditLocked() && this.itemsForStep().some(item => !this.scores[item.id])) { this.message.set('กรุณาให้คะแนนครบทุกข้อในหมวดนี้'); return false; }
    return true;
  }

  async onImages(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).filter(file => file.type.startsWith('image/')).slice(0, 5 - this.imagePreviews().length);
    for (const file of files) {
      try {
        const dataUrl = await this.compressImage(file);
        this.imageNames.update(list => [...list, file.name]);
        this.imagePreviews.update(list => [...list, dataUrl]);
      } catch {
        this.message.set(`ไม่สามารถอ่านรูป ${file.name} ได้`);
      }
    }
    input.value = '';
  }
  removeImage(index: number): void { this.imagePreviews.update(list => list.filter((_, i) => i !== index)); this.imageNames.update(list => list.filter((_, i) => i !== index)); }

  async saveDraft(): Promise<void> {
    const record = this.record('draft');
    try {
      const saved = await this.evaluations.save(record);
      this.currentId.set(saved.id);
      this.message.set(`บันทึกฉบับร่าง ${saved.id} แล้ว`);
    } catch (error) {
      this.message.set(this.auth.errorMessage(error, 'บันทึกฉบับร่างไม่สำเร็จ'));
    }
  }

  async requestScorePermission(): Promise<void> {
    if (!this.currentId()) return;
    const reason = window.prompt('ระบุเหตุผลที่ต้องการแก้ไขคะแนน');
    if (!reason?.trim()) return;
    try { await this.evaluations.requestScoreEdit(this.currentId(), reason.trim()); this.message.set('ส่งคำขอแก้ไขคะแนนแล้ว กรุณารอ Admin อนุมัติและเปิดหน้านี้ใหม่'); }
    catch (error) { this.message.set(this.auth.errorMessage(error, 'ส่งคำขอไม่สำเร็จ')); }
  }

  async submit(): Promise<void> {
    this.validationAttempted.set(true);
    this.signatureError.set(!this.evaluatorSigned() || !this.evaluatorSignature());
    if (this.answered() !== 25 || this.signatureError()) {
      this.message.set('กรุณากรอกแบบประเมินและลงลายเซ็นผู้นิเทศให้ครบ');
      return;
    }
    const status: EvaluationRecord['status'] = this.recipientSigned() && !!this.recipientSignature() ? 'completed' : 'awaiting-signature';
    try {
      await this.evaluations.save(this.record(status));
      await this.router.navigate(['/evaluations']);
    } catch (error) {
      this.message.set(this.auth.errorMessage(error, 'บันทึกแบบนิเทศไม่สำเร็จ'));
    }
  }

  private record(status: EvaluationRecord['status']): EvaluationRecord {
    const previous = this.currentId() ? this.evaluations.find(this.currentId()) : undefined;
    const id = this.currentId() || this.nextId();
    return {
      id, term: this.form.term, academicYear: this.form.academicYear, date: this.form.date, startTime: this.form.startTime, endTime: this.form.endTime,
      evaluatorName: `${this.form.evaluatorTitle}${this.form.evaluatorFirstName.trim()} ${this.form.evaluatorLastName.trim()}`, evaluatorPosition: this.form.evaluatorPosition,
      teacherName: `${this.form.teacherTitle}${this.form.teacherFirstName.trim()} ${this.form.teacherLastName.trim()}`, teacherPosition: this.form.teacherPosition,
      subject: this.form.subject, subjectCode: this.form.subjectCode, classroom: this.form.classroom,
      account: previous?.account ?? this.auth.currentAccount()?.username ?? '', accountName: previous?.accountName ?? this.auth.currentAccount()?.name ?? '', scores: { ...this.scores },
      strengths: this.form.strengths, improvements: this.form.improvements, additionalNotes: this.form.additionalNotes,
      imageNames: this.imageNames(), imageDataUrls: this.imagePreviews(), evaluatorSignatureDataUrl: this.evaluatorSignature(), recipientSignatureDataUrl: this.recipientSignature() || undefined,
      status, updatedAt: 'บันทึกเมื่อสักครู่', version: previous?.version ?? 1,
    };
  }

  private nextId(): string {
    const prefix = `EV-${this.form.academicYear}-`;
    const highest = this.evaluations.evaluations().filter(item => item.id.startsWith(prefix)).reduce((max, item) => Math.max(max, Number(item.id.slice(prefix.length)) || 0), 0);
    return `${prefix}${String(highest + 1).padStart(3, '0')}`;
  }

  private async loadDraft(id: string): Promise<void> {
    let record: EvaluationRecord;
    try {
      record = await this.evaluations.get(id);
    } catch {
      await this.router.navigate(['/evaluations']);
      return;
    }
    const allowed = record?.status === 'draft' && (this.auth.isAdmin() || record.account === this.auth.currentAccount()?.username);
    if (!allowed) { await this.router.navigate(['/evaluations']); return; }
    const evaluator = this.splitName(record.evaluatorName);
    const teacher = this.splitName(record.teacherName);
    this.currentId.set(record.id);
    this.scoreEditLocked.set(!!record.scoreEditLocked);
    this.form = { term: record.term, academicYear: record.academicYear, date: record.date, startTime: record.startTime, endTime: record.endTime, evaluatorTitle: evaluator.title, evaluatorFirstName: evaluator.firstName, evaluatorLastName: evaluator.lastName, evaluatorPosition: record.evaluatorPosition, teacherTitle: teacher.title, teacherFirstName: teacher.firstName, teacherLastName: teacher.lastName, teacherPosition: record.teacherPosition, subject: record.subject, subjectCode: record.subjectCode, classroom: record.classroom, strengths: record.strengths, improvements: record.improvements, additionalNotes: record.additionalNotes };
    this.scores = { ...record.scores };
    this.scoreRevision.update(revision => revision + 1);
    this.imageNames.set([...(record.imageNames ?? [])]);
    this.imagePreviews.set([...(record.imageDataUrls ?? [])]);
    this.evaluatorSignature.set(record.evaluatorSignatureDataUrl ?? '');
    this.evaluatorSigned.set(!!record.evaluatorSignatureDataUrl);
    this.recipientSignature.set(record.recipientSignatureDataUrl ?? '');
    this.recipientSigned.set(!!record.recipientSignatureDataUrl);
  }

  private splitName(fullName: string): { title: string; firstName: string; lastName: string } {
    const titles = ['ว่าที่ร้อยตรี', 'นางสาว', 'นาง', 'นาย'];
    const title = titles.find(value => fullName.startsWith(value)) ?? 'นาย';
    const parts = fullName.slice(title.length).trim().split(/\s+/);
    return { title, firstName: parts.shift() ?? '', lastName: parts.join(' ') };
  }

  private compressImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const image = new Image();
        image.onerror = reject;
        image.onload = () => {
          const max = 1600;
          const scale = Math.min(1, max / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }
}
