import { Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { EvaluationFormComponent } from './pages/evaluation-form/evaluation-form.component';
import { EvaluationsComponent } from './pages/evaluations/evaluations.component';
import { EvaluationDetailComponent } from './pages/evaluation-detail/evaluation-detail.component';
import { EvaluationHistoryComponent } from './pages/evaluation-history/evaluation-history.component';
import { SignComponent } from './pages/sign/sign.component';
import { AdminComponent } from './pages/admin/admin.component';
import { AccountSettingsComponent } from './pages/account-settings/account-settings.component';
import { adminGuard, authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard] },
  { path: 'evaluations/new', component: EvaluationFormComponent, canActivate: [authGuard] },
  { path: 'evaluations/:id/edit', component: EvaluationFormComponent, canActivate: [authGuard] },
  { path: 'evaluations/:id/view', component: EvaluationDetailComponent, canActivate: [authGuard] },
  { path: 'evaluations/:id/history', component: EvaluationHistoryComponent, canActivate: [authGuard] },
  { path: 'evaluations', component: EvaluationsComponent, canActivate: [authGuard] },
  { path: 'sign/:token', component: SignComponent },
  { path: 'admin', component: AdminComponent, canActivate: [adminGuard] },
  { path: 'account-settings', component: AccountSettingsComponent, canActivate: [authGuard] },
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: '**', redirectTo: 'login' },
];
