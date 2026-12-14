-- ข้อมูลตัวอย่างสำหรับระบบนิเทศการสอน
-- 6 รายการ: ฉบับร่าง 2, รอลงนาม 2, เสร็จสมบูรณ์ 2
-- Import ซ้ำได้โดยไม่สร้างเลขเอกสารซ้ำ

USE instructional_supervision;
SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO evaluations (
  document_no, term, academic_year, supervision_date, start_time, end_time,
  evaluator_title, evaluator_first_name, evaluator_last_name, evaluator_position,
  teacher_title, teacher_first_name, teacher_last_name, teacher_position,
  subject_name, subject_code, classroom, strengths, improvements, additional_notes,
  status, current_version, created_by, locked_at, created_at, updated_at
)
SELECT d.document_no, d.term, 2569, d.eval_date, d.start_at, d.end_at,
  d.eval_title, d.eval_first, d.eval_last, d.eval_position,
  d.teacher_title, d.teacher_first, d.teacher_last, d.teacher_position,
  d.subject_name, d.subject_code, d.classroom, d.strengths, d.improvements, d.notes,
  d.status, 1, a.id,
  CASE WHEN d.status = 'completed' THEN d.updated_at ELSE NULL END,
  d.created_at, d.updated_at
FROM (
  SELECT 'EV-2569-101' document_no, 1 term, '2026-06-10' eval_date, '09:00:00' start_at, '10:00:00' end_at,
    'นาย' eval_title, 'สมชาย' eval_first, 'ใจดี' eval_last, 'ครูชำนาญการ' eval_position,
    'นางสาว' teacher_title, 'กมลชนก' teacher_first, 'แสงทอง' teacher_last, 'ครู' teacher_position,
    'วิทยาศาสตร์พื้นฐาน' subject_name, 'ว21101' subject_code, 'ม.1/1' classroom,
    'นักเรียนมีส่วนร่วมในกิจกรรม' strengths, 'ควรเพิ่มเวลาในช่วงสรุปบทเรียน' improvements,
    'ข้อมูลตัวอย่างสถานะฉบับร่าง' notes, 'draft' status, 'science' creator_username,
    '2026-06-10 10:10:00' created_at, '2026-06-10 10:10:00' updated_at
  UNION ALL
  SELECT 'EV-2569-102', 1, '2026-06-17', '13:00:00', '14:00:00',
    'นาง', 'วราภรณ์', 'มั่นคง', 'ครูชำนาญการพิเศษ', 'นาย', 'ณัฐวุฒิ', 'พูนผล', 'ครู',
    'ภาษาไทยพื้นฐาน', 'ท22101', 'ม.2/2', 'ใช้คำถามเชื่อมโยงประสบการณ์ผู้เรียน',
    'ควรเพิ่มสื่อประกอบที่หลากหลาย', 'ข้อมูลตัวอย่างสถานะฉบับร่าง', 'draft', 'thai',
    '2026-06-17 14:15:00', '2026-06-17 14:15:00'
  UNION ALL
  SELECT 'EV-2569-103', 1, '2026-07-01', '08:30:00', '09:30:00',
    'นาย', 'ปิยพล', 'คันทะ', 'ครูชำนาญการ', 'นางสาว', 'อรทัย', 'มีสุข', 'ครู',
    'คณิตศาสตร์พื้นฐาน', 'ค23101', 'ม.3/1', 'ลำดับกิจกรรมชัดเจนและเปิดโอกาสให้ลงมือทำ',
    'ควรทบทวนความรู้เดิมก่อนเริ่มเนื้อหาใหม่', 'ข้อมูลตัวอย่างสถานะรอลงนาม',
    'awaiting-signature', 'math', '2026-07-01 09:45:00', '2026-07-01 10:00:00'
  UNION ALL
  SELECT 'EV-2569-104', 1, '2026-07-08', '10:20:00', '11:20:00',
    'นาง', 'สุภาวดี', 'วงศ์ดี', 'รองผู้อำนวยการ', 'นาย', 'ธนกฤต', 'แสงแก้ว', 'ครู',
    'ภาษาอังกฤษเพื่อการสื่อสาร', 'อ31201', 'ม.4/2', 'ใช้ภาษาอังกฤษในชั้นเรียนอย่างเหมาะสม',
    'ควรเพิ่มกิจกรรมคู่เพื่อฝึกการสนทนา', 'ข้อมูลตัวอย่างสถานะรอลงนาม',
    'awaiting-signature', 'academic', '2026-07-08 11:30:00', '2026-07-08 11:45:00'
  UNION ALL
  SELECT 'EV-2569-105', 1, '2026-07-15', '09:00:00', '10:30:00',
    'นาย', 'สมเกียรติ', 'วัฒนะ', 'ผู้อำนวยการ', 'นาง', 'อรุณี', 'บุญช่วย', 'ครูชำนาญการ',
    'การเขียนโปรแกรมเบื้องต้น', 'ว30281', 'ม.5/1', 'ผู้เรียนได้ฝึกปฏิบัติจริงและช่วยเหลือกัน',
    'ควรเตรียมกิจกรรมเสริมสำหรับผู้เรียนที่ทำเสร็จเร็ว', 'ข้อมูลตัวอย่างสถานะเสร็จสมบูรณ์',
    'completed', 'science', '2026-07-15 10:40:00', '2026-07-15 11:10:00'
  UNION ALL
  SELECT 'EV-2569-106', 1, '2026-07-22', '13:00:00', '14:20:00',
    'นาง', 'พรทิพย์', 'ศรีสุข', 'รองผู้อำนวยการ', 'นาย', 'อรรถชัย', 'อ้วนคำ', 'ครูชำนาญการ',
    'สังคมศึกษา ศาสนาและวัฒนธรรม', 'ส31101', 'ม.4/1', 'เชื่อมโยงเหตุการณ์ปัจจุบันกับบทเรียนได้ดี',
    'ควรเพิ่มการประเมินรายบุคคลระหว่างกิจกรรมกลุ่ม', 'ข้อมูลตัวอย่างสถานะเสร็จสมบูรณ์',
    'completed', 'academic', '2026-07-22 14:30:00', '2026-07-22 15:00:00'
) AS d
INNER JOIN accounts AS a ON a.username = d.creator_username
ON DUPLICATE KEY UPDATE document_no = VALUES(document_no);

-- คะแนนครบ 25 หัวข้อสำหรับรายการรอลงนามและเสร็จสมบูรณ์
INSERT INTO evaluation_scores (evaluation_id, item_code, section_code, score)
SELECT e.id, i.item_code, CAST(SUBSTRING_INDEX(i.item_code, '.', 1) AS UNSIGNED),
  CASE
    WHEN e.document_no = 'EV-2569-103' THEN IF(MOD(i.seq, 5) = 0, 3, 4)
    WHEN e.document_no = 'EV-2569-104' THEN IF(MOD(i.seq, 5) = 0, 5, 4)
    WHEN e.document_no = 'EV-2569-105' THEN IF(MOD(i.seq, 4) = 0, 5, 4)
    ELSE IF(MOD(i.seq, 6) = 0, 4, 5)
  END
FROM evaluations AS e
CROSS JOIN (
  SELECT 1 seq, '1.1' item_code UNION ALL SELECT 2,'1.2' UNION ALL SELECT 3,'1.3'
  UNION ALL SELECT 4,'2.1' UNION ALL SELECT 5,'2.2' UNION ALL SELECT 6,'2.3' UNION ALL SELECT 7,'2.4'
  UNION ALL SELECT 8,'3.1' UNION ALL SELECT 9,'3.2' UNION ALL SELECT 10,'3.3'
  UNION ALL SELECT 11,'3.4' UNION ALL SELECT 12,'3.5' UNION ALL SELECT 13,'3.6'
  UNION ALL SELECT 14,'3.7' UNION ALL SELECT 15,'3.8' UNION ALL SELECT 16,'3.9'
  UNION ALL SELECT 17,'3.10' UNION ALL SELECT 18,'3.11' UNION ALL SELECT 19,'3.12'
  UNION ALL SELECT 20,'3.13' UNION ALL SELECT 21,'3.14' UNION ALL SELECT 22,'3.15'
  UNION ALL SELECT 23,'3.16' UNION ALL SELECT 24,'4.1' UNION ALL SELECT 25,'4.2'
) AS i
WHERE e.document_no IN ('EV-2569-103','EV-2569-104','EV-2569-105','EV-2569-106')
ON DUPLICATE KEY UPDATE section_code = VALUES(section_code), score = VALUES(score);

COMMIT;

-- ควรแสดงสถานะละ 2 รายการ
SELECT status, COUNT(*) AS total
FROM evaluations
WHERE document_no BETWEEN 'EV-2569-101' AND 'EV-2569-106'
GROUP BY status
ORDER BY FIELD(status, 'draft', 'awaiting-signature', 'completed');
