import { Account, EvaluationItem, EvaluationRecord } from './models';

export const ACCOUNTS: Account[] = [
  { username: 'education', name: 'กลุ่มส่งเสริมการศึกษา', role: 'teacher' },
  { username: 'thai', name: 'กลุ่มสาระการเรียนรู้ภาษาไทย', role: 'teacher' },
  { username: 'math', name: 'กลุ่มสาระการเรียนรู้คณิตศาสตร์', role: 'teacher' },
  { username: 'health', name: 'กลุ่มสาระการเรียนรู้สุขศึกษาและพลศึกษา', role: 'teacher' },
  { username: 'social', name: 'กลุ่มสาระการเรียนรู้สังคศึกษาฯ', role: 'teacher' },
  { username: 'career', name: 'กลุ่มสาระการเรียนรู้การงานอาชีพ', role: 'teacher' },
  { username: 'science', name: 'กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี', role: 'teacher' },
  { username: 'art', name: 'กลุ่มสาระการเรียนรู้ศิลปะ', role: 'teacher' },
  { username: 'foreign', name: 'กลุ่มสาระการเรียนรู้ภาษาต่างประเทศ', role: 'teacher' },
  { username: 'academic', name: 'บริหารวิชาการ', role: 'management' },
  { username: 'personnel', name: 'บริหารงานบุคคล', role: 'management' },
  { username: 'budget', name: 'บริหารงบประมาณ', role: 'management' },
  { username: 'general', name: 'บริหารทั่วไป', role: 'management' },
  { username: 'admin', name: 'ผู้ดูแลระบบ', role: 'admin' },
];

export const EVALUATION_ITEMS: EvaluationItem[] = [
  { id: '1.1', section: 'สภาพทั่วไป', text: 'การตรงต่อเวลา' },
  { id: '1.2', section: 'สภาพทั่วไป', text: 'การควบคุมความเป็นระเบียบในชั้นเรียน' },
  { id: '1.3', section: 'สภาพทั่วไป', text: 'การรักษาความสะอาดในชั้นเรียน' },
  { id: '2.1', section: 'บุคลิกภาพ', text: 'การแต่งกายสุภาพ เหมาะสม' },
  { id: '2.2', section: 'บุคลิกภาพ', text: 'ความมั่นใจในตนเอง' },
  { id: '2.3', section: 'บุคลิกภาพ', text: 'การใช้น้ำเสียงมีความชัดเจน' },
  { id: '2.4', section: 'บุคลิกภาพ', text: 'การใช้ภาษาสื่อสารและสร้างบรรยากาศการเรียนรู้' },
  { id: '3.1', section: 'การดำเนินการสอน', text: 'เตรียมแผนการจัดการเรียนรู้' },
  { id: '3.2', section: 'การดำเนินการสอน', text: 'เตรียมสื่อ ใบงาน / ใบกิจกรรม ฯลฯ' },
  { id: '3.3', section: 'การดำเนินการสอน', text: 'เตรียมเครื่องมือวัดและประเมินผลการจัดกิจกรรมการเรียนรู้' },
  { id: '3.4', section: 'การดำเนินการสอน', text: 'สร้างสถานการณ์กระตุ้นให้สงสัย' },
  { id: '3.5', section: 'การดำเนินการสอน', text: 'ใช้คำถามหรือสื่อกระตุ้น (Learn to Question)' },
  { id: '3.6', section: 'การดำเนินการสอน', text: 'แจ้งจุดประสงค์หรือเป้าหมายการเรียนรู้' },
  { id: '3.7', section: 'การดำเนินการสอน', text: 'สร้างแรงจูงใจให้ศึกษาค้นคว้า (Learn to Search)' },
  { id: '3.8', section: 'การดำเนินการสอน', text: 'ตั้งคำถามที่กระตุ้นผู้เรียนใช้กระบวนการคิดและร่วมแสดงความคิดเห็น' },
  { id: '3.9', section: 'การดำเนินการสอน', text: 'สร้างกระบวนการให้นักเรียนลงมือปฏิบัติหรือค้นหาคำตอบ (Learn to Construct)' },
  { id: '3.10', section: 'การดำเนินการสอน', text: 'สร้างกระบวนการให้นักเรียนนำความรู้และทักษะไปประยุกต์ใช้' },
  { id: '3.11', section: 'การดำเนินการสอน', text: 'เนื้อหาสอดคล้องกับจุดประสงค์ และสอดแทรกความรู้ทั่วไปหรือคุณธรรมจริยธรรม' },
  { id: '3.12', section: 'การดำเนินการสอน', text: 'เปิดโอกาสให้ผู้เรียนซักถามหรือแสดงความคิดเห็น' },
  { id: '3.13', section: 'การดำเนินการสอน', text: 'ชี้แนะการเรียนรู้ การศึกษาค้นคว้า และแหล่งค้นคว้าเพิ่มเติม' },
  { id: '3.14', section: 'การดำเนินการสอน', text: 'ใช้วิธีการสอนที่หลากหลาย' },
  { id: '3.15', section: 'การดำเนินการสอน', text: 'สร้างกระบวนการสรุปองค์ความรู้และนำเสนอผลการเรียนรู้ (Learn to Communicate)' },
  { id: '3.16', section: 'การดำเนินการสอน', text: 'เผยแพร่และใช้ประโยชน์ความรู้ต่อตนเองและสังคม (Learn to Service)' },
  { id: '4.1', section: 'การวัดและประเมินผล', text: 'สอดคล้องและครอบคลุมจุดประสงค์' },
  { id: '4.2', section: 'การวัดและประเมินผล', text: 'ประเมินผลตามสภาพจริง เหมาะสมกับผู้เรียน' },
];

const scoresA = Object.fromEntries(EVALUATION_ITEMS.map((item, index) => [item.id, index % 5 === 0 ? 5 : 4]));
const scoresB = Object.fromEntries(EVALUATION_ITEMS.map((item, index) => [item.id, index % 4 === 0 ? 3 : 4]));

export const SAMPLE_EVALUATIONS: EvaluationRecord[] = [
  {
    id: 'EV-2569-001', term: 1, academicYear: 2569, date: '2026-06-26', startTime: '10:20', endTime: '12:00',
    evaluatorName: 'นายปิยพล คันทะ', evaluatorPosition: 'ครู', teacherName: 'นายอรรถชัย อ้วนคำ', teacherPosition: 'ครู',
    subject: 'การเขียนโปรแกรมเชิงวัตถุ', subjectCode: 'ว30282', classroom: 'ม.5', account: 'science', accountName: 'วิทยาศาสตร์และเทคโนโลยี',
    scores: scoresA, strengths: 'จัดกิจกรรมให้นักเรียนได้ลงมือปฏิบัติจริง', improvements: 'ควรเพิ่มเวลาในขั้นสรุปบทเรียน',
    additionalNotes: '', imageNames: ['ห้องเรียน-1.jpg', 'กิจกรรม-2.jpg'], status: 'completed', updatedAt: '14 ก.ค. 2569 14:35', version: 1,
  },
  {
    id: 'EV-2569-002', term: 1, academicYear: 2569, date: '2026-07-03', startTime: '09:00', endTime: '10:30',
    evaluatorName: 'นางสาวกมลชนก ใจดี', evaluatorPosition: 'ครู', teacherName: 'นายธนกฤต แสงทอง', teacherPosition: 'ครู',
    subject: 'ภาษาไทยพื้นฐาน', subjectCode: 'ท31101', classroom: 'ม.4/2', account: 'thai', accountName: 'ภาษาไทย',
    scores: scoresB, strengths: 'ใช้คำถามกระตุ้นการคิดได้ดี', improvements: 'ควรเพิ่มสื่อที่หลากหลาย', additionalNotes: '', imageNames: [],
    status: 'awaiting-signature', updatedAt: '3 ก.ค. 2569 11:10', version: 1,
  },
  {
    id: 'EV-2569-003', term: 1, academicYear: 2569, date: '2026-07-08', startTime: '13:00', endTime: '14:00',
    evaluatorName: 'นายสมเกียรติ วัฒนะ', evaluatorPosition: 'รองผู้อำนวยการ', teacherName: 'นางอรุณี มีสุข', teacherPosition: 'ครู',
    subject: 'คณิตศาสตร์', subjectCode: 'ค22101', classroom: 'ม.2/1', account: 'academic', accountName: 'บริหารวิชาการ',
    scores: {}, strengths: '', improvements: '', additionalNotes: '', imageNames: [], status: 'draft', updatedAt: '8 ก.ค. 2569 13:22', version: 1,
  },
];
