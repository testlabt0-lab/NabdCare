import type {
  DB, User, Patient, Appointment, Conversation, Message, Prescription, MedicalRecord, AuditEntry,
  AppNotification, Channel, ChannelMember, ChannelMessage, MedicalCase, Branch,
  Invoice, Referral, InventoryItem,
} from "./types";
import { addDaysISO, todayISO, uid, hash } from "./utils";
import { findPanel, makeAnalyte } from "./labs";
import type { LabOrder } from "./types";

const DB_KEY = "nabd_db_v6";
const SESSION_KEY = "nabd_session_v1";

let cache: DB | null = null;

/* ================= session storage ================= */

export function loadSession(): { token: string; userId: string; expiresAt: number } | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export function saveSession(s: { token: string; userId: string; expiresAt: number } | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

/* ================= database engine ================= */

export function getDB(): DB {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      cache = JSON.parse(raw) as DB;
      if (!cache.vitalsLogs) cache.vitalsLogs = []; // schema evolution guard
      return cache;
    }
  } catch {
    /* corrupted -> reseed */
  }
  cache = seed();
  persist();
  return cache;
}

export function persist() {
  if (cache) localStorage.setItem(DB_KEY, JSON.stringify(cache));
}

export function resetDB(): DB {
  cache = seed();
  persist();
  return cache;
}

/* ================= seed ================= */

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const daysAgoISO = (d: number) => addDaysISO(-d);

function seed(): DB {
  const t = todayISO();

  const users: User[] = [
    { id: "u_admin", username: "reception", passwordHash: hash("123456"), name: "ليلى الحسن", role: "admin", color: "#2f7fa3", active: true, twoFA: true, lastLogin: hoursAgo(3), createdAt: daysAgoISO(220) },
    { id: "u_doc1", username: "doctor", passwordHash: hash("123456"), name: "د. أحمد المصري", role: "doctor", specialty: "أمراض القلب", color: "#14654c", active: true, twoFA: true, lastLogin: hoursAgo(1), createdAt: daysAgoISO(300) },
    { id: "u_doc2", username: "sarah", passwordHash: hash("123456"), name: "د. سارة الخطيب", role: "doctor", specialty: "طب الأطفال", color: "#a83c5b", active: true, twoFA: false, lastLogin: hoursAgo(26), createdAt: daysAgoISO(280) },
    { id: "u_doc3", username: "khaled", passwordHash: hash("123456"), name: "د. خالد العتيبي", role: "doctor", specialty: "الباطنة العامة", color: "#b3652e", active: true, twoFA: true, lastLogin: daysAgoISO(2), createdAt: daysAgoISO(250) },
    { id: "u_pat1", username: "patient", passwordHash: hash("123456"), name: "مريم عبدالله السالم", role: "patient", color: "#7a4fa3", active: true, twoFA: false, patientId: "p1", lastLogin: hoursAgo(5), createdAt: daysAgoISO(120) },
    { id: "u_doc4", username: "noura", passwordHash: hash("123456"), name: "د. نورة السباعي", role: "doctor", specialty: "طب الأسرة", color: "#3d7a8c", active: false, twoFA: false, lastLogin: daysAgoISO(30), createdAt: daysAgoISO(400) },
  ];

  const P = (
    id: string, name: string, gender: "male" | "female", birth: string, blood: string,
    chronic: string[], allergies: string[], city: string, phone: string, userId?: string, notes?: string
  ): Patient => ({
    id, userId, name, nationalId: "10" + id.slice(1).padStart(8, "7"), gender, birthDate: birth,
    phone, city, bloodType: blood, insurance: ["تأمين صحي — فئة أ", "تأمين صحي — فئة ب", "وزارة الصحة", "خاص (بدون تأمين)"][parseInt(id.slice(1), 10) % 4],
    chronic, allergies, notes, createdAt: daysAgoISO(10 + parseInt(id.slice(1), 10) * 9),
  });

  const patients: Patient[] = [
    P("p1", "مريم عبدالله السالم", "female", "1991-04-12", "A+", ["ارتفاع ضغط الدم"], ["البنسلين"], "الرياض", "0551234567", "u_pat1", "تفضل التواصل عبر الرسائل قبل الزيارة."),
    P("p2", "محمد سعد الغامدي", "male", "1979-08-03", "O-", ["سكري النوع الثاني", "ارتفاع ضغط الدم"], [], "جدة", "0559871122"),
    P("p3", "فاطمة علي الزهراني", "female", "1996-01-25", "B+", ["ربو شعبي"], ["الأسبرين"], "الدمام", "0544417788"),
    P("p4", "عبدالله ناصر القحطاني", "male", "1966-11-30", "A-", ["قصور الشريان التاجي"], [], "الرياض", "0503339001", undefined, "يستخدم مسيل دم — يُمنع إيقافه دون استشارة."),
    P("p5", "نورة فهد العتيبي", "female", "2017-06-14", "O+", ["ربو خفيف"], ["اللاتكس"], "مكة المكرمة", "0567702245", undefined, "مرافقة: الأم (جواهر)."),
    P("p6", "سلمان راشد الدوسري", "male", "1961-02-17", "AB+", ["ضغط", "سكري النوع الثاني", "اعتلال شبكية"], ["السلفا"], "الرياض", "0554118899"),
    P("p7", "هيا ماجد الشمري", "female", "2000-09-08", "B-", [], [], "تبوك", "0538820014"),
    P("p8", "يوسف إبراهيم حمدان", "male", "1984-05-21", "O+", ["ارتفاع الكوليسترول"], [], "الخبر", "0509934471"),
    P("p9", "ريم سلطان المطيري", "female", "1994-12-02", "A+", [], ["مضادات الالتهاب غير الستيرويدية"], "بريدة", "0561220387", undefined, "متابعة حمل — الأسبوع 24."),
    P("p10", "تركي عبدالعزيز السبيعي", "male", "1972-03-11", "B+", [], [], "حائل", "0507745120"),
    P("p11", "جواهر عايض العنزي", "female", "1977-07-19", "O-", ["قصور الغدة الدرقية"], [], "المدينة المنورة", "0549963310"),
    P("p12", "بدر محمد الحربي", "male", "2006-10-05", "A+", [], ["الغبار — حساسية موسمية"], "أبها", "0533387602"),
  ];

  const A = (id: string, patientId: string, doctorId: string, date: string, time: string, type: string, status: Appointment["status"], notes?: string): Appointment =>
    ({ id, patientId, doctorId, date, time, type, status, notes, createdAt: daysAgoISO(3) });

  const appointments: Appointment[] = [
    // today — living schedule
    A("a1", "p4", "u_doc1", t, "09:00", "متابعة دورية", "completed", "ضغط مستقر بعد تعديل الجرعة."),
    A("a2", "p1", "u_doc1", t, "10:30", "متابعة دورية", "in-progress"),
    A("a3", "p6", "u_doc3", t, "11:15", "فحص شامل", "confirmed"),
    A("a4", "p5", "u_doc2", t, "12:00", "تطعيمات", "confirmed"),
    A("a5", "p8", "u_doc1", t, "13:30", "مراجعة نتائج", "pending", "نتائج الدهنيات وصلت."),
    A("a6", "p9", "u_doc2", t, "16:00", "متابعة دورية", "confirmed"),
    // upcoming
    A("a7", "p2", "u_doc3", addDaysISO(1), "09:30", "متابعة دورية", "confirmed"),
    A("a8", "p3", "u_doc3", addDaysISO(1), "11:00", "استشارة", "pending"),
    A("a9", "p11", "u_doc3", addDaysISO(2), "10:00", "مراجعة نتائج", "confirmed"),
    A("a10", "p12", "u_doc2", addDaysISO(2), "13:00", "كشف أول مرة", "pending"),
    A("a11", "p7", "u_doc2", addDaysISO(3), "09:00", "فحص شامل", "confirmed"),
    A("a12", "p10", "u_doc1", addDaysISO(4), "12:30", "كشف أول مرة", "confirmed"),
    A("a13", "p1", "u_doc1", addDaysISO(6), "10:30", "متابعة دورية", "confirmed", "قياس ضغط + تخطيط قلب."),
    // history for the chart (last week)
    A("a14", "p2", "u_doc3", daysAgoISO(1), "10:00", "متابعة دورية", "completed"),
    A("a15", "p6", "u_doc1", daysAgoISO(1), "12:30", "متابعة دورية", "completed"),
    A("a16", "p5", "u_doc2", daysAgoISO(1), "14:00", "متابعة دورية", "completed"),
    A("a17", "p8", "u_doc1", daysAgoISO(2), "09:30", "فحص شامل", "completed"),
    A("a18", "p11", "u_doc3", daysAgoISO(2), "11:30", "مراجعة نتائج", "completed"),
    A("a19", "p3", "u_doc3", daysAgoISO(3), "10:30", "استشارة", "completed"),
    A("a20", "p4", "u_doc1", daysAgoISO(3), "13:00", "فحص قلب", "completed"),
    A("a21", "p9", "u_doc2", daysAgoISO(3), "15:00", "متابعة دورية", "completed"),
    A("a22", "p12", "u_doc2", daysAgoISO(4), "09:00", "كشف أول مرة", "completed"),
    A("a23", "p10", "u_doc1", daysAgoISO(4), "11:00", "استشارة", "cancelled", "اعتذر المريض هاتفيًا."),
    A("a24", "p7", "u_doc2", daysAgoISO(5), "10:00", "فحص شامل", "completed"),
    A("a25", "p2", "u_doc3", daysAgoISO(5), "12:00", "متابعة دورية", "completed"),
    A("a26", "p6", "u_doc3", daysAgoISO(6), "09:30", "فحص شامل", "completed"),
    A("a27", "p1", "u_doc1", daysAgoISO(6), "13:30", "متابعة دورية", "completed"),
  ];

  const conversations: Conversation[] = [
    { id: "c1", participants: ["u_pat1", "u_doc1"], createdAt: daysAgoISO(9) },
    { id: "c2", participants: ["u_pat1", "u_doc2"], createdAt: daysAgoISO(20) },
    { id: "c3", participants: ["u_doc1", "u_admin"], createdAt: daysAgoISO(15) },
  ];

  const M = (id: string, conversationId: string, senderId: string, text: string, h: number, read = true): Message =>
    ({ id, conversationId, senderId, text, sentAt: hoursAgo(h), read });

  const messages: Message[] = [
    M("m1", "c2", "u_pat1", "السلام عليكم دكتورة، نورة عندها كحة من يومين، هل أعطيها شراب السعال السابق؟", 30),
    M("m2", "c2", "u_doc2", "وعليكم السلام، إذا ما فيه حرارة أو ضيق تنفس كملي على الشراب السابق، وأشوفها الأحد للتطعيم كما هو مجدول.", 28),
    M("m3", "c1", "u_pat1", "دكتور أحمد، قياس اليوم 135/88 قبل الدواء.", 26),
    M("m4", "c1", "u_doc1", "جيد جدًا مقارنة بالأسبوع الماضي. كمّلي على الجرعة الحالية وسجلي القياسات صباحًا ومساءً.", 25),
    M("m5", "c1", "u_pat1", "تم، وهل أوقف الملح تمامًا؟", 24),
    M("m6", "c1", "u_doc1", "ليس تمامًا — قللي المضاف للطعام، وتجنبي المخللات والمعلبات. نراجع الخطة في موعد الأحد القادم إن شاء الله.", 23),
    M("m7", "c3", "u_admin", "دكتور أحمد، تم تجهيز ملف القحطاني لموعد التاسعة مع آخر تخطيط.", 6),
    M("m8", "c1", "u_pat1", "شكرًا لك دكتور 🌿", 2, false),
  ];

  const prescriptions: Prescription[] = [
    {
      id: "rx1", patientId: "p1", doctorId: "u_doc1", diagnosis: "ارتفاع ضغط الدم — متابعة", status: "active", createdAt: daysAgoISO(13),
      items: [
        { name: "أملوديبين", dose: "5 ملغ", frequency: "مرة واحدة صباحًا", duration: "30 يومًا" },
        { name: "أسبرين أطفال", dose: "81 ملغ", frequency: "مرة واحدة بعد الغداء", duration: "30 يومًا" },
      ],
      notes: "مراقبة الضغط يوميًا وتسجيل القراءات.",
    },
    {
      id: "rx2", patientId: "p2", doctorId: "u_doc3", diagnosis: "سكري النوع الثاني", status: "active", createdAt: daysAgoISO(8),
      items: [
        { name: "ميتفورمين", dose: "1000 ملغ", frequency: "مرتين يوميًا مع الوجبات", duration: "90 يومًا" },
        { name: "غليكلازيد", dose: "30 ملغ", frequency: "مرة واحدة قبل الإفطار", duration: "90 يومًا" },
      ],
    },
    {
      id: "rx3", patientId: "p5", doctorId: "u_doc2", diagnosis: "ربو خفيف — نوبة كحة", status: "active", createdAt: daysAgoISO(2),
      items: [{ name: "شراب سالبوتامول", dose: "5 مل", frequency: "ثلاث مرات يوميًا", duration: "7 أيام" }],
      notes: "مراجعة الطوارئ فورًا عند ضيق التنفس أو زرقة الشفاه.",
    },
    {
      id: "rx4", patientId: "p4", doctorId: "u_doc1", diagnosis: "قصور الشريان التاجي", status: "active", createdAt: daysAgoISO(21),
      items: [
        { name: "كلوبيدوغريل", dose: "75 ملغ", frequency: "مرة واحدة يوميًا", duration: "مستمر" },
        { name: "أتورفاستاتين", dose: "40 ملغ", frequency: "مرة واحدة مساءً", duration: "مستمر" },
      ],
      notes: "يُمنع إيقاف مسيل الدم دون استشارة.",
    },
    {
      id: "rx5", patientId: "p11", doctorId: "u_doc3", diagnosis: "قصور الغدة الدرقية", status: "completed", createdAt: daysAgoISO(60),
      items: [{ name: "ليفوثيروكسين", dose: "75 ميكروغرام", frequency: "مرة واحدة على الريق", duration: "90 يومًا" }],
    },
  ];

  const R = (
    id: string, patientId: string, doctorId: string, d: number, type: string, symptoms: string, diagnosis: string,
    vitals: MedicalRecord["vitals"], notes?: string
  ): MedicalRecord => ({ id, patientId, doctorId, date: daysAgoISO(d), type, symptoms, diagnosis, vitals, notes });

  const records: MedicalRecord[] = [
    R("r1", "p1", "u_doc1", 6, "متابعة ضغط", "صداع خفيف صباحي متقطع", "ضغط غير منضبط جزئيًا — تعديل الجرعة", { bp: "142/92", hr: 78, temp: 36.8, weight: 68 }, "زيادة أملوديبين إلى 5 ملغ."),
    R("r2", "p1", "u_doc1", 34, "متابعة ضغط", "بدون أعراض", "ارتفاع ضغط — استجابة أولية", { bp: "138/88", hr: 75, temp: 36.6, weight: 69 }),
    R("r3", "p1", "u_doc1", 62, "فحص قلب", "خفقان عند الجهد", "تخطيط سليم — مراقبة", { bp: "136/86", hr: 82, temp: 36.7, weight: 70 }, "تخطيط قلب طبيعي، إيكو مجدول إذا تكررت الأعراض."),
    R("r4", "p1", "u_doc3", 95, "كشف عام", "إرهاق عام", "فحص دوري سليم", { bp: "130/84", hr: 72, temp: 36.5, weight: 70 }),
    R("r5", "p1", "u_doc1", 128, "متابعة ضغط", "دوخة خفيفة", "تشخيص ارتفاع ضغط — بدء علاج", { bp: "152/96", hr: 84, temp: 36.6, weight: 71 }, "بدء أملوديبين 2.5 ملغ + تعديل نمط الحياة."),
    R("r6", "p4", "u_doc1", 1, "فحص قلب", "نهجان عند صعود الدرج", "قصور تاجي مستقر", { bp: "128/80", hr: 66, temp: 36.5, weight: 82 }, "استمرار الخطة الحالية، قسطرة قلبية غير مطلوبة حاليًا."),
    R("r7", "p2", "u_doc3", 1, "متابعة سكري", "عطش وتبول متكرر خف مؤخرًا", "سكري — تحسن بالالتزام", { bp: "134/86", hr: 74, temp: 36.7, weight: 91 }, "الهيموغلوبين السكري 7.1 — تحسن من 8.0."),
    R("r8", "p5", "u_doc2", 2, "كشف عام", "كحة ليلية منذ يومين", "نوبة ربو خفيفة", { bp: "95/60", hr: 96, temp: 37.1, weight: 21 }),
    R("r9", "p6", "u_doc3", 4, "فحص شامل", "تنميل أطراف خفيف", "اعتلال أعصاب سكري مبكر", { bp: "140/90", hr: 70, temp: 36.6, weight: 88 }, "إحالة لطب العيون لفحص الشبكية."),
  ];

  const audit: AuditEntry[] = [
    { id: uid("aud"), userId: "u_admin", userName: "ليلى الحسن", action: "تسجيل دخول", details: "دخول ناجح عبر متصفح الويب", severity: "info", at: hoursAgo(3) },
    { id: uid("aud"), userId: "u_doc1", userName: "د. أحمد المصري", action: "تعديل وصفة", details: "تحديث وصفة المريض محمد الغامدي", severity: "info", at: hoursAgo(8) },
    { id: uid("aud"), userId: "u_doc1", userName: "د. أحمد المصري", action: "تسجيل دخول", details: "دخول ناجح عبر متصفح الويب", severity: "info", at: hoursAgo(1) },
    { id: uid("aud"), userId: "unknown", userName: "غير معروف", action: "محاولة دخول فاشلة", details: "اسم مستخدم: admin — كلمة مرور خاطئة (3 محاولات)", severity: "critical", at: hoursAgo(14) },
    { id: uid("aud"), userId: "u_admin", userName: "ليلى الحسن", action: "تصدير بيانات", details: "نسخة احتياطية كاملة (JSON)", severity: "warning", at: hoursAgo(29) },
    { id: uid("aud"), userId: "u_doc2", userName: "د. سارة الخطيب", action: "إضافة سجل طبي", details: "سجل كشف للطفلة نورة العتيبي", severity: "info", at: hoursAgo(50) },
  ];

  const notifications: AppNotification[] = [
    { id: uid("n"), userId: "u_doc1", kind: "appointment", text: "موعد «مراجعة نتائج» للمريض يوسف حمدان اليوم 13:30 بانتظار تأكيدك", at: hoursAgo(2), read: false },
    { id: uid("n"), userId: "u_doc1", kind: "message", text: "رسالة جديدة من مريم عبدالله السالم", at: hoursAgo(2), read: false },
    { id: uid("n"), userId: "u_pat1", kind: "appointment", text: "تم تأكيد موعدك مع د. أحمد المصري بعد 6 أيام — 10:30 صباحًا", at: hoursAgo(20), read: false },
    { id: uid("n"), userId: "u_pat1", kind: "rx", text: "وصفة جديدة متاحة: ارتفاع ضغط الدم — متابعة", at: hoursAgo(300), read: true },
    { id: uid("n"), userId: "u_admin", kind: "system", text: "اكتمل النسخ الاحتياطي التلقائي بنجاح", at: hoursAgo(12), read: false },
  ];

  /* ---- self-reported vitals (last two weeks) ---- */
  const dt = (d: number, h: number, m = 0) => {
    const x = new Date();
    x.setDate(x.getDate() - d);
    x.setHours(h, m, 0, 0);
    return x.toISOString();
  };
  const VL = (
    id: string, patientId: string, d: number, h: number,
    sys: number, dia: number, hr: number, weight: number,
    glucose?: number, flagged?: boolean, alertText?: string
  ) => ({ id, patientId, source: "self" as const, recordedAt: dt(d, h), bpSys: sys, bpDia: dia, hr, weight, glucose, flagged, alertText });

  const vitalsLogs = [
    // مريم — ضغط يهبط تدريجيًا مع العلاج، أول قراءة خارج النطاق
    VL("v1", "p1", 13, 8, 152, 96, 84, 71, undefined, true, "ضغط مرتفع 152/96 — فوق النطاق الآمن"),
    VL("v2", "p1", 13, 20, 148, 94, 80, 71),
    VL("v3", "p1", 11, 8, 146, 92, 78, 70.5),
    VL("v4", "p1", 11, 20, 143, 90, 76, 70.5),
    VL("v5", "p1", 9, 8, 141, 89, 79, 70),
    VL("v6", "p1", 9, 20, 138, 88, 75, 70),
    VL("v7", "p1", 7, 8, 137, 86, 74, 69.5),
    VL("v8", "p1", 5, 8, 135, 86, 77, 69.5),
    VL("v9", "p1", 5, 20, 133, 84, 73, 69),
    VL("v10", "p1", 3, 8, 131, 84, 72, 69),
    VL("v11", "p1", 1, 8, 129, 83, 74, 68.5),
    VL("v12", "p1", 0, 8, 127, 82, 72, 68.5),
    // محمد — سكر صيامي يتحسن، أول قراءة حرجة
    VL("v13", "p2", 12, 7, 134, 86, 70, 91, 214, true, "سكر صيامي 214 — مرتفع جدًا، راجع الجرعة"),
    VL("v14", "p2", 10, 7, 132, 85, 72, 90.5, 186),
    VL("v15", "p2", 8, 7, 130, 84, 69, 90, 168),
    VL("v16", "p2", 6, 7, 131, 85, 71, 90, 155),
    VL("v17", "p2", 4, 7, 129, 83, 70, 89.5, 149),
    VL("v18", "p2", 2, 7, 128, 83, 68, 89, 142),
    VL("v19", "p2", 0, 7, 127, 82, 69, 89, 138),
    // عبدالله — قياسات قلبية مستقرة
    VL("v20", "p4", 6, 9, 128, 80, 64, 82),
    VL("v21", "p4", 4, 9, 126, 79, 66, 82),
    VL("v22", "p4", 2, 9, 130, 81, 63, 81.5),
    VL("v23", "p4", 0, 9, 127, 80, 65, 81.5),
  ];

  /* ---- branches (multi-location) + assignments ---- */
  const branches: Branch[] = [
    { id: "b1", name: "الرياض — المقر الرئيسي", city: "الرياض", phone: "0114567890", color: "#14654c", manager: "ليلى الحسن", active: true, createdAt: daysAgoISO(400) },
    { id: "b2", name: "جدة — فرع الحمراء", city: "جدة", phone: "0126789012", color: "#2f7fa3", manager: "سمير حداد", active: true, createdAt: daysAgoISO(220) },
    { id: "b3", name: "الدمام — فرع الشاطئ", city: "الدمام", phone: "0138901234", color: "#b3652e", manager: "رنا القصاب", active: true, createdAt: daysAgoISO(120) },
  ];
  const branchByCity: Record<string, string> = {
    "الرياض": "b1", "جدة": "b2", "مكة المكرمة": "b2", "المدينة المنورة": "b2", "الدمام": "b3", "الخبر": "b3",
  };
  patients.forEach((p) => { p.branchId = branchByCity[p.city] ?? "b1"; });
  appointments.forEach((a) => { a.branchId = patients.find((p) => p.id === a.patientId)?.branchId; });
  const branchAssign: Record<string, string[]> = {
    u_admin: [], u_doc1: ["b1", "b2"], u_doc2: ["b1", "b3"], u_doc3: ["b1", "b2", "b3"], u_doc4: ["b3"],
  };
  users.forEach((u) => { u.branchIds = branchAssign[u.id] ?? []; });

  /* ---- health states (clinical trajectory per patient) ---- */
  const HS = (
    id: string, patientId: string, status: "stable" | "improving" | "deteriorating" | "critical",
    label: string, d: number, byUserId: string, note?: string
  ) => ({ id, patientId, status, label, note, byUserId, at: dt(d, 10, 15) });

  const healthStates = [
    HS("hs1", "p1", "critical", "ضغط مرتفع غير منضبط", 13, "u_doc1", "بدء تعديل الجرعة ومراقبة يومية"),
    HS("hs2", "p1", "deteriorating", "استجابة جزئية للعلاج", 9, "u_doc1"),
    HS("hs3", "p1", "improving", "انخفاض تدريجي للقراءات", 5, "u_doc1", "الالتزام ممتاز — استمرار الخطة"),
    HS("hs4", "p1", "stable", "ضغط منضبط على أملوديبين 5 ملغ", 1, "u_doc1", "الهدف أقل من 130/85"),
    HS("hs5", "p2", "deteriorating", "سكر صيامي فوق الهدف", 12, "u_doc3", "مراجعة جرعة الغليكلازيد"),
    HS("hs6", "p2", "improving", "انحدار السكر بعد تعديل الجرعة", 4, "u_doc3"),
    HS("hs7", "p2", "stable", "قريب من الهدف — HbA1c مطلوب", 0, "u_doc3", "موعد سحب دم الأسبوع القادم"),
    HS("hs8", "p4", "stable", "قصور تاجي مستقر", 6, "u_doc1", "بدون أعراض جهدية جديدة"),
    HS("hs9", "p3", "stable", "ربو مسيطر عليه", 20, "u_doc3"),
    HS("hs10", "p5", "improving", "انحسار نوبة الكحة", 1, "u_doc2", "إكمال كورس الشراب"),
    HS("hs11", "p6", "deteriorating", "اعتلال أعصاب سكري — تنميل ليلي", 3, "u_doc3", "إحالة العيون تمت"),
    HS("hs12", "p9", "stable", "حمل أسبوع 24 — نمو طبيعي", 2, "u_doc2"),
  ];

  /* ---- team channels ---- */
  const channels: Channel[] = [
    { id: "ch1", name: "فريق القلب", purpose: "تنسيق حالات القصور التاجي والضغط ومراجعة التخطيطات", color: "#14654c", createdBy: "u_doc1", open: false, createdAt: daysAgoISO(60) },
    { id: "ch2", name: "التنسيق العام — الاستقبال", purpose: "تأكيد المواعيد، تجهيز الملفات، وتحويلات اليوم", color: "#2f7fa3", createdBy: "u_admin", open: false, createdAt: daysAgoISO(90) },
    { id: "ch3", name: "الطوارئ والتحويل", purpose: "بلاغات الحالات الحرجة وطلبات التحويل العاجلة", color: "#e05b45", createdBy: "u_doc1", open: false, createdAt: daysAgoISO(45) },
    { id: "ch4", name: "التثقيف الصحي", purpose: "نصائح موثوقة: ضغط، سكري، ربو الأطفال، تغذية", color: "#dfa32f", createdBy: "u_admin", open: true, createdAt: daysAgoISO(30) },
    { id: "ch5", name: "طب الأطفال — فريق سارة", purpose: "تطعيمات، متابعة نمو، ونوبات الربو", color: "#a83c5b", createdBy: "u_doc2", open: false, createdAt: daysAgoISO(25) },
  ];

  const channelMembers: ChannelMember[] = [
    { channelId: "ch1", userId: "u_doc1", lastReadAt: hoursAgo(1), joinedAt: daysAgoISO(60) },
    { channelId: "ch1", userId: "u_doc3", lastReadAt: hoursAgo(4), joinedAt: daysAgoISO(58) },
    { channelId: "ch1", userId: "u_admin", lastReadAt: hoursAgo(26), joinedAt: daysAgoISO(55) },
    { channelId: "ch2", userId: "u_admin", lastReadAt: hoursAgo(2), joinedAt: daysAgoISO(90) },
    { channelId: "ch2", userId: "u_doc1", lastReadAt: hoursAgo(5), joinedAt: daysAgoISO(88) },
    { channelId: "ch2", userId: "u_doc2", lastReadAt: hoursAgo(8), joinedAt: daysAgoISO(80) },
    { channelId: "ch3", userId: "u_doc1", lastReadAt: hoursAgo(3), joinedAt: daysAgoISO(45) },
    { channelId: "ch3", userId: "u_doc2", lastReadAt: hoursAgo(30), joinedAt: daysAgoISO(44) },
    { channelId: "ch4", userId: "u_admin", lastReadAt: hoursAgo(6), joinedAt: daysAgoISO(30) },
    { channelId: "ch4", userId: "u_doc2", lastReadAt: hoursAgo(12), joinedAt: daysAgoISO(29) },
    { channelId: "ch4", userId: "u_pat1", lastReadAt: hoursAgo(20), joinedAt: daysAgoISO(10) },
    { channelId: "ch5", userId: "u_doc2", lastReadAt: hoursAgo(2), joinedAt: daysAgoISO(25) },
  ];

  const channelMessages: ChannelMessage[] = [
    { id: "cm1", channelId: "ch1", senderId: "u_doc1", text: "القحطاني مستقر على الخطة الحالية — لا حاجة لقسطرة في الوقت الراهن.", at: hoursAgo(22) },
    { id: "cm2", channelId: "ch1", senderId: "u_doc3", text: "مطلوب رأيكم في مريض السكري مع تنميل الأطراف — أرفعت التخطيط.", at: hoursAgo(5) },
    { id: "cm3", channelId: "ch1", senderId: "u_doc1", text: "سأراجعه بعد عيادة العصر وأضيف توصياتي في الملف.", at: hoursAgo(4) },
    { id: "cm4", channelId: "ch2", senderId: "u_admin", text: "تذكير: تجهيز ملفات مواعيد الغد قبل 8:30 صباحًا.", at: hoursAgo(9) },
    { id: "cm5", channelId: "ch2", senderId: "u_admin", text: "ملف الغامدي جاهز مع آخر هيموغلوبين سكري.", at: hoursAgo(2) },
    { id: "cm6", channelId: "ch3", senderId: "u_doc1", text: "تم تحويل حالة خفقان حادة من الاستقبال — استقرت بعد تخطيط.", at: hoursAgo(28) },
    { id: "cm7", channelId: "ch4", senderId: "u_doc2", text: "نصيحة اليوم: قياس ضغط الأطفال فوق ٣ سنوات مرة سنويًا على الأقل.", at: hoursAgo(30) },
    { id: "cm8", channelId: "ch4", senderId: "u_admin", text: "ورشة تغذية مرضى السكري — الخميس ٥ مساءً، التسجيل من الاستقبال.", at: hoursAgo(8) },
    { id: "cm9", channelId: "ch5", senderId: "u_doc2", text: "نورة العتيبي أكملت كورس الشراب — مراجعة الأحد للتطعيم.", at: hoursAgo(2) },
  ];

  /* ---- clinical cases ---- */
  const cases: MedicalCase[] = [
    { id: "cs1", patientId: "p1", title: "ضبط ضغط الدم", summary: "رفع أملوديبين إلى 5 ملغ مع قياسات منزلية يومية صباحًا ومساءً، وإعادة تقييم بعد 4 أسابيع.", priority: "urgent", status: "in-progress", doctorId: "u_doc1", createdBy: "u_doc1", createdAt: daysAgoISO(13), updatedAt: daysAgoISO(1) },
    { id: "cs2", patientId: "p6", title: "اعتلال أعصاب سكري", summary: "تنميل ليلي متزايد — بدء جابابنتين تدريجيًا + إحالة طب العيون لفحص الشبكية.", priority: "critical", status: "open", doctorId: "u_doc3", createdBy: "u_doc3", createdAt: daysAgoISO(4), updatedAt: daysAgoISO(1) },
    { id: "cs3", patientId: "p4", title: "متابعة قصور تاجي", summary: "استقرار سريري على كلوبيدوغريل وأتورفاستاتين — تخطيط كل 6 أشهر وإيقاف التدخين مؤكد.", priority: "routine", status: "in-progress", doctorId: "u_doc1", createdBy: "u_doc1", createdAt: daysAgoISO(21), updatedAt: daysAgoISO(3) },
    { id: "cs4", patientId: "p5", title: "نوبة ربو متكررة", summary: "ثاني نوبة خلال شهرين — تقييم الحاجة لخطة وقائية (موسع + ستيرويد استنشاقي).", priority: "urgent", status: "open", doctorId: "u_doc2", createdBy: "u_doc2", createdAt: daysAgoISO(2), updatedAt: daysAgoISO(2) },
    { id: "cs5", patientId: "p2", title: "ضبط السكري — HbA1c", summary: "الوصول إلى 7.1 بعد تعديل الجرعة — سحب هيموغلوبين سكري جديد الأسبوع القادم لتأكيد الاتجاه.", priority: "routine", status: "open", doctorId: "u_doc3", createdBy: "u_doc3", createdAt: daysAgoISO(8), updatedAt: daysAgoISO(1) },
    { id: "cs6", patientId: "p9", title: "متابعة حمل — الأسبوع 24", summary: "نمو طبيعي وسكري حمل سلبي — مواعيد كل 4 أسابيع حتى الأسبوع 32.", priority: "routine", status: "in-progress", doctorId: "u_doc2", createdBy: "u_doc2", createdAt: daysAgoISO(40), updatedAt: daysAgoISO(6) },
    { id: "cs7", patientId: "p11", title: "قصور الغدة الدرقية", summary: "TSH ضمن الهدف على 75 ميكروغرام — إغلاق الحالة والمتابعة سنويًا.", priority: "routine", status: "resolved", doctorId: "u_doc3", createdBy: "u_doc3", createdAt: daysAgoISO(60), updatedAt: daysAgoISO(15), resolvedAt: daysAgoISO(15) },
  ];

  /* ---- laboratory orders & results ---- */
  const lab = (
    id: string, patientId: string, doctorId: string, panel: string, status: LabOrder["status"],
    ordered: number, values: (number | null)[], reported?: number
  ): LabOrder => {
    const def = findPanel(panel)!;
    return {
      id, patientId, doctorId, panel, panelEn: def.panelEn, status, notes: undefined,
      orderedAt: daysAgoISO(ordered),
      reportedAt: reported !== undefined ? daysAgoISO(reported) : undefined,
      analytes: def.analytes.map((a, i) => makeAnalyte(a, values[i] ?? null)),
    };
  };

  const labOrders: LabOrder[] = [
    // مريم — ضغط: دهون مرتفعة قليلًا + كلى سليمة
    lab("lab1", "p1", "u_doc1", "ملف الدهون (Lipid Panel)", "reported", 9, [212, 138, 46, 162], 6),
    lab("lab2", "p1", "u_doc1", "وظائف الكلى (Renal)", "reported", 9, [0.9, 28, 96], 6),
    lab("lab3", "p1", "u_doc3", "صورة الدم الكاملة (CBC)", "collected", 1, []),
    // محمد — سكري: HbA1c مرتفع + دهون
    lab("lab4", "p2", "u_doc3", "الهيموغلوبين السكري (HbA1c)", "reported", 8, [7.1], 7),
    lab("lab5", "p2", "u_doc3", "ملف الدهون (Lipid Panel)", "reported", 8, [231, 152, 38, 198], 7),
    lab("lab6", "p2", "u_doc3", "وظائف الكلى (Renal)", "reported", 8, [1.1, 41, 82], 7),
    // عبدالله — قلب: كبد + صورة دم
    lab("lab7", "p4", "u_doc1", "وظائف الكبد (Liver)", "reported", 3, [32, 28, 0.8, 4.1], 2),
    lab("lab8", "p4", "u_doc1", "صورة الدم الكاملة (CBC)", "reported", 3, [14.8, 5.1, 7.6, 210, 44, 88], 2),
    // نورة — ربو أطفال: صورة دم مع ارتفاع يوزينيات خفيف (WBC مرتفع قليلًا)
    lab("lab9", "p5", "u_doc2", "صورة الدم الكاملة (CBC)", "reported", 2, [12.4, 4.6, 12.8, 295, 37, 82], 1),
    // جواهر — درقية: TSH مرتفع قبل ضبط الجرعة، ثم طبيعي
    lab("lab10", "p11", "u_doc3", "وظائف الغدة الدرقية (Thyroid)", "reported", 60, [8.9, 0.7], 58),
    lab("lab11", "p11", "u_doc3", "وظائف الغدة الدرقية (Thyroid)", "reported", 15, [2.1, 1.1], 13),
    // طلب جديد قيد الانتظار
    lab("lab12", "p9", "u_doc2", "صورة الدم الكاملة (CBC)", "ordered", 0, []),
  ];

  /* ---- invoices (الفوترة الإلكترونية) ---- */
  const INV = (
    id: string, n: number, patientId: string, items: [string, number, number][],
    status: Invoice["status"], issuedDaysAgo: number, claim: Invoice["claimStatus"] = "none",
    insurance?: string
  ): Invoice => {
    const subtotal = items.reduce((s, [, q, p]) => s + q * p, 0);
    const discount = 0;
    const vat = Math.round((subtotal - discount) * 0.15 * 100) / 100;
    const total = Math.round((subtotal - discount + vat) * 100) / 100;
    return {
      id, number: `INV-${new Date().getFullYear()}-${String(n).padStart(4, "0")}`, patientId,
      items: items.map(([name, qty, price], i) => ({ id: `${id}_i${i}`, name, qty, price })),
      subtotal, vat, discount, total, status, insurance, claimStatus: claim,
      issuedAt: addDaysISO(-issuedDaysAgo), dueAt: addDaysISO(-issuedDaysAgo + 14),
      paidAt: status === "paid" ? addDaysISO(-issuedDaysAgo + 3) : undefined,
      createdBy: "u_admin",
    };
  };

  const invoices: Invoice[] = [
    INV("inv1", 12, "p1", [["كشف أمراض قلب", 1, 250], ["تخطيط قلب ECG", 1, 120], ["متابعة ضغط", 1, 100]], "paid", 10, "none", "تأمين صحي — فئة أ"),
    INV("inv2", 11, "p2", [["كشف باطنة", 1, 200], ["تحليل HbA1c", 1, 85], ["ملف دهون", 1, 110]], "issued", 6, "submitted", "تأمين صحي — فئة ب"),
    INV("inv3", 10, "p4", [["كشف قلب", 1, 250], ["إيكو قلب", 1, 350]], "partial", 12, "approved", "وزارة الصحة"),
    INV("inv4", 9, "p5", [["كشف أطفال", 1, 150], ["تطعيمات", 2, 90]], "paid", 20),
    INV("inv5", 8, "p6", [["فحص شامل", 1, 300], ["تحاليل شاملة", 1, 220]], "overdue", 25, "rejected", "تأمين صحي — فئة أ"),
    INV("inv6", 7, "p9", [["متابعة حمل", 1, 180], ["سونار", 1, 200]], "issued", 3, "none", "خاص (بدون تأمين)"),
    INV("inv7", 6, "p11", [["كشف باطنة", 1, 200], ["تحليل TSH", 1, 70]], "paid", 8),
  ];

  /* ---- referrals (التحويلات الطبية) ---- */
  const referrals: Referral[] = [
    { id: "rf1", patientId: "p6", fromDoctorId: "u_doc3", toDoctorId: "u_doc1", reason: "اعتلال أعصاب سكري مع ارتفاع ضغط — تقييم قلبي", urgency: "urgent", notes: "يرجى تقييم الحاجة لتعديل خطة الضغط", status: "pending", createdAt: addDaysISO(-2) },
    { id: "rf2", patientId: "p4", fromDoctorId: "u_doc1", toDoctorId: "u_doc3", reason: "متابعة سكري مصاحب لقصور تاجي", urgency: "routine", status: "accepted", createdAt: addDaysISO(-5), respondedAt: addDaysISO(-4) },
    { id: "rf3", patientId: "p3", fromDoctorId: "u_doc3", toDoctorId: "u_doc2", toBranchId: "b3", reason: "ربو شعبي — تقييم أطفال/حساسية", urgency: "routine", status: "completed", createdAt: addDaysISO(-15), respondedAt: addDaysISO(-14) },
    { id: "rf4", patientId: "p2", fromDoctorId: "u_doc3", toDoctorId: "u_doc1", reason: "تقييم خطر قلبي لمريض سكري وضغط", urgency: "routine", status: "pending", createdAt: addDaysISO(-1) },
  ];

  /* ---- pharmacy inventory (مخزون الصيدلية) ---- */
  const STK = (
    id: string, name: string, nameEn: string, category: string, stock: number, min: number,
    price: number, expiryDays: number, supplier: string, branchId?: string
  ): InventoryItem => ({
    id, name, nameEn, category, stock, minStock: min, unit: "علبة", price,
    expiry: addDaysISO(expiryDays), supplier, branchId, updatedAt: addDaysISO(-1),
  });

  const inventory: InventoryItem[] = [
    STK("st1", "أملوديبين 5 ملغ", "Amlodipine 5mg", "أدوية قلب وضغط", 140, 50, 18, 320, "سبينيس فارما", "b1"),
    STK("st2", "أسبرين أطفال 81 ملغ", "Baby Aspirin 81mg", "أدوية قلب وضغط", 35, 60, 9, 400, "الدواء المتحدة", "b1"),
    STK("st3", "ميتفورمين 1000 ملغ", "Metformin 1000mg", "أدوية سكري", 210, 80, 14, 280, "سبينيس فارما", "b1"),
    STK("st4", "غليكلازيد 30 ملغ", "Gliclazide 30mg", "أدوية سكري", 0, 40, 26, 250, "مخازن الصحة", "b1"),
    STK("st5", "أتورفاستاتين 40 ملغ", "Atorvastatin 40mg", "أدوية قلب وضغط", 22, 45, 32, 200, "النهدي الطبية", "b2"),
    STK("st6", "أموكسيسيلين 500 ملغ", "Amoxicillin 500mg", "مضادات حيوية", 90, 40, 12, 45, "بووتس السعودية", "b1"),
    STK("st7", "سالبوتامول بخاخ", "Salbutamol Inhaler", "أدوية تنفسية", 48, 25, 38, 300, "الدواء المتحدة", "b3"),
    STK("st8", "باراسيتامول 500 ملغ", "Paracetamol 500mg", "مسكنات", 320, 100, 5, 500, "مخازن الصحة"),
    STK("st9", "أوميبرازول 20 ملغ", "Omeprazole 20mg", "أدوية جهاز هضمي", 15, 50, 21, 260, "سبينيس فارما", "b2"),
    STK("st10", "فيتامين د3 5000 وحدة", "Vitamin D3 5000IU", "فيتامينات ومكملات", 75, 30, 28, 380, "النهدي الطبية"),
    STK("st11", "قفازات طبية (علبة 100)", "Medical Gloves", "مستلزمات طبية", 8, 30, 24, 700, "مخازن الصحة"),
    STK("st12", "ليفوثيروكسين 75 ميكروغرام", "Levothyroxine 75mcg", "أدوية سكري", 26, 35, 19, 60, "بووتس السعودية", "b1"),
  ];

  return {
    users, patients, appointments, conversations, messages, prescriptions, records, audit, notifications,
    settings: { sessionTimeoutMin: 30, require2FA: false, strongPassword: true, autoLock: true },
    vitalsLogs, healthStates, channels, channelMembers, channelMessages, cases, branches, labOrders,
    invoices, referrals, inventory,
  };
}
