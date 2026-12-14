import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EvaluationService } from '../../core/evaluation.service';
import { AuditLogEntry, ManagedAccount, ScoreEditRequest } from '../../core/models';

@Component({ selector: 'app-admin', imports: [RouterLink, FormsModule], templateUrl: './admin.component.html', styleUrls: ['./admin.component.scss', './admin.features.scss'] })
export class AdminComponent {
  tab = signal<'documents' | 'accounts' | 'audit'>('documents'); notice = signal(''); requests = signal<ScoreEditRequest[]>([]); audits = signal<AuditLogEntry[]>([]); accountList = signal<ManagedAccount[]>([]); auditPage = signal(1); auditPages = signal(1); auditTotal = signal(0); resetTarget = signal<ManagedAccount | null>(null); resetPassword = ''; resetPasswordConfirm = ''; resetError = signal('');
  completed = computed(() => this.evaluations.evaluations().filter(item => item.status === 'completed'));
  schoolAverage = computed(() => { const values=this.completed().map(item=>this.evaluations.calculate(item.scores).rawPercent); return values.length ? values.reduce((sum,value)=>sum+value,0)/values.length : 0; });
  groupAverages = computed(() => this.accountList().filter(account=>account.role==='teacher').map(account=>{ const records=this.completed().filter(item=>item.account===account.username); const values=records.map(item=>this.evaluations.calculate(item.scores).rawPercent); return { name:account.name, count:records.length, average:values.length?values.reduce((sum,value)=>sum+value,0)/values.length:0 }; }));
  constructor(readonly evaluations: EvaluationService) { void evaluations.load(); void this.loadRequests(); void this.loadAudits(1); void this.loadAccounts(); }
  async loadRequests(): Promise<void> { this.requests.set(await this.evaluations.scoreEditRequests()); }
  async loadAudits(page = this.auditPage()): Promise<void> { const data=await this.evaluations.auditLogs(page); this.audits.set(data.logs); this.auditPage.set(data.page); this.auditPages.set(data.pages); this.auditTotal.set(data.total); }
  async loadAccounts(): Promise<void> { this.accountList.set(await this.evaluations.managedAccounts()); }
  startPasswordReset(account: ManagedAccount): void { this.resetTarget.set(account); this.resetPassword=''; this.resetPasswordConfirm=''; this.resetError.set(''); }
  async savePasswordReset(): Promise<void> { const account=this.resetTarget(); if(!account)return; if(this.resetPassword.length<8){this.resetError.set('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');return;} if(this.resetPassword!==this.resetPasswordConfirm){this.resetError.set('ยืนยันรหัสผ่านไม่ตรงกัน');return;} try{await this.evaluations.resetAccountPassword(account.id,this.resetPassword);this.resetTarget.set(null);this.notice.set(`ตั้งรหัสผ่านใหม่ให้ ${account.username} แล้ว`);await this.loadAudits(1);}catch(error){this.resetError.set('ตั้งรหัสผ่านใหม่ไม่สำเร็จ');} }
  actionText(action: string): string { return ({ 'evaluation.created':'สร้างแบบประเมิน','evaluation.updated':'แก้ไขแบบประเมิน','evaluation.reopened':'แก้ไขเอกสารและสร้างเวอร์ชันใหม่','evaluation.unlocked':'Admin แก้ไขเอกสารและสร้างเวอร์ชันใหม่','evaluation.cancelled':'ยกเลิกเอกสาร','evaluation.deleted':'ลบเอกสารถาวร','score_edit.requested':'ส่งคำขอแก้ไขคะแนน','score_edit.approved':'อนุมัติแก้ไขคะแนน','signing_link.created':'สร้างลิงก์ลงนาม','evaluation.signed':'ลงนามเอกสาร','account.self_updated':'เปลี่ยน User / Password ของตนเอง','account.password_reset':'Admin ตั้งรหัสผ่านใหม่' } as Record<string,string>)[action] ?? action; }
  detail(log: AuditLogEntry): string { const reason=log.details['reason']; const status=log.details['status']; return reason ? `เหตุผล: ${String(reason)}` : status ? `สถานะ: ${String(status)}` : ''; }
  time(value: string): string { return new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value.replace(' ','T')+'Z')); }
  async approve(request: ScoreEditRequest): Promise<void> { await this.evaluations.approveScoreEdit(request.id); this.requests.update(list => list.filter(item => item.id !== request.id)); this.notice.set(`อนุมัติให้แก้คะแนน ${request.documentNo} แล้ว`); }
  async unlock(id: string): Promise<void> {
    const record = this.evaluations.find(id);
    if (!record) return;
    const reason = window.prompt('กรุณาระบุเหตุผลในการปลดล็อก');
    if (!reason?.trim()) return;
    await this.evaluations.unlock(id, reason.trim());
    this.notice.set(`เปิด ${id} สำหรับแก้ไขและสร้างเวอร์ชันใหม่แล้ว`);
  }
  async cancel(id: string): Promise<void> {
    const record = this.evaluations.find(id);
    if (!record) return;
    const reason = window.prompt('กรุณาระบุเหตุผลในการยกเลิกเอกสาร');
    if (!reason?.trim()) return;
    await this.evaluations.cancel(id, reason.trim());
    this.notice.set(`ยกเลิก ${id} แล้ว`);
  }
  async deleteEvaluation(id: string): Promise<void> {
    if (!window.confirm(`ยืนยันลบแบบประเมิน ${id} ถาวร?\nการดำเนินการนี้ไม่สามารถย้อนกลับได้`)) return;
    const reason = window.prompt('กรุณาระบุเหตุผลในการลบ');
    if (!reason?.trim()) return;
    await this.evaluations.deleteEvaluation(id, reason.trim());
    this.notice.set(`ลบ ${id} ถาวรแล้ว`);
  }
}
