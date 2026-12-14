import { EvaluationItem, EvaluationRecord, QualityResult } from './models';

type Cell = string | number;

export function exportEvaluationXlsx(record: EvaluationRecord, items: EvaluationItem[], result: QualityResult): void {
  const rows: Cell[][] = [
    ['แบบประเมินการนิเทศการจัดการเรียนการสอน'],
    ['เลขที่เอกสาร', record.id],
    ['สถานะ', 'เสร็จสมบูรณ์'],
    ['ภาคเรียน', record.term, 'ปีการศึกษา', record.academicYear],
    ['วันที่นิเทศ', record.date, 'เวลา', `${record.startTime}-${record.endTime}`],
    ['ผู้นิเทศ', record.evaluatorName, 'ตำแหน่ง', record.evaluatorPosition],
    ['ผู้รับการนิเทศ', record.teacherName, 'ตำแหน่ง', record.teacherPosition],
    ['รายวิชา', record.subject, 'รหัสวิชา', record.subjectCode],
    ['ชั้นเรียน', record.classroom, 'หน่วยงานผู้จัดทำ', record.accountName],
    [],
    ['รหัสข้อ', 'หมวดการประเมิน', 'รายการประเมิน', 'คะแนน'],
    ...items.map(item => [item.id, item.section, item.text, record.scores[item.id] ?? 0]),
    [],
    ['คะแนนรวม', result.total, 'คะแนนเต็ม', 125],
    ['ร้อยละ', Number(result.rawPercent.toFixed(2)), 'ระดับคุณภาพ', result.label],
    [],
    ['จุดเด่น', record.strengths],
    ['สิ่งที่ควรพัฒนา', record.improvements],
    ['ข้อเสนอแนะเพิ่มเติม', record.additionalNotes || '-'],
  ];

  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="18" customWidth="1"/><col min="2" max="2" width="28" customWidth="1"/><col min="3" max="3" width="62" customWidth="1"/><col min="4" max="4" width="18" customWidth="1"/></cols><sheetData>${rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => cellXml(value, columnIndex, rowIndex)).join('')}</row>`).join('')}</sheetData></worksheet>`;

  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="แบบประเมิน" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>` },
    { name: 'xl/worksheets/sheet1.xml', data: worksheet },
  ];

  const zip = createZip(files);
  const bytes = new Uint8Array(zip.byteLength);
  bytes.set(zip);
  const blob = new Blob([bytes.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  download(blob, `${safeFileName(record.id)}-evaluation.xlsx`);
}

function cellXml(value: Cell, columnIndex: number, rowIndex: number): string {
  const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
  return typeof value === 'number'
    ? `<c r="${reference}"><v>${value}</v></c>`
    : `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function columnName(index: number): string {
  let value = index + 1;
  let name = '';
  while (value > 0) { name = String.fromCharCode(65 + ((value - 1) % 26)) + name; value = Math.floor((value - 1) / 26); }
  return name;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function safeFileName(value: string): string { return value.replace(/[^a-zA-Z0-9ก-๙_-]+/g, '-'); }

function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createZip(files: { name: string; data: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    write32(local, 0, 0x04034b50); write16(local, 4, 20); write16(local, 6, 0x0800); write16(local, 8, 0);
    write32(local, 14, crc); write32(local, 18, data.length); write32(local, 22, data.length); write16(local, 26, name.length);
    local.set(name, 30); local.set(data, 30 + name.length); chunks.push(local);

    const entry = new Uint8Array(46 + name.length);
    write32(entry, 0, 0x02014b50); write16(entry, 4, 20); write16(entry, 6, 20); write16(entry, 8, 0x0800);
    write32(entry, 16, crc); write32(entry, 20, data.length); write32(entry, 24, data.length); write16(entry, 28, name.length);
    write32(entry, 42, offset); entry.set(name, 46); central.push(entry); offset += local.length;
  }
  const centralSize = central.reduce((sum, entry) => sum + entry.length, 0);
  const end = new Uint8Array(22);
  write32(end, 0, 0x06054b50); write16(end, 8, files.length); write16(end, 10, files.length);
  write32(end, 12, centralSize); write32(end, 16, offset);
  return concat([...chunks, ...central, end]);
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}

function write16(target: Uint8Array, offset: number, value: number): void { new DataView(target.buffer).setUint16(offset, value, true); }
function write32(target: Uint8Array, offset: number, value: number): void { new DataView(target.buffer).setUint32(offset, value >>> 0, true); }
function concat(parts: Uint8Array[]): Uint8Array { const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let offset = 0; for (const part of parts) { result.set(part, offset); offset += part.length; } return result; }
