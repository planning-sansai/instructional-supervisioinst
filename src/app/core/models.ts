export type AccountRole = 'teacher' | 'management' | 'admin';
export type EvaluationStatus = 'draft' | 'awaiting-signature' | 'completed' | 'cancelled';

export interface Account {
  id?: number;
  username: string;
  name: string;
  role: AccountRole;
  csrfToken?: string;
}

export interface SigningRecord {
  id: string;
  teacherName: string;
  evaluatorName: string;
  subject: string;
  subjectCode: string;
  classroom: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface EvaluationItem {
  id: string;
  section: string;
  text: string;
}

export interface EvaluationRecord {
  id: string;
  term: number;
  academicYear: number;
  date: string;
  startTime: string;
  endTime: string;
  evaluatorName: string;
  evaluatorPosition: string;
  teacherName: string;
  teacherPosition: string;
  subject: string;
  subjectCode: string;
  classroom: string;
  account: string;
  accountName: string;
  scores: Record<string, number>;
  strengths: string;
  improvements: string;
  additionalNotes: string;
  imageNames: string[];
  imageDataUrls?: string[];
  evaluatorSignatureDataUrl?: string;
  recipientSignatureDataUrl?: string;
  signingToken?: string;
  unlockReason?: string;
  cancellationReason?: string;
  scoreEditLocked?: boolean;
  scoreEditRequestStatus?: 'pending' | 'approved' | 'rejected' | null;
  status: EvaluationStatus;
  updatedAt: string;
  version: number;
}

export interface ScoreEditRequest { id: number; documentNo: string; teacherName: string; requesterName: string; reason: string; createdAt: string; }
export interface EvaluationVersion { versionNo: number; changeReason: string; createdAt: string; createdBy: string; status: EvaluationStatus; term: number; academicYear: number; date: string; startTime: string; endTime: string; evaluatorName: string; teacherName: string; subject: string; subjectCode: string; classroom: string; strengths: string; improvements: string; additionalNotes: string; scores: Record<string, number>; }
export interface AuditLogEntry { id: number; action: string; entityId: string; accountName: string; details: Record<string, unknown>; createdAt: string; }
export interface ManagedAccount { id: number; username: string; name: string; role: AccountRole; isActive: boolean; }

export interface QualityResult {
  total: number;
  rawPercent: number;
  roundedPercent: number;
  label: 'ดีมาก' | 'ดี' | 'พอใช้' | 'ควรปรับปรุง' | 'ไม่ผ่าน';
}
