# Online Instructional Supervision System

ระบบนิเทศการจัดการเรียนการสอนออนไลน์ โรงเรียนสันทรายวิทยาคม

## โครงสร้าง

- Angular frontend อยู่ที่รากโปรเจกต์
- PHP 8.2 REST API อยู่ใน `backend/`
- migration ฐานข้อมูลอยู่ใน `database/migrations/`
- สคริปต์ deploy สำหรับ XAMPP อยู่ใน `scripts/deploy-xampp.ps1`

โฟลเดอร์โปรเจกต์เป็น source of truth เพียงแห่งเดียว ห้ามแก้ไฟล์ที่ deploy ใน `htdocs` โดยตรง เพราะการ deploy ครั้งถัดไปจะเขียนทับไฟล์เหล่านั้น

## พัฒนา frontend

ต้องใช้ Node.js 24.22.1 และ pnpm 11.25.0:

```powershell
nvm use 24.22.1
pnpm install --frozen-lockfile
pnpm start
```

เปิด `http://127.0.0.1:4200`

frontend เชื่อมกับ PHP REST API และ MySQL แล้ว รวมถึง session login, CRUD แบบนิเทศ, signing link, ลงนาม, unlock และ soft cancel

## Deploy ไป XAMPP

เปิด Apache และ MySQL ใน XAMPP Control Panel ก่อน แล้วรันจากรากโปรเจกต์:

```powershell
nvm use 24.22.1
pnpm deploy:xampp
```

ครั้งแรกให้สร้างฐานข้อมูลและบัญชีเริ่มต้นด้วย:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy-xampp.ps1 -InitializeDatabase
```

ตำแหน่งหลัง deploy:

- เว็บ: `C:\xampp8.2\htdocs\instructional-supervision`
- public API: `C:\xampp8.2\htdocs\instructional-supervision\api`
- private PHP/config/storage: `C:\xampp8.2\src\instructional-supervision-api`
- เว็บทดสอบ: `http://localhost/instructional-supervision/`
- API health: `http://localhost/instructional-supervision/api/health`

ไฟล์ `.env` ถูกสร้างไว้นอก `htdocs` และไม่ควรนำขึ้น Git เมื่อย้ายเซิร์ฟเวอร์ให้สร้าง `.env` ของเครื่องปลายทางใหม่

## API พื้นฐาน

- `GET /instructional-supervision/api/health`
- `POST /instructional-supervision/api/auth/login`
- `GET /instructional-supervision/api/auth/me`
- `POST /instructional-supervision/api/auth/logout`
- `GET|POST /instructional-supervision/api/evaluations`
- `GET|PUT /instructional-supervision/api/evaluations/{id}`
- `POST /instructional-supervision/api/evaluations/{id}/signing-link`
- `GET|POST /instructional-supervision/api/sign/{token}`
- `POST /instructional-supervision/api/admin/evaluations/{id}/unlock`
- `POST /instructional-supervision/api/admin/evaluations/{id}/cancel`

ก่อนใช้งานจริงให้กำหนดรหัสเริ่มต้นที่คาดเดายากและไม่ซ้ำกับระบบอื่น จากนั้นให้ผู้ใช้แต่ละบัญชีเปลี่ยนรหัสของตนเอง ระบบ backend เก็บเฉพาะ password hash

## ความปลอดภัย

- source และ `.env` ของ PHP อยู่นอก web root
- PDO ใช้ native prepared statements
- session cookie เป็น HttpOnly และ SameSite=Lax
- endpoint เปลี่ยนข้อมูลตรวจ CSRF token
- login จำกัดความพยายามต่อบัญชีและ IP
- signing token ในฐานข้อมูลเก็บเป็น SHA-256 hash
- เอกสารที่ลงนามแล้วออกแบบให้เก็บ immutable version และ audit log
- รูปภาพและลายเซ็นจะจัดเก็บนอก `htdocs`

ก่อนขึ้นเซิร์ฟเวอร์โรงเรียนต้องเปิด HTTPS, เปลี่ยนรหัสเริ่มต้น, ตั้งรหัส MySQL administrator, ปิด `APP_DEBUG` และตรวจสิทธิ์โฟลเดอร์อีกครั้ง

## Deploy ไปเซิร์ฟเวอร์โรงเรียน

ต้องมี WinSCP และ Saved Session ชื่อ `school-server` จากนั้นใช้:

- `deploy-preview.bat` เพื่อตรวจรายการไฟล์โดยไม่เปลี่ยนเซิร์ฟเวอร์
- `deploy-upload.bat` เพื่อสำรองโค้ด Build อัปโหลด และตรวจ API อัตโนมัติ

สคริปต์ไม่เขียนทับ `.env`, ฐานข้อมูล, `storage`, รูปภาพ หรือลายเซ็น และอัปโหลด `index.html` เป็นไฟล์สุดท้าย
