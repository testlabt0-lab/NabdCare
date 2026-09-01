# نَبض — NestJS Backend + PostgreSQL

خلفية آمنة لمنصة طبية: **NestJS 11 · Prisma 6 · PostgreSQL 16 · Socket.IO · JWT + Argon2id + TOTP**

## التشغيل خلال دقائق

### الطريقة السريعة (أمر واحد)

```bash
cd backend
./start.sh        # macOS / Linux — يفحص Docker، يولّد أسرار .env عشوائية، يهاجر، يبذر، ويشغّل
start.bat         # Windows
```

### يدويًا

```bash
cd backend
cp .env.example .env          # عدّل الأسرار (64 محرفًا سداسيًا لكل مفتاح) — أو دع start.sh يولّدها
docker compose up -d          # PostgreSQL 16 + Adminer(:8080) + Redis
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed           # بيانات تجريبية — كلمة المرور للجميع: 123456
npm run start:dev             # http://localhost:3001/api/v1
```

حسابات البذور: `reception` (إدارة) · `doctor` (طبيب قلب) · `sarah` (أطفال) · `patient` (مريضة)

### بدون Docker — قاعدة بيانات سحابية

إن لم يكن Docker متاحًا، استخدم PostgreSQL مُستضافًا (الطبقة المجانية من **Neon** أو **Supabase** أو **Aiven**) واستبدل سطرًا واحدًا في `.env`:

```bash
# مثال Neon (يُطلب ssl للاتصالات الخارجية)
DATABASE_URL=postgresql://USER:PASS@ep-xxx.region.aws.neon.tech/nabd?sslmode=require
```

ثم أكمل: `npx prisma migrate dev --name init && npm run prisma:seed && npm run start:dev` — كل شيء آخر يعمل كما هو.

## المسارات (api/v1)

| المجموعة | المسارات |
|---|---|
| **auth** | `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/2fa/setup` · `POST /auth/2fa/verify` |
| **patients** | `GET/POST /patients` · `GET/PATCH/DELETE /patients/:id` |
| **appointments** | `GET/POST /appointments` · `PATCH /appointments/:id/status` · `POST /appointments/:id/complete` |
| **clinical** | `GET/POST /records` · `GET/POST /prescriptions` · `PATCH /prescriptions/:id/status` |
| **drug safety** | `GET /interactions/check?drugs=&allergies=` (فحص فوري + تدقيق) · `GET /interactions/catalog` |
| **messaging** | `GET/POST /conversations` · `GET/POST /conversations/:id/messages` · WS `/ws` (أحداث `message:new`, `message:typing`) |
| **notifications** | `GET /notifications` · `PATCH /notifications/read` |
| **admin** | `GET /admin/users` · `PATCH /admin/users/:id/active` · `POST /admin/users/:id/reset-password` · `GET/PATCH /admin/settings` · `GET /admin/export` |
| **audit** | `GET /audit?severity=&q=` · `GET /audit/verify` (فحص سلسلة التجزئة) |
| **vitals** | `GET /vitals?patientId=` · `POST /vitals` (تقييم سريري + إشعار عند قراءة خطرة) |
| **health states** | `GET /health-states?patientId=` · `POST /patients/:id/health` (تنبيه الفريق عند تدهور/حرج) |
| **cases** | `GET/POST /cases` · `PATCH /cases/:id/status` · `PATCH /cases/:id/assign` |
| **channels** | `GET/POST /channels` · `POST /channels/:id/toggle` · `GET/POST /channels/:id/messages` + بث `channel:new` |
| **branches** | `GET /branches` · `GET /branches/stats` · `POST /branches` · `PATCH /branches/:id/active` |
| **AI** | `POST /ai/patients/:id/insight` (ملخص سريري) · `POST /ai/report/weekly?branchId=` (تقرير تشغيلي) |
| **FHIR** | `GET /patients/:id/fhir` — حزمة R4 (Patient/Condition/Observation/MedicationRequest/Encounter) |
| **labs** | `GET /labs?patientId=` · `POST /labs` · `POST /labs/:id/collect` · `POST /labs/:id/report` (أعلام مرجعية تلقائية) |

## الأمان المُنفَّذ فعليًا في الكود

- **Argon2id** لكلمات المرور (أقوى من bcrypt ضد GPU/ASIC)
- **JWT قصير العمر (15د) + Refresh Rotation**: كل تحديث يبطل السابق؛ إعادة استخدام رمز مُبطل تُلغي كل جلسات المستخدم (كشف سرقة الجلسة)
- **قفل تصاعدي**: بعد 5 محاولات فاشلة قفل `900ث × 2^n` + تدقيق حرج
- **Throttler**: 5 محاولات دخول/دقيقة لكل IP، وحد عام 120 طلب/دقيقة
- **RBAC** بحارس `@Roles` + `JwtAuthGuard` على كل مسار، وعزل صفوف في الخدمات (المريض يرى ملفه فقط)
- **تشفير PHI**: رقم الهوية يُخزَّن AES-256-GCM (`PHI_ENCRYPTION_KEY`)
- **سجل تدقيق بسلسلة SHA-256** — `GET /audit/verify` يكشف أي تلاعب
- **TOTP 2FA** عبر `otpauth` مع URI جاهز لتطبيقات المصادقة
- Helmet + CORS صارم + ValidationPipe (whitelist + رفض الحقول الزائدة)
- Socket.IO يرفض أي مقبس بلا JWT صالح في الـ handshake

## ربط الواجهة الحالية

الربط الفعلي **مكتمل بالفعل**: طبقة `src/lib/api.ts` توجّه كل نداء في وقت التشغيل — تفحص `GET /api/v1/health` عند الإقلاع؛ إن أجاب الخادم تعمل الواجهة عبر HTTP حقيقي (رموز Bearer + تحديث تلقائي عبر `/auth/refresh` + Socket.IO للرسائل اللحظية في `src/lib/live.ts`)، وإلا تعود لمحرك المحاكاة المحلي. مؤشر «الخادم: متصل / محاكاة» في الشريط العلوي يعرض الوضع الحي مع نافذة لاختبار الاتصال وتغيير `VITE_API_URL` (انسخ `env.example` إلى `.env` في جذر المشروع).

## خريطة DevSecOps

`gitleaks` (pre-commit) → `npm audit + SBOM (CycloneDX)` → `Semgrep/CodeQL` في CI → `ZAP` على بيئة staging → صور موقّعة بـ `Cosign` → أسرار عبر `Vault/SOPS` → رصد `Wazuf SIEM` + تنبيه على أحداث `CRITICAL` في جدول التدقيق.
