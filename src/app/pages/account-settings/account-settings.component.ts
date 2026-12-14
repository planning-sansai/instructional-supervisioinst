import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';

@Component({ selector: 'app-account-settings', imports: [FormsModule], templateUrl: './account-settings.component.html', styleUrl: './account-settings.component.scss' })
export class AccountSettingsComponent {
  username = '';
  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  saving = signal(false);
  message = signal('');
  error = signal('');
  constructor(readonly auth: AuthService) { this.username = auth.currentAccount()?.username ?? ''; }
  async save(): Promise<void> {
    this.message.set(''); this.error.set('');
    if (!this.currentPassword) { this.error.set('กรุณากรอกรหัสผ่านปัจจุบัน'); return; }
    if (this.newPassword !== this.confirmPassword) { this.error.set('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน'); return; }
    this.saving.set(true);
    try { const account=await this.auth.updateOwnAccount(this.currentPassword,this.username.trim(),this.newPassword); this.username=account.username; this.currentPassword=''; this.newPassword=''; this.confirmPassword=''; this.message.set('บันทึก Username และ Password ของคุณเรียบร้อยแล้ว'); }
    catch(error) { this.error.set(this.auth.errorMessage(error,'ไม่สามารถบันทึกการเปลี่ยนแปลงได้')); }
    finally { this.saving.set(false); }
  }
}
