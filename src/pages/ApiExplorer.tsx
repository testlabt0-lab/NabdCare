import { useMemo, useState } from "react";
import { cx } from "../lib/utils";
import { Btn, Reveal, Tag, useToast } from "../components/ui";
import { IcCheck, IcChevD, IcCopy, IcGlobe, IcLock, IcPulse, IcRoute, IcShieldCheck } from "../components/icons";

/* ================= endpoint catalog (mirrors backend/src/**) ================= */

type Method = "GET" | "POST" | "PATCH" | "DELETE" | "WS";
interface Ep { m: Method; p: string; roles: string[]; d: string; body?: string }
interface Group { key: string; title: string; eps: Ep[] }

const CATALOG: Group[] = [
  {
    key: "auth", title: "المصادقة والجلسات", eps: [
      { m: "POST", p: "/auth/login", roles: ["عام"], d: "تحقق Argon2id + قفل تصاعدي بعد 5 محاولات + حد 5/دقيقة لكل IP. يعيد accessToken (15د) وrefreshToken", body: `{ "username": "doctor", "password": "••••••", "totp": "483920" }` },
      { m: "POST", p: "/auth/refresh", roles: ["عام"], d: "تدوير رمز التحديث؛ إعادة استخدام رمز مُبطل تُلغي كل الجلسات (كشف سرقة)", body: `{ "refreshToken": "eyJhbGciOi…" }` },
      { m: "POST", p: "/auth/logout", roles: ["الكل"], d: "إبطال جميع رموز التحديث للمستخدم" },
      { m: "GET", p: "/auth/me", roles: ["الكل"], d: "بيانات الجلسة الحالية (بدون حقول حساسة)" },
      { m: "POST", p: "/auth/2fa/setup", roles: ["طبيب", "إدارة"], d: "إنشاء سر TOTP وإرجاع رابط otpauth:// لمسح QR" },
      { m: "POST", p: "/auth/2fa/verify", roles: ["طبيب", "إدارة"], d: "تفعيل التحقق الثنائي برمز من 6 أرقام", body: `{ "code": "483920" }` },
      { m: "POST", p: "/auth/passkey/setup", roles: ["عام"], d: "تسجيل مفتاح أمان WebAuthn بعد التحقق من كلمة المرور — يُخزَّن معرّف المفتاح فقط، لا بصمات", body: `{ "username": "doctor", "password": "••••••" }` },
      { m: "POST", p: "/auth/passkey/login", roles: ["عام"], d: "دخول بدون كلمة مرور عبر مستشعر الجهاز (بصمة/وجه/PIN) — يعيد زوج رموز جديدًا" },
    ],
  },
  {
    key: "patients", title: "المرضى", eps: [
      { m: "GET", p: "/patients", roles: ["الكل"], d: "قائمة مقيّدة: المريض يرى ملفه فقط، الطبيب والإدارة يرون السجل — الهوية تُفك تشفيرها عند العرض فقط" },
      { m: "GET", p: "/patients/:id/fhir", roles: ["الكل"], d: "حزمة HL7 FHIR R4 كاملة: Patient · Conditions · Allergies · Observations · MedicationRequests · Encounters — جاهزة للتكامل مع المستشفيات ومنصة «وصفتي»" },
      { m: "GET", p: "/patients/:id", roles: ["الكل"], d: "ملف كامل مع فحص صلاحية الاطلاع وتسجيل أي محاولة مرفوضة" },
      { m: "POST", p: "/patients", roles: ["طبيب", "إدارة"], d: "تسجيل مريض — يُشفَّر رقم الهوية AES-256-GCM قبل التخزين", body: `{ "name": "سارة العمري", "gender": "FEMALE", "birthDate": "1990-05-14", "phone": "0551112233", "chronic": ["ربو"], "allergies": [] }` },
      { m: "PATCH", p: "/patients/:id", roles: ["طبيب", "إدارة"], d: "تعديل مع تدقيق كامل للتغييرات" },
      { m: "DELETE", p: "/patients/:id", roles: ["إدارة"], d: "حذف نهائي بتدقيق تحذيري" },
    ],
  },
  {
    key: "appts", title: "المواعيد", eps: [
      { m: "GET", p: "/appointments", roles: ["الكل"], d: "جدول مقيّد: الطبيب يرى مواعيده، المريض مواعيده، الإدارة كل شيء" },
      { m: "POST", p: "/appointments", roles: ["الكل"], d: "حجز مع فحص تعارض الفترة (طبيب+تاريخ+وقت). المريض يحجز PENDING لملفه فقط", body: `{ "patientId": "p1", "doctorId": "u_doc1", "date": "2026-03-02", "time": "10:30", "type": "متابعة دورية" }` },
      { m: "PATCH", p: "/appointments/:id/status", roles: ["طبيب", "إدارة"], d: "انتقالات صارمة: PENDING→CONFIRMED→IN_PROGRESS→COMPLETED (أو CANCELLED)", body: `{ "status": "CONFIRMED" }` },
      { m: "POST", p: "/appointments/:id/complete", roles: ["طبيب"], d: "معاملة Prisma ذرية: إكمال الموعد + إنشاء سجل زيارة بعلامات حيوية في نفس الصفقة" },
    ],
  },
  {
    key: "slots", title: "الحجز الذاتي والفترات", eps: [
      { m: "GET", p: "/appointments/slots?doctorId=&date=", roles: ["الكل"], d: "فترات اليوم (08:00–19:30) بحالاتها: متاح / محجوز / منقضٍ / استراحة — الجمعة إجازة أسبوعية", body: `?doctorId=u_doc1&date=2026-03-02` },
      { m: "GET", p: "/appointments/availability?doctorId=&days=", roles: ["الكل"], d: "شريط الأيام القادمة: عدد الفترات المفتوحة وأول فترة — يغذّي صفحة الحجز الذاتي" },
    ],
  },
  {
    key: "vitals", title: "القياسات الحيوية الذاتية", eps: [
      { m: "GET", p: "/vitals?patientId=", roles: ["الكل"], d: "قراءات المريض مرتبة زمنيًا — المريض يرى قراءاته فقط" },
      { m: "POST", p: "/vitals", roles: ["الكل"], d: "تسجيل قراءة تُقيَّم فورًا ضد النطاقات السريرية؛ القراءة الخطرة تُشعر الأطباء وتُدوَّن بتنبيه", body: `{ "bpSys": 128, "bpDia": 82, "hr": 72, "weight": 68.5, "glucose": 95 }` },
    ],
  },
  {
    key: "labs", title: "المختبر", eps: [
      { m: "GET", p: "/labs?patientId=", roles: ["الكل"], d: "طلبات التحاليل مع المواد والقيم والمرجع والأعلام — المريض يرى طلباته فقط" },
      { m: "POST", p: "/labs", roles: ["طبيب", "إدارة"], d: "طلب لوحة تحاليل — تُبنى المواد تلقائيًا من الكتالوج بقيم معلقة", body: `{ "patientId": "p1", "panel": "ملف الدهون (Lipid Panel)", "notes": "صيام ٨ ساعات" }` },
      { m: "POST", p: "/labs/:id/collect", roles: ["طبيب", "إدارة"], d: "تسجيل سحب العينة (ordered → collected)" },
      { m: "POST", p: "/labs/:id/report", roles: ["طبيب", "إدارة"], d: "إدخال القيم — تُحسب الأعلام مقابل المرجع وتُشعر المريض، والحرجة تُنذر كل الأطباء", body: `{ "values": { "LDL": 138, "HDL": 46 } }` },
    ],
  },
  {
    key: "clinical", title: "السجلات والوصفات", eps: [
      { m: "GET", p: "/records?patientId=", roles: ["الكل"], d: "سجلات سريرية مرتبة زمنيًا — المريض يرى سجلاته فقط" },
      { m: "POST", p: "/records", roles: ["طبيب"], d: "سجل زيارة جديد مع إشعار فوري لبوابة المريض" },
      { m: "GET", p: "/prescriptions", roles: ["الكل"], d: "وصفات مع بنودها وم حالتها" },
      { m: "POST", p: "/prescriptions", roles: ["طبيب"], d: "إصدار وصفة متعددة البنود", body: `{ "patientId": "p1", "diagnosis": "ارتفاع ضغط", "items": [{ "name": "أملوديبين", "dose": "5 ملغ", "frequency": "صباحًا", "duration": "30 يومًا" }] }` },
      { m: "PATCH", p: "/prescriptions/:id/status", roles: ["طبيب", "إدارة"], d: "إكمال أو إبطال وصفة (يُرفض إن كانت لطبيب آخر)" },
    ],
  },
  {
    key: "safety", title: "السلامة الدوائية", eps: [
      { m: "GET", p: "/interactions/check?drugs=&allergies=", roles: ["الكل"], d: "فحص فوري: أزواج تفاعلات من جدول drug_interaction + تصالح الحساسية عبر allergyClass — كل فحص مُعلَّم يُدوَّن في التدقيق", body: `drugs=وارفارين|أسبرين&allergies=بنسلين  (القيم مفصولة بـ |)` },
      { m: "GET", p: "/interactions/catalog", roles: ["الكل"], d: "قاعدة الأدوية المرجعية (30 دواء) — تغذي قائمة الاقتراحات في نموذج الوصفة" },
    ],
  },
  {
    key: "msg", title: "المراسلة الآمنة", eps: [
      { m: "GET", p: "/conversations", roles: ["طبيب", "مريض"], d: "محادثات المستخدم مع الطرف الآخر وعدد غير المقروء وآخر رسالة" },
      { m: "POST", p: "/conversations", roles: ["طبيب", "مريض"], d: "فتح قناة 1:1 (إنشاء أو جلب) — المريض يراسل الأطباء فقط", body: `{ "userId": "u_doc1" }` },
      { m: "GET", p: "/conversations/:id/messages", roles: ["طبيب", "مريض"], d: "جلب الرسائل وتصفير عدّاد غير المقروء" },
      { m: "POST", p: "/conversations/:id/messages", roles: ["طبيب", "مريض"], d: "إرسال رسالة: إشعار + بث لحظي عبر المقبس + تدقيق", body: `{ "body": "قياس اليوم 128/84" }` },
      { m: "WS", p: "/ws  (socket.io)", roles: ["طبيب", "مريض"], d: "مقبس مرفوض بلا JWT. أحداث: message:new · message:typing — يُبث لغرفة user:{id}" },
    ],
  },
  {
    key: "tele", title: "الاستشارة عن بُعد والتذكيرات", eps: [
      { m: "POST", p: "/appointments/:id/video", roles: ["طبيب", "مريض"], d: "فتح غرفة استشارة: رمز غرفة مؤقت + توكن WebRTC للطرفين — تنتهي الغرفة بتوثيق الزيارة تلقائيًا" },
      { m: "WS", p: "/ws  (rtc:signal)", roles: ["طبيب", "مريض"], d: "إشارات التفاوض لمكالمة الفيديو تمر عبر المقبس الموثّق نفسه" },
      { m: "POST", p: "/appointments/reminders/sweep", roles: ["إدارة"], d: "مولّد التذكيرات: قبل 24 ساعة وقبل ساعتين من كل موعد مؤكد — يعمل كمهمة مجدولة (cron) كل 5 دقائق، ويُدوَّن في التنبيهات" },
    ],
  },
  {
    key: "billing", title: "الفوترة الإلكترونية", eps: [
      { m: "GET", p: "/invoices", roles: ["الكل"], d: "فواتير المستخدم — المريض يرى فواتيره فقط، وتشمل البنود" },
      { m: "POST", p: "/invoices", roles: ["طبيب", "إدارة"], d: "إصدار فاتورة بضريبة القيمة المضافة 15٪ تُحتسب تلقائيًا + إشعار للمريض", body: `{ "patientId": "p1", "items": [{ "name": "كشف", "qty": 1, "price": 250 }] }` },
      { m: "PATCH", p: "/invoices/:id/status", roles: ["طبيب", "إدارة"], d: "تحديث حالة السداد (صادرة/مسددة/متأخرة/ملغاة)", body: `{ "status": "paid" }` },
      { m: "POST", p: "/invoices/:id/claim", roles: ["طبيب", "إدارة"], d: "تقديم مطالبة لشركة التأمين — يُرفض إن لم يوجد تأمين" },
    ],
  },
  {
    key: "referrals", title: "التحويلات الطبية", eps: [
      { m: "GET", p: "/referrals", roles: ["الكل"], d: "تحويلات الطبيب (واردة/صادرة) أو تحويلات المريض" },
      { m: "POST", p: "/referrals", roles: ["طبيب"], d: "تحويل مريض لطبيب آخر مع إشعار فوري — يُرفض التحويل للذات", body: `{ "patientId": "p2", "toDoctorId": "u_doc1", "reason": "تقييم قلبي", "urgency": "urgent" }` },
      { m: "PATCH", p: "/referrals/:id/status", roles: ["طبيب", "إدارة"], d: "قبول / إكمال / رفض التحويل مع إشعار المُحوِّل", body: `{ "status": "accepted" }` },
    ],
  },
  {
    key: "inventory", title: "مخزون الصيدلية", eps: [
      { m: "GET", p: "/inventory", roles: ["طبيب", "إدارة"], d: "الأصناف مرتبة تصاعديًا حسب المخزون — النافد أولًا" },
      { m: "PATCH", p: "/inventory/:id/adjust", roles: ["طبيب", "إدارة"], d: "صرف أو إضافة كمية (قيمة موجبة أو سالبة) مع تدقيق", body: `{ "delta": -10 }` },
      { m: "POST", p: "/inventory", roles: ["إدارة"], d: "إضافة صنف جديد بحد أدنى وتاريخ صلاحية" },
    ],
  },
  {
    key: "notif", title: "التنبيهات", eps: [
      { m: "GET", p: "/notifications", roles: ["الكل"], d: "آخر 30 تنبيهًا للمستخدم" },
      { m: "PATCH", p: "/notifications/read", roles: ["الكل"], d: "تعليم الجميع كمقروء" },
    ],
  },
  {
    key: "branch", title: "الفروع (تعدد المواقع)", eps: [
      { m: "GET", p: "/branches", roles: ["الكل"], d: "قائمة الفروع النشطة — يموّل مبدّل الفرع في الشريط العلوي ويفلتر المرضى والمواعيد" },
      { m: "POST", p: "/branches", roles: ["إدارة"], d: "افتتاح فرع جديد باسم ومدينة ومدير ولون مميز", body: `{ "name": "الدمام — فرع الشاطئ", "city": "الدمام", "manager": "هدى السالم", "phone": "0138765432", "color": "#b3652e" }` },
      { m: "PATCH", p: "/branches/:id/active", roles: ["إدارة"], d: "تفعيل/إيقاف فرع — يُحجب من الواجهات فورًا", body: `{ "active": false }` },
      { m: "GET", p: "/branches/stats", roles: ["إدارة"], d: "إحصاءات لكل فرع: مرضى، أطباء مكلّفون، مواعيد اليوم — تغذّي لوحة الفروع" },
    ],
  },
  {
    key: "ai", title: "الذكاء السريري والتقارير", eps: [
      { m: "POST", p: "/ai/patients/:id/insight", roles: ["طبيب", "إدارة"], d: "ملخص سردي + نقاط خطر + اتجاهات + درجة التزام — محرك حتمي يعمل على سجلات المريض الفعلية", body: `→ { oneLiner, paragraphs[], risks[], trends[], careScore }` },
      { m: "POST", p: "/ai/report/weekly?branchId=", roles: ["طبيب", "إدارة"], d: "التقرير التشغيلي الأسبوعي لفرع أو لكامل الفروع — مؤشرات + فقرات تحليلية جاهزة للطباعة" },
    ],
  },
  {
    key: "admin", title: "الإدارة والتدقيق", eps: [
      { m: "GET", p: "/admin/users", roles: ["إدارة"], d: "الطاقم والحسابات (تُحذف حقول التجزئة والأسرار من الاستجابة)" },
      { m: "PATCH", p: "/admin/users/:id/active", roles: ["إدارة"], d: "إيقاف/تفعيل حساب — يُرفض على الحساب الحالي" },
      { m: "POST", p: "/admin/users/:id/reset-password", roles: ["إدارة"], d: "كلمة مؤقتة تُعرض مرة واحدة + إبطال كل الجلسات + تدقيق حرج" },
      { m: "GET", p: "/admin/settings", roles: ["إدارة"], d: "سياسات الأمان (مهلة الجلسة، 2FA، القفل التلقائي)" },
      { m: "PATCH", p: "/admin/settings", roles: ["إدارة"], d: "حفظ السياسات مع تدقيق تحذيري" },
      { m: "GET", p: "/admin/export", roles: ["إدارة"], d: "نسخة احتياطية كاملة لكل الجداول (JSON) مع تدقيق" },
      { m: "GET", p: "/audit?severity=&q=", roles: ["إدارة", "طبيب"], d: "سجل الأحداث بمرشحات الخطورة والبحث" },
      { m: "GET", p: "/audit/verify", roles: ["إدارة", "طبيب"], d: "فحص سلامة سلسلة SHA-256 — يكشف أي تعديل على السجل" },
    ],
  },
];

const METHOD_STYLE: Record<Method, string> = {
  GET: "bg-pine-50 text-pine-700 border-pine-200",
  POST: "bg-sea-50 text-sea-700 border-sea-500/30",
  PATCH: "bg-honey-50 text-honey-700 border-honey-500/40",
  DELETE: "bg-clay-50 text-clay-600 border-clay-500/30",
  WS: "bg-pine-900 text-pine-200 border-pine-800",
};

const ROLE_TONE: Record<string, "pine" | "sea" | "honey" | "mist"> = {
  "عام": "mist", "الكل": "pine", "طبيب": "pine", "إدارة": "sea", "مريض": "honey",
};

/* ================= page ================= */

export default function ApiExplorer() {
  const { push } = useToast();
  const [base, setBase] = useState("http://localhost:3001/api/v1");
  const [group, setGroup] = useState<string>("all");
  const [method, setMethod] = useState<Method | "all">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const total = useMemo(() => CATALOG.reduce((s, g) => s + g.eps.length, 0), []);
  const audited = 26;

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1600);
      push("success", "نُسخ إلى الحافظة");
    } catch {
      push("error", "تعذّر النسخ في هذا المتصفح");
    }
  };

  const groups = group === "all" ? CATALOG : CATALOG.filter((g) => g.key === group);
  const curl = (ep: Ep) =>
    `curl -X ${ep.m === "WS" ? "GET" : ep.m} ${ep.m === "WS" ? "ws://localhost:3001/ws" : `'${base}${ep.p}'`} \\\n  -H 'Authorization: Bearer <accessToken>' \\\n  -H 'Content-Type: application/json'${ep.body ? ` \\\n  -d '${ep.body.replace(/\n\s*/g, " ")}'` : ""}`;

  return (
    <div className="space-y-5">
      {/* intro + base url */}
      <Reveal>
        <div className="card pattern-cross overflow-hidden">
          <div className="flex flex-wrap items-center gap-4 p-6">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-pine-900 text-pine-300"><IcRoute size={24} /></span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-bold text-ink">دليل الـ API — NestJS + PostgreSQL</h2>
              <p className="mt-0.5 text-xs leading-5 text-ink/50">
                هذه المسارات منفّذة فعليًا في مجلد <b dir="ltr" className="num">backend/</b> (NestJS 11 · Prisma 6 · Socket.IO) — الواجهة تتصل بها مباشرة عند تشغيل الخادم (مؤشر «الخادم: متصل» أعلى الشاشة)، وتعود للمحاكاة المحلية تلقائيًا عند غيابه.
              </p>
            </div>
            <div className="flex w-full items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 sm:w-auto">
              <IcGlobe size={16} className="shrink-0 text-pine-600" />
              <input dir="ltr" value={base} onChange={(e) => setBase(e.target.value)}
                className="num w-full bg-transparent text-xs font-semibold text-ink outline-none sm:w-64" />
              <button onClick={() => void copy(base, "base")} className="shrink-0 rounded-md p-1.5 text-ink/40 transition hover:bg-mist hover:text-pine-700" title="نسخ">
                {copied === "base" ? <IcCheck size={14} className="text-pine-600" /> : <IcCopy size={14} />}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-x-reverse divide-line border-t border-line bg-white/70 sm:grid-cols-4">
            {[
              [String(total), "مسار REST + WS"],
              [String(total - 2), "محمي بـ JWT"],
              [String(audited), "عملية مُدقَّقة"],
              ["15د", "عمر رمز الوصول"],
            ].map(([v, l], i) => (
              <div key={i} className="px-5 py-3.5 text-center">
                <p className="num font-display text-xl font-bold text-pine-700">{v}</p>
                <p className="text-[10px] font-semibold text-ink/45">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </Reveal>

      {/* filters */}
      <Reveal delay={70}>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setGroup("all")}
            className={cx("rounded-full border px-3.5 py-1.5 text-[11px] font-bold transition", group === "all" ? "border-pine-900 bg-pine-900 text-white" : "border-line bg-white text-ink/50 hover:text-ink")}>
            كل المجموعات
          </button>
          {CATALOG.map((g) => (
            <button key={g.key} onClick={() => setGroup(g.key)}
              className={cx("rounded-full border px-3.5 py-1.5 text-[11px] font-bold transition", group === g.key ? "border-pine-900 bg-pine-900 text-white" : "border-line bg-white text-ink/50 hover:text-ink")}>
              {g.title}
            </button>
          ))}
          <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
          {(["all", "GET", "POST", "PATCH", "DELETE", "WS"] as const).map((m) => (
            <button key={m} onClick={() => setMethod(m)}
              className={cx("num rounded-md border px-2.5 py-1 text-[10px] font-bold transition", method === m ? "border-ink bg-ink text-white" : "border-line bg-white text-ink/45 hover:text-ink")}>
              {m === "all" ? "الكل" : m}
            </button>
          ))}
        </div>
      </Reveal>

      {/* groups */}
      {groups.map((g, gi) => {
        const eps = g.eps.filter((e) => method === "all" || e.m === method);
        if (eps.length === 0) return null;
        return (
          <Reveal key={g.key} delay={100 + gi * 50}>
            <div className="card overflow-hidden">
              <div className="flex items-center gap-3 border-b border-line bg-mist/60 px-5 py-3">
                <h3 className="font-display text-sm font-bold text-ink">{g.title}</h3>
                <span className="num rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-ink/50 ring-1 ring-line">{eps.length}</span>
                <span className="ms-auto flex items-center gap-1 text-[10px] font-semibold text-pine-700">
                  <IcShieldCheck size={13} /> JWT + RBAC + تدقيق
                </span>
              </div>
              <div className="divide-y divide-line/70">
                {eps.map((ep) => {
                  const key = g.key + ep.m + ep.p;
                  const isOpen = open === key;
                  return (
                    <div key={key} className={cx("transition-colors", isOpen && "bg-pine-50/40")}>
                      <button onClick={() => setOpen(isOpen ? null : key)}
                        className="flex w-full items-center gap-3 px-5 py-3 text-start">
                        <span className={cx("num w-16 shrink-0 rounded-md border px-2 py-1 text-center text-[10px] font-bold", METHOD_STYLE[ep.m])}>{ep.m}</span>
                        <code dir="ltr" className="num min-w-0 flex-1 truncate text-start text-xs font-bold text-ink">{ep.p}</code>
                        <span className="hidden items-center gap-1 sm:flex">
                          {ep.roles.map((r) => <Tag key={r} tone={ROLE_TONE[r] ?? "mist"}>{r}</Tag>)}
                        </span>
                        <IcChevD size={15} className={cx("shrink-0 text-ink/35 transition-transform duration-200", isOpen && "rotate-180 text-pine-600")} />
                      </button>
                      {isOpen && (
                        <div className="anim-fade space-y-3 border-t border-line/60 px-5 py-4">
                          <p className="flex items-start gap-2 text-xs leading-6 text-ink/70">
                            <IcLock size={14} className="mt-1 shrink-0 text-pine-600" /> {ep.d}
                          </p>
                          <div className="flex flex-wrap gap-1 sm:hidden">
                            {ep.roles.map((r) => <Tag key={r} tone={ROLE_TONE[r] ?? "mist"}>{r}</Tag>)}
                          </div>
                          <div className="relative rounded-xl bg-pine-950 p-4">
                            <pre dir="ltr" className="num overflow-x-auto text-start text-[11px] leading-5 text-pine-200/90 whitespace-pre">{curl(ep)}</pre>
                            <button onClick={() => void copy(curl(ep), key)}
                              className="absolute end-2.5 top-2.5 flex items-center gap-1 rounded-md bg-pine-800 px-2 py-1 text-[10px] font-bold text-pine-200 transition hover:bg-pine-700">
                              {copied === key ? <IcCheck size={12} /> : <IcCopy size={12} />} {copied === key ? "نُسخ" : "نسخ"}
                            </button>
                          </div>
                          {ep.body && (
                            <div>
                              <p className="mb-1 text-[10px] font-bold text-ink/45">نموذج الجسم (JSON)</p>
                              <pre dir="ltr" className="num overflow-x-auto rounded-xl border border-line bg-mist/60 p-3.5 text-[11px] leading-5 text-ink/75">{ep.body}</pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </Reveal>
        );
      })}

      {/* security strip */}
      <Reveal delay={200}>
        <div className="card grid gap-4 p-5 sm:grid-cols-3">
          {[
            ["Argon2id + قفل تصاعدي", "5 محاولات ثم قفل 900ث × 2ⁿ مع تدقيق حرج"],
            ["Refresh Rotation", "إعادة استخدام رمز مُبطل تُلغي كل الجلسات"],
            ["تدقيق متسلسل التجزئة", "SHA-256 مترابطة — /audit/verify يكشف التلاعب"],
          ].map(([t, s], i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-line bg-mist/40 p-4 transition hover:border-pine-300">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pine-100 text-pine-700">
                {i === 0 ? <IcLock size={17} /> : i === 1 ? <IcPulse size={17} /> : <IcShieldCheck size={17} />}
              </span>
              <div>
                <p className="text-xs font-bold text-ink">{t}</p>
                <p className="mt-0.5 text-[11px] leading-5 text-ink/50">{s}</p>
              </div>
            </div>
          ))}
        </div>
      </Reveal>

      <Reveal delay={240}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-pine-300 bg-pine-50/50 px-5 py-4">
          <p className="text-xs leading-6 text-ink/60">
            <b className="text-pine-800">جاهز للتشغيل:</b> <code dir="ltr" className="num">cd backend && docker compose up -d && npm i && npx prisma migrate dev && npm run prisma:seed && npm run start:dev</code>
          </p>
          <Btn variant="soft" onClick={() => void copy("cd backend && docker compose up -d && npm install && npx prisma migrate dev --name init && npm run prisma:seed && npm run start:dev", "run")}>
            {copied === "run" ? <IcCheck size={15} /> : <IcCopy size={15} />} نسخ أمر التشغيل
          </Btn>
        </div>
      </Reveal>
    </div>
  );
}
