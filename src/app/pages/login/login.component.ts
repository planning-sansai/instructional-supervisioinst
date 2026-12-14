import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({ selector: 'app-login', imports: [FormsModule], templateUrl: './login.component.html', styleUrl: './login.component.scss' })
export class LoginComponent {
  username = '';
  password = '';
  showPassword = false;
  error = signal('');
  loading = signal(false);
  constructor(private readonly auth: AuthService, private readonly router: Router) {
    void auth.ensureSession().then(signedIn => { if (signedIn) void this.router.navigate(['/dashboard']); });
  }
  async submit(): Promise<void> {
    this.error.set('');
    if (!this.username || !this.password) { this.error.set('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน'); return; }
    this.loading.set(true);
    if (await this.auth.login(this.username, this.password)) await this.router.navigate(['/dashboard']);
    else this.error.set('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    this.loading.set(false);
  }
}
