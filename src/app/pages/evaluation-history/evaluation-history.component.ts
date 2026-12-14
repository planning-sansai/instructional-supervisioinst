import { Component, computed, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { EvaluationService } from '../../core/evaluation.service';
import { EvaluationItem, EvaluationVersion } from '../../core/models';

@Component({ selector: 'app-evaluation-history', imports: [RouterLink], templateUrl: './evaluation-history.component.html', styleUrl: './evaluation-history.component.scss' })
export class EvaluationHistoryComponent {
  documentNo = signal(''); currentVersion = signal(1); versions = signal<EvaluationVersion[]>([]); selected = signal<EvaluationVersion | null>(null); loading = signal(true); error = signal('');
  result = computed(() => this.evaluations.calculate(this.selected()?.scores ?? {}));
  sections = ['สภาพทั่วไป','บุคลิกภาพ','การดำเนินการสอน','การวัดและประเมินผล'];
  constructor(readonly evaluations: EvaluationService, auth: AuthService, route: ActivatedRoute) { const id=route.snapshot.paramMap.get('id')??''; void evaluations.versions(id).then(data=>{this.documentNo.set(data.documentNo);this.currentVersion.set(data.currentVersion);this.versions.set(data.versions);this.selected.set(data.versions[0]??null);}).catch(error=>this.error.set(auth.errorMessage(error,'เปิดประวัติเอกสารไม่สำเร็จ'))).finally(()=>this.loading.set(false)); }
  items(section: string): EvaluationItem[] { return this.evaluations.items.filter(item=>item.section===section); }
  date(value: string): string { return value ? new Intl.DateTimeFormat('th-TH',{dateStyle:'long',timeStyle:'short'}).format(new Date(value.replace(' ','T')+'Z')) : '-'; }
}
