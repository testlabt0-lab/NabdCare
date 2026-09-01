/**
 * Nabd — simulated backend engine (demo mode).
 * Mirrors the NestJS API contracts 1:1 over the in-browser database (db.ts).
 */
import { getDB, persist, resetDB, loadSession, saveSession } from "./db";
import type {
  User, Patient, Appointment, ApptStatus, Conversation, Message, Prescription,
  MedicalRecord, AuditEntry, AppNotification, Settings, DB, Session, MedItem, Role,
  SlotInfo, DayAvailability, VitalsLog,
  HealthState, Channel, ChannelMessage, MedicalCase, Branch,
  Invoice, Referral, InventoryItem,
} from "./types";
import { VAT_RATE } from "./types";
import { addDaysISO, b64url, delay, fromB64url, hash, todayISO, uid } from "./utils";
import { evaluateInteractions, type InteractionResult } from "./interactions";
import { toFhirBundle } from "./fhir";
import { findPanel, makeAnalyte } from "./labs";
import type { LabOrder } from "./types";
import { analyzePatient, weeklyReport, type PatientInsight, type WeeklyReport } from "./ai";
import { getActiveBranch } from "./branch";

export class ApiError extends Error {}

/* ================= auth ================= */

function currentUser(): User | null {
  const s = loadSession();
  if (!s) return null;
  if (Date.now() > s.expiresAt) {
    saveSession(null);
    return null;
  }
  return getDB().users.find((u) => u.id === s.userId && u.active) ?? null;
}

function requireAuth(): User {
  const u = currentUser();
  if (!u) throw new ApiError("انتهت صلاحية الجلسة — سجّل الدخول مجددًا");
  return u;
}

function requireRole(...roles: Role[]): User {
  const u = requireAuth();
  if (!roles.includes(u.role)) throw new ApiError("لا تملك صلاحية تنفيذ هذا الإجراء");
  return u;
}

export async function login(username: string, password: string): Promise<User> {
  await delay(600);
  const db = getDB();
  const user = db.users.find((u) => u.username === username.trim());
  if (!user || user.passwordHash !== hash(password)) {
    auditPush(db, user?.id ?? "unknown", user?.name ?? "غير معروف", "محاولة دخول فاشلة", `اسم مستخدم: ${username || "فارغ"} — بيانات غير صحيحة`, "warning");
    persist();
    throw new ApiError("اسم المستخدم أو كلمة المرور غير صحيحة");
  }
  if (!user.active) throw new ApiError("هذا الحساب موقوف — تواصل مع إدارة العيادة");
  user.lastLogin = new Date().toISOString();
  const session: Session = {
    token: uid("tok"),
    userId: user.id,
    expiresAt: Date.now() + db.settings.sessionTimeoutMin * 60_000,
  };
  saveSession(session);
  auditPush(db, user.id, user.name, "تسجيل دخول", "دخول ناجح عبر متصفح الويب", "info");
  persist();
  return user;
}

export async function me(): Promise<User | null> {
  await delay(200);
  return currentUser();
}

export async function logout(): Promise<void> {
  const u = currentUser();
  if (u) {
    const db = getDB();
    auditPush(db, u.id, u.name, "تسجيل خروج", "إنهاء الجلسة يدويًا", "info");
    persist();
  }
  saveSession(null);
}

/* ================= audit & notifications ================= */

function auditPush(db: DB, userId: string, userName: string, action: string, details: string, severity: AuditEntry["severity"]) {
  db.audit.unshift({ id: uid("aud"), userId, userName, action, details, severity, at: new Date().toISOString() });
  if (db.audit.length > 400) db.audit.length = 400;
}

function notifyPush(db: DB, userId: string, kind: AppNotification["kind"], text: string, action?: AppNotification["action"]) {
  db.notifications.unshift({ id: uid("n"), userId, kind, text, at: new Date().toISOString(), read: false, action });
}

/* ================= patients ================= */

export async function listPatients(): Promise<Patient[]> {
  const u = requireAuth();
  await delay();
  const all = [...getDB().patients].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const br = getActiveBranch();
  if (u.role === "patient" || !br) return all;
  return all.filter((p) => p.branchId === br);
}

export async function savePatient(data: Omit<Patient, "id" | "createdAt">, id?: string): Promise<Patient> {
  const u = requireRole("doctor", "admin");
  await delay(500);
  const db = getDB();
  if (id) {
    const idx = db.patients.findIndex((p) => p.id === id);
    if (idx === -1) throw new ApiError("المريض غير موجود");
    db.patients[idx] = { ...db.patients[idx], ...data };
    auditPush(db, u.id, u.name, "تعديل ملف مريض", `تحديث بيانات: ${data.name}`, "info");
    persist();
    return db.patients[idx];
  }
  const p: Patient = { ...data, branchId: data.branchId ?? getActiveBranch() ?? "b1", id: uid("p"), createdAt: new Date().toISOString().slice(0, 10) };
  db.patients.unshift(p);
  auditPush(db, u.id, u.name, "إضافة مريض", `تسجيل مريض جديد: ${data.name}`, "info");
  persist();
  return p;
}

export async function removePatient(id: string): Promise<void> {
  const u = requireRole("admin");
  await delay(500);
  const db = getDB();
  const p = db.patients.find((x) => x.id === id);
  db.patients = db.patients.filter((x) => x.id !== id);
  auditPush(db, u.id, u.name, "حذف مريض", `حذف السجل: ${p?.name ?? id}`, "critical");
  persist();
}

/* ================= appointments ================= */

export async function listAppointments(): Promise<Appointment[]> {
  const u = requireAuth();
  await delay();
  const all = [...getDB().appointments];
  const br = getActiveBranch();
  if (u.role === "patient" || !br) return all;
  return all.filter((a) => a.branchId === br);
}

export async function createAppointment(data: { patientId: string; doctorId: string; date: string; time: string; type: string; notes?: string }): Promise<Appointment> {
  const u = requireAuth();
  await delay(500);
  const db = getDB();
  const clash = db.appointments.find((a) => a.doctorId === data.doctorId && a.date === data.date && a.time === data.time && a.status !== "cancelled");
  if (clash) throw new ApiError("يوجد موعد آخر للطبيب نفسه في هذا التوقيت");
  const status: ApptStatus = u.role === "patient" ? "pending" : "confirmed";
  const a: Appointment = {
    ...data, id: uid("a"), status,
    branchId: db.patients.find((p) => p.id === data.patientId)?.branchId ?? getActiveBranch() ?? undefined,
    createdAt: new Date().toISOString(),
  };
  db.appointments.push(a);
  const patient = db.patients.find((p) => p.id === data.patientId);
  auditPush(db, u.id, u.name, "حجز موعد", `${data.type} — ${patient?.name ?? ""} بتاريخ ${data.date} ${data.time}`, "info");
  notifyPush(db, data.doctorId, "appointment", `موعد جديد ${status === "pending" ? "بانتظار التأكيد" : ""}: ${patient?.name ?? ""} — ${data.date} ${data.time}`);
  if (u.role !== "patient" && patient?.userId) notifyPush(db, patient.userId, "appointment", `تم حجز موعد لك بتاريخ ${data.date} الساعة ${data.time}`);
  persist();
  return a;
}

export async function setApptStatus(id: string, status: ApptStatus): Promise<void> {
  const u = requireRole("doctor", "admin");
  await delay(400);
  const db = getDB();
  const a = db.appointments.find((x) => x.id === id);
  if (!a) throw new ApiError("الموعد غير موجود");
  a.status = status;
  const patient = db.patients.find((p) => p.id === a.patientId);
  const labels: Record<ApptStatus, string> = { pending: "بانتظار التأكيد", confirmed: "تأكيد", "in-progress": "بدء الكشف", completed: "إكمال", cancelled: "إلغاء" };
  auditPush(db, u.id, u.name, `${labels[status]} موعد`, `${patient?.name ?? ""} — ${a.date} ${a.time}`, status === "cancelled" ? "warning" : "info");
  if (patient?.userId) notifyPush(db, patient.userId, "appointment", `تم ${labels[status]} موعدك بتاريخ ${a.date} الساعة ${a.time}`);
  persist();
}

export async function completeAppointment(id: string, rec?: { symptoms: string; diagnosis: string; notes?: string; vitals: MedicalRecord["vitals"]; type: string }): Promise<void> {
  const u = requireRole("doctor");
  await delay(600);
  const db = getDB();
  const a = db.appointments.find((x) => x.id === id);
  if (!a) throw new ApiError("الموعد غير موجود");
  a.status = "completed";
  const patient = db.patients.find((p) => p.id === a.patientId);
  if (rec) {
    db.records.unshift({ id: uid("r"), patientId: a.patientId, doctorId: u.id, date: new Date().toISOString().slice(0, 10), type: rec.type, symptoms: rec.symptoms, diagnosis: rec.diagnosis, vitals: rec.vitals, notes: rec.notes });
    if (patient?.userId) notifyPush(db, patient.userId, "system", "أُضيف سجل زيارة جديد إلى ملفك الصحي");
  }
  auditPush(db, u.id, u.name, "إكمال موعد" + (rec ? " + سجل طبي" : ""), `${patient?.name ?? ""} — ${a.date} ${a.time}`, "info");
  persist();
}

/* ================= messaging ================= */

export interface ConversationView extends Conversation {
  other: User;
  lastMessage?: Message;
  unread: number;
}

export async function listConversations(): Promise<ConversationView[]> {
  const u = requireAuth();
  await delay();
  const db = getDB();
  return db.conversations
    .filter((c) => c.participants.includes(u.id))
    .map((c) => {
      const otherId = c.participants.find((p) => p !== u.id)!;
      const other = db.users.find((x) => x.id === otherId)!;
      const msgs = db.messages.filter((m) => m.conversationId === c.id);
      const unread = msgs.filter((m) => m.senderId !== u.id && !m.read).length;
      return { ...c, other, lastMessage: msgs[msgs.length - 1], unread };
    })
    .sort((a, b) => (b.lastMessage?.sentAt ?? b.createdAt).localeCompare(a.lastMessage?.sentAt ?? a.createdAt));
}

export async function getOrCreateConversation(otherUserId: string): Promise<string> {
  const u = requireAuth();
  await delay(300);
  const db = getDB();
  let c = db.conversations.find((x) => x.participants.includes(u.id) && x.participants.includes(otherUserId));
  if (!c) {
    c = { id: uid("c"), participants: [u.id, otherUserId], createdAt: new Date().toISOString() };
    db.conversations.push(c);
    const other = db.users.find((x) => x.id === otherUserId);
    auditPush(db, u.id, u.name, "فتح محادثة", `قناة مشفّرة مع ${other?.name ?? ""}`, "info");
    persist();
  }
  return c.id;
}

export async function listMessages(convId: string): Promise<Message[]> {
  requireAuth();
  await delay(250);
  return getDB().messages.filter((m) => m.conversationId === convId);
}

export async function sendMessage(convId: string, text: string): Promise<Message> {
  const u = requireAuth();
  await delay(300);
  const db = getDB();
  const conv = db.conversations.find((c) => c.id === convId);
  if (!conv) throw new ApiError("المحادثة غير موجودة");
  const msg: Message = { id: uid("m"), conversationId: convId, senderId: u.id, text, sentAt: new Date().toISOString(), read: false };
  db.messages.push(msg);
  const otherId = conv.participants.find((p) => p !== u.id)!;
  notifyPush(db, otherId, "message", `رسالة جديدة من ${u.name}`);
  persist();
  return msg;
}

export async function markConversationRead(convId: string): Promise<void> {
  const u = requireAuth();
  const db = getDB();
  let changed = false;
  db.messages.forEach((m) => {
    if (m.conversationId === convId && m.senderId !== u.id && !m.read) {
      m.read = true;
      changed = true;
    }
  });
  if (changed) persist();
}

const AUTO_REPLIES = [
  "وصلتني رسالتك، سأطّلع على الملف وأرد عليك خلال دقائق.",
  "شكرًا للتوضيح. هل يمكنك تسجيل آخر قراءة وإرسالها هنا؟",
  "تمام، دوّنت الملاحظة في ملفك وسنراجعها في الموعد القادم.",
  "إذا ظهرت أي أعراض جديدة لا تتردد في مراسلتي فورًا.",
];

export async function simulateDoctorReply(convId: string, doctorId: string): Promise<Message> {
  const db = getDB();
  const text = AUTO_REPLIES[Math.floor(Math.random() * AUTO_REPLIES.length)];
  const msg: Message = { id: uid("m"), conversationId: convId, senderId: doctorId, text, sentAt: new Date().toISOString(), read: false };
  db.messages.push(msg);
  persist();
  return msg;
}

/* ================= prescriptions ================= */

export async function listPrescriptions(): Promise<Prescription[]> {
  requireAuth();
  await delay();
  return [...getDB().prescriptions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createPrescription(data: { patientId: string; diagnosis: string; items: MedItem[]; notes?: string }): Promise<Prescription> {
  const u = requireRole("doctor");
  await delay(600);
  const db = getDB();
  const rx: Prescription = { ...data, id: uid("rx"), doctorId: u.id, status: "active", createdAt: new Date().toISOString().slice(0, 10) };
  db.prescriptions.unshift(rx);
  const patient = db.patients.find((p) => p.id === data.patientId);
  auditPush(db, u.id, u.name, "إصدار وصفة", `${patient?.name ?? ""} — ${data.diagnosis}`, "info");
  if (patient?.userId) notifyPush(db, patient.userId, "rx", `وصفة جديدة متاحة: ${data.diagnosis}`);
  persist();
  return rx;
}

export async function setPrescriptionStatus(id: string, status: "active" | "completed"): Promise<void> {
  const u = requireAuth();
  await delay(300);
  const db = getDB();
  const rx = db.prescriptions.find((r) => r.id === id);
  if (rx) {
    rx.status = status;
    auditPush(db, u.id, u.name, "تحديث وصفة", `تحويل وصفة إلى «${status === "active" ? "سارية" : "مكتملة"}»`, "info");
    persist();
  }
}

/* ================= medical records ================= */

export async function listRecords(patientId?: string): Promise<MedicalRecord[]> {
  requireAuth();
  await delay();
  const all = [...getDB().records].sort((a, b) => b.date.localeCompare(a.date));
  return patientId ? all.filter((r) => r.patientId === patientId) : all;
}

export async function createRecord(data: Omit<MedicalRecord, "id" | "doctorId">): Promise<MedicalRecord> {
  const u = requireRole("doctor");
  await delay(500);
  const db = getDB();
  const r: MedicalRecord = { ...data, id: uid("r"), doctorId: u.id };
  db.records.unshift(r);
  const patient = db.patients.find((p) => p.id === data.patientId);
  auditPush(db, u.id, u.name, "إضافة سجل طبي", `${patient?.name ?? ""} — ${data.diagnosis}`, "info");
  if (patient?.userId) notifyPush(db, patient.userId, "system", "أُضيف سجل طبي جديد إلى ملفك");
  persist();
  return r;
}

/* ================= notifications ================= */

export async function listNotifications(): Promise<AppNotification[]> {
  const u = requireAuth();
  sweepReminders();
  await delay(200);
  return getDB().notifications.filter((n) => n.userId === u.id).slice(0, 30);
}

export async function markNotificationsRead(): Promise<void> {
  const u = requireAuth();
  const db = getDB();
  db.notifications.forEach((n) => {
    if (n.userId === u.id) n.read = true;
  });
  persist();
}

/* ================= staff (public directory) ================= */

export interface StaffInfo { id: string; name: string; specialty?: string; role: Role; active: boolean; color: string }

export async function listStaff(): Promise<StaffInfo[]> {
  requireAuth();
  await delay(200);
  return getDB().users.map(({ id, name, specialty, role, active, color }) => ({ id, name, specialty, role, active, color }));
}

/* ================= admin ================= */

export async function listUsers(): Promise<User[]> {
  requireRole("admin");
  await delay();
  return [...getDB().users];
}

export async function setUserActive(id: string, active: boolean): Promise<void> {
  const u = requireRole("admin");
  await delay(400);
  const db = getDB();
  const target = db.users.find((x) => x.id === id);
  if (target) {
    target.active = active;
    auditPush(db, u.id, u.name, active ? "تفعيل حساب" : "إيقاف حساب", target.name, active ? "info" : "critical");
    persist();
  }
}

export async function getSettings(): Promise<Settings> {
  requireAuth();
  await delay(200);
  return { ...getDB().settings };
}

export async function saveSettings(s: Settings): Promise<void> {
  const u = requireRole("admin");
  await delay(500);
  const db = getDB();
  db.settings = s;
  auditPush(db, u.id, u.name, "تعديل إعدادات الأمان", `مهلة الجلسة ${s.sessionTimeoutMin} د، 2FA: ${s.require2FA ? "مفعل" : "معطل"}`, "warning");
  persist();
}

export async function listAudit(): Promise<AuditEntry[]> {
  requireRole("admin", "doctor");
  await delay();
  return [...getDB().audit];
}

export async function exportData(): Promise<string> {
  const u = requireRole("admin");
  await delay(700);
  const db = getDB();
  auditPush(db, u.id, u.name, "تصدير بيانات", "نسخة احتياطية كاملة (JSON)", "warning");
  persist();
  return JSON.stringify(db, null, 2);
}

export async function resetData(): Promise<void> {
  requireRole("admin");
  await delay(800);
  resetDB();
}

export async function tableStats(): Promise<{ table: string; count: number }[]> {
  requireAuth();
  await delay(300);
  const db = getDB();
  return [
    { table: "المرضى", count: db.patients.length },
    { table: "المواعيد", count: db.appointments.length },
    { table: "السجلات الطبية", count: db.records.length },
    { table: "الوصفات", count: db.prescriptions.length },
    { table: "الرسائل", count: db.messages.length },
    { table: "سجل التدقيق", count: db.audit.length },
  ];
}

/* ================= availability & slots ================= */

const SLOT_TIMES: string[] = [];
for (let h = 8; h < 20; h++) for (const m of ["00", "30"]) SLOT_TIMES.push(`${String(h).padStart(2, "0")}:${m}`);
const BREAK_SLOTS = new Set(["13:00", "13:30"]);
const DAY_TOTAL = SLOT_TIMES.length - BREAK_SLOTS.size;

function nowHM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 30-min slots 08:00–20:00, break 13:00–14:00, Fridays closed */
export async function listSlots(doctorId: string, date: string): Promise<SlotInfo[]> {
  requireAuth();
  await delay(240);
  const db = getDB();
  const closed = new Date(date + "T12:00:00").getDay() === 5; // Friday
  const booked = new Set(
    db.appointments
      .filter((a) => a.doctorId === doctorId && a.date === date && a.status !== "cancelled")
      .map((a) => a.time)
  );
  const today = todayISO();
  const hm = nowHM();
  return SLOT_TIMES.map((time) => {
    let status: SlotInfo["status"];
    if (closed) status = "closed";
    else if (BREAK_SLOTS.has(time)) status = "break";
    else if (booked.has(time)) status = "booked";
    else if (date < today || (date === today && time <= hm)) status = "past";
    else status = "open";
    return { time, status };
  });
}

export async function doctorAvailability(doctorId: string, days = 10): Promise<DayAvailability[]> {
  requireAuth();
  await delay(200);
  const db = getDB();
  const today = todayISO();
  const hm = nowHM();
  const out: DayAvailability[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDaysISO(i);
    const closed = new Date(date + "T12:00:00").getDay() === 5;
    const booked = new Set(
      db.appointments
        .filter((a) => a.doctorId === doctorId && a.date === date && a.status !== "cancelled")
        .map((a) => a.time)
    );
    const openTimes = SLOT_TIMES.filter(
      (t) => !closed && !BREAK_SLOTS.has(t) && !booked.has(t) && !(date < today) && !(date === today && t <= hm)
    );
    out.push({ date, open: openTimes.length, total: DAY_TOTAL, firstOpen: openTimes[0], closed });
  }
  return out;
}

/* ================= vitals ================= */

export async function listVitals(patientId?: string): Promise<VitalsLog[]> {
  const u = requireAuth();
  await delay(220);
  const db = getDB();
  db.vitalsLogs ??= [];
  let pid = patientId;
  if (u.role === "patient") {
    const mine = db.patients.find((p) => p.userId === u.id);
    pid = mine?.id;
    if (!pid) return [];
  }
  return db.vitalsLogs
    .filter((v) => !pid || v.patientId === pid)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
}

const inRange = (v: number | undefined, lo: number, hi: number) => v === undefined || (v >= lo && v <= hi);

export async function addVital(data: {
  bpSys?: number; bpDia?: number; hr?: number; weight?: number; glucose?: number; spo2?: number; temp?: number;
  notes?: string; patientId?: string; source?: "clinic" | "self";
}): Promise<{ reading: VitalsLog; alert?: string }> {
  const u = requireAuth();
  await delay(420);
  const db = getDB();
  db.vitalsLogs ??= [];

  let patientId = data.patientId;
  if (u.role === "patient") {
    const mine = db.patients.find((p) => p.userId === u.id);
    if (!mine) throw new ApiError("لا يوجد ملف مريض مرتبط بحسابك");
    patientId = mine.id;
  } else if (!patientId) {
    throw new ApiError("حدد المريض أولًا");
  }
  const patient = db.patients.find((p) => p.id === patientId);
  if (!patient) throw new ApiError("المريض غير موجود");

  // clinical plausibility validation
  if (!inRange(data.bpSys, 60, 260)) throw new ApiError("الضغط الانقباضي يجب أن يكون بين 60 و260");
  if (!inRange(data.bpDia, 30, 160)) throw new ApiError("الضغط الانبساطي يجب أن يكون بين 30 و160");
  if (!inRange(data.hr, 25, 220)) throw new ApiError("النبض يجب أن يكون بين 25 و220");
  if (!inRange(data.weight, 2, 300)) throw new ApiError("الوزن يجب أن يكون بين 2 و300 كغ");
  if (!inRange(data.glucose, 20, 600)) throw new ApiError("السكر يجب أن يكون بين 20 و600");
  if (!inRange(data.spo2, 50, 100)) throw new ApiError("الأكسجين يجب أن يكون بين 50 و100٪");
  if (!inRange(data.temp, 30, 43)) throw new ApiError("الحرارة يجب أن تكون بين 30 و43°");
  if ([data.bpSys, data.bpDia, data.hr, data.weight, data.glucose, data.spo2, data.temp].every((x) => x === undefined)) {
    throw new ApiError("أدخل قياسًا واحدًا على الأقل");
  }

  // danger detection
  const alerts: string[] = [];
  if (data.bpSys !== undefined && data.bpDia !== undefined) {
    if (data.bpSys >= 180 || data.bpDia >= 110) alerts.push(`أزمة ضغط ${data.bpSys}/${data.bpDia} — توجه للطوارئ فورًا`);
    else if (data.bpSys >= 160 || data.bpDia >= 100) alerts.push(`ضغط مرتفع ${data.bpSys}/${data.bpDia} — فوق النطاق الآمن`);
    else if (data.bpSys < 90) alerts.push(`ضغط منخفض ${data.bpSys}/${data.bpDia} — راقب الدوخة والإغماء`);
  }
  if (data.hr !== undefined && (data.hr > 120 || data.hr < 45)) alerts.push(`نبض خارج النطاق (${data.hr}/د)`);
  if (data.glucose !== undefined) {
    if (data.glucose > 300) alerts.push(`سكر مرتفع جدًا ${data.glucose} — راجع الجرعة`);
    else if (data.glucose < 70) alerts.push(`هبوط سكر ${data.glucose} — تناول سكرًا سريعًا فورًا`);
  }
  if (data.spo2 !== undefined && data.spo2 < 92) alerts.push(`تشبع أكسجين منخفض ${data.spo2}٪`);

  const reading: VitalsLog = {
    id: uid("v"), patientId, source: data.source ?? (u.role === "patient" ? "self" : "clinic"),
    recordedAt: new Date().toISOString(),
    bpSys: data.bpSys, bpDia: data.bpDia, hr: data.hr, weight: data.weight,
    glucose: data.glucose, spo2: data.spo2, temp: data.temp, notes: data.notes,
    flagged: alerts.length > 0, alertText: alerts[0],
  };
  db.vitalsLogs.push(reading);

  if (alerts.length > 0) {
    const severe = alerts[0].includes("أزمة") || alerts[0].includes("فورًا");
    auditPush(db, u.id, u.name, "قراءة حيوية خارج النطاق", `${patient.name} — ${alerts.join("؛ ")}`, severe ? "critical" : "warning");
    // route alert to the patient's attending doctor
    const lastAppt = [...db.appointments].filter((a) => a.patientId === patientId).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0];
    const doctorId = lastAppt?.doctorId ?? db.users.find((x) => x.role === "doctor")?.id;
    if (doctorId) notifyPush(db, doctorId, "system", `تنبيه: ${patient.name} — ${alerts[0]}`);
  }
  persist();
  return { reading, alert: alerts[0] };
}

/* ================= laboratory results ================= */

export async function listLabOrders(patientId?: string): Promise<LabOrder[]> {
  const u = requireAuth();
  await delay(300);
  const db = getDB();
  let list = db.labOrders;
  if (u.role === "patient") {
    const mine = db.patients.find((p) => p.userId === u.id)?.id;
    list = list.filter((o) => o.patientId === mine);
  } else if (patientId) {
    list = list.filter((o) => o.patientId === patientId);
  }
  return [...list].sort((a, b) => b.orderedAt.localeCompare(a.orderedAt));
}

/** doctor orders a panel — scaffold analytes with pending (null) values */
export async function createLabOrder(data: {
  patientId: string; panel: string; notes?: string;
}): Promise<LabOrder> {
  const u = requireRole("doctor", "admin");
  await delay(450);
  const db = getDB();
  const def = findPanel(data.panel);
  if (!def) throw new ApiError("لوحة التحاليل غير معروفة");
  const p = db.patients.find((x) => x.id === data.patientId);
  if (!p) throw new ApiError("المريض غير موجود");
  const order: LabOrder = {
    id: uid("lab"), patientId: data.patientId, doctorId: u.id,
    panel: data.panel, panelEn: def.panelEn, status: "ordered", notes: data.notes,
    orderedAt: new Date().toISOString(),
    analytes: def.analytes.map((a) => makeAnalyte(a, null)),
  };
  db.labOrders.unshift(order);
  auditPush(db, u.id, u.name, "طلب تحاليل مخبرية", `${p.name} — ${data.panel}`, "info");
  if (p.userId) notifyPush(db, p.userId, "system", `طلب طبي جديد: ${data.panel} — يرجى التوجه لسحب العينة`);
  persist();
  return order;
}

export async function collectLabOrder(id: string): Promise<void> {
  const u = requireRole("doctor", "admin");
  await delay(300);
  const db = getDB();
  const o = db.labOrders.find((x) => x.id === id);
  if (!o) throw new ApiError("الطلب غير موجود");
  if (o.status === "reported") throw new ApiError("النتيجة صدرت بالفعل");
  o.status = "collected";
  auditPush(db, u.id, u.name, "سحب عينة مخبرية", o.panel, "info");
  persist();
}

/** fill analyte values, compute flags, report the panel */
export async function reportLabOrder(
  id: string,
  values: Record<string, number | null>
): Promise<LabOrder> {
  const u = requireRole("doctor", "admin");
  await delay(600);
  const db = getDB();
  const o = db.labOrders.find((x) => x.id === id);
  if (!o) throw new ApiError("الطلب غير موجود");
  const def = findPanel(o.panel);
  if (!def) throw new ApiError("لوحة التحاليل غير معروفة");

  o.analytes = def.analytes.map((a) => makeAnalyte(a, values[a.nameEn] ?? null));
  o.status = "reported";
  o.reportedAt = new Date().toISOString();

  const abnormal = o.analytes.filter((a) => a.flag !== "normal");
  const p = db.patients.find((x) => x.id === o.patientId);
  auditPush(
    db, u.id, u.name, "إصدار نتيجة مخبرية",
    `${p?.name ?? ""} — ${o.panel} (${abnormal.length} قيمة خارج المرجع)`,
    abnormal.some((a) => a.flag === "critical") ? "critical" : abnormal.length ? "warning" : "info"
  );
  if (p?.userId) {
    notifyPush(
      db, p.userId, "system",
      abnormal.length
        ? `نتيجة ${o.panel} جاهزة — ${abnormal.length} قيمة تحتاج مراجعة الطبيب`
        : `نتيجة ${o.panel} جاهزة وضمن الحدود الطبيعية`
    );
  }
  if (abnormal.some((a) => a.flag === "critical")) {
    db.users.filter((x) => x.role === "doctor" && x.id !== u.id).forEach((doc) =>
      notifyPush(db, doc.id, "system", `نتيجة حرجة: ${p?.name ?? "مريض"} — ${o.panel}`)
    );
  }
  persist();
  return o;
}

/* ================= drug interaction checker ================= */

/* ================= FHIR R4 export ================= */

export async function exportFhir(patientId: string): Promise<Record<string, unknown>> {
  const u = requireAuth();
  await delay(420);
  const db = getDB();
  const patient = db.patients.find((p) => p.id === patientId);
  if (!patient) throw new ApiError("المريض غير موجود");
  if (u.role === "patient" && patient.userId !== u.id) throw new ApiError("لا تملك صلاحية تصدير هذا الملف");
  const records = db.records.filter((r) => r.patientId === patientId);
  const rxs = db.prescriptions.filter((r) => r.patientId === patientId);
  const vitals = (db.vitalsLogs ?? []).filter((v) => v.patientId === patientId);
  const bundle = toFhirBundle(patient, records, rxs, vitals);
  auditPush(db, u.id, u.name, "تصدير ملف بصيغة FHIR", `${patient.name} — ${bundle.total} موردًا`, "info");
  persist();
  return bundle;
}

/* ================= appointment reminders (live sweep) ================= */

/**
 * Idempotent sweep: for every confirmed/in-progress appointment of the caller
 * within 24h / 2h, push one reminder per threshold to both parties.
 * Runs on every notification poll — reminders appear while you wait.
 */
export function sweepReminders(): void {
  let u: User;
  try {
    u = requireAuth();
  } catch {
    return;
  }
  const db = getDB();
  const now = Date.now();
  const involved = db.appointments.filter((a) => {
    if (a.status !== "confirmed" && a.status !== "in-progress") return false;
    const patient = db.patients.find((p) => p.id === a.patientId);
    return patient?.userId === u.id || a.doctorId === u.id;
  });
  let changed = false;
  for (const a of involved) {
    const at = new Date(`${a.date}T${a.time}:00`).getTime();
    const hrs = (at - now) / 3600_000;
    if (hrs <= 0 || hrs > 24) continue;
    const patient = db.patients.find((p) => p.id === a.patientId);
    const doc = db.users.find((x) => x.id === a.doctorId);
    a.reminded = a.reminded ?? {};
    const act = { type: "appt" as const, appointmentId: a.id };
    if (hrs <= 2 && !a.reminded.h2) {
      a.reminded.h2 = true;
      if (patient?.userId)
        notifyPush(db, patient.userId, "appointment", `بعد أقل من ساعتين: موعدك ${a.time} مع ${doc?.name ?? "الطبيب"} — ${a.type}`, act);
      notifyPush(db, a.doctorId, "appointment", `موعدك القادم بعد أقل من ساعتين: ${patient?.name ?? "مريض"} — ${a.time} (${a.type})`, act);
      changed = true;
    } else if (hrs <= 24 && !a.reminded.h24) {
      a.reminded.h24 = true;
      if (patient?.userId)
        notifyPush(db, patient.userId, "appointment", `تذكير: موعدك ${a.date} الساعة ${a.time} مع ${doc?.name ?? "الطبيب"} — ${a.type}`, act);
      notifyPush(db, a.doctorId, "appointment", `تذكير بجدولك: ${patient?.name ?? "مريض"} — ${a.date} ${a.time} (${a.type})`, act);
      changed = true;
    }
  }
  if (changed) persist();
}

/* ================= passkeys (WebAuthn — real browser API) ================= */

function webauthnReady(): boolean {
  return typeof window !== "undefined" && !!window.isSecureContext && !!navigator.credentials?.create;
}

function challengeBytes(): ArrayBuffer {
  return crypto.getRandomValues(new Uint8Array(32)).buffer as ArrayBuffer;
}

/** Verify password, then register a platform authenticator for the account */
export async function passkeySetup(username: string, password: string): Promise<{ name: string }> {
  await delay(250);
  if (!webauthnReady()) throw new ApiError("بيئة المتصفح لا تدعم مفاتيح الأمان (تتطلب اتصالًا آمنًا HTTPS أو localhost)");
  const db = getDB();
  const user = db.users.find((x) => x.username === username);
  if (!user || user.passwordHash !== hash(password)) {
    auditPush(db, "unknown", username, "محاولة إعداد مفتاح أمان فاشلة", "بيانات دخول خاطئة", "warning");
    persist();
    throw new ApiError("بيانات الدخول غير صحيحة");
  }
  let cred: PublicKeyCredential;
  try {
    cred = (await navigator.credentials.create({
      publicKey: {
        challenge: challengeBytes(),
        rp: { id: window.location.hostname, name: "نَبض — منصة العيادة الآمنة" },
        user: {
          id: new TextEncoder().encode(user.id),
          name: user.username,
          displayName: user.name,
        },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { userVerification: "preferred", residentKey: "preferred" },
        timeout: 60_000,
        attestation: "none",
      },
    })) as PublicKeyCredential;
  } catch (e) {
    throw new ApiError(e instanceof DOMException && e.name === "NotAllowedError" ? "أُلغيت موافقة المستشعر" : "تعذّر إنشاء المفتاح");
  }
  if (!cred) throw new ApiError("تعذّر إنشاء المفتاح");
  user.passkeys = user.passkeys ?? [];
  user.passkeys.push({ id: b64url(cred.rawId), createdAt: new Date().toISOString() });
  auditPush(db, user.id, user.name, "تسجيل مفتاح أمان (Passkey)", "WebAuthn — تحقق من المستشعر", "info");
  persist();
  return { name: user.name };
}

/** Passwordless sign-in: let the authenticator pick a registered credential */
export async function passkeyLogin(): Promise<User> {
  await delay(150);
  if (!webauthnReady()) throw new ApiError("بيئة المتصفح لا تدعم مفاتيح الأمان (تتطلب اتصالًا آمنًا HTTPS أو localhost)");
  const db = getDB();
  const registered = db.users.flatMap((x) => (x.passkeys ?? []).map((k) => ({ key: k, userId: x.id })));
  if (registered.length === 0) throw new ApiError("لا توجد مفاتيح أمان مسجلة بعد — أعد مفتاحًا أولًا");

  let assertion: PublicKeyCredential;
  try {
    assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: challengeBytes(),
        rpId: window.location.hostname,
        allowCredentials: registered.map((r) => ({ type: "public-key" as const, id: fromB64url(r.key.id) as BufferSource })),
        userVerification: "preferred",
        timeout: 60_000,
      },
    })) as PublicKeyCredential;
  } catch (e) {
    throw new ApiError(e instanceof DOMException && e.name === "NotAllowedError" ? "أُلغيت موافقة المستشعر" : "فشل التحقق من المفتاح");
  }
  if (!assertion) throw new ApiError("فشل التحقق من المفتاح");

  const credId = b64url(assertion.rawId);
  const hit = registered.find((r) => r.key.id === credId);
  const user = hit ? db.users.find((x) => x.id === hit.userId) : undefined;
  if (!user) throw new ApiError("المفتاح غير مرتبط بأي حساب");

  user.lastLogin = new Date().toISOString();
  saveSession({
    token: uid("tok"),
    userId: user.id,
    expiresAt: Date.now() + db.settings.sessionTimeoutMin * 60_000,
  });
  auditPush(db, user.id, user.name, "دخول بمفتاح أمان", "WebAuthn — بدون كلمة مرور", "info");
  persist();
  return user;
}

/* ================= health states ================= */

export async function listHealthStates(patientId?: string): Promise<HealthState[]> {
  requireAuth();
  await delay(260);
  const db = getDB();
  return db.healthStates
    .filter((h) => !patientId || h.patientId === patientId)
    .sort((a, b) => b.at.localeCompare(a.at));
}

export async function addHealthState(data: {
  patientId: string; status: HealthState["status"]; label: string; note?: string;
}): Promise<HealthState> {
  const u = requireRole("doctor", "admin");
  await delay(420);
  const db = getDB();
  const p = db.patients.find((x) => x.id === data.patientId);
  if (!p) throw new ApiError("المريض غير موجود");
  const hs: HealthState = {
    id: uid("hs"), patientId: data.patientId, status: data.status, label: data.label,
    note: data.note, byUserId: u.id, at: new Date().toISOString(),
  };
  db.healthStates.unshift(hs);
  auditPush(db, u.id, u.name, "تحديث الحالة الصحية", `${p.name} — ${data.label}`, data.status === "critical" ? "critical" : data.status === "deteriorating" ? "warning" : "info");
  if (data.status === "critical" || data.status === "deteriorating") {
    db.users.filter((x) => x.role === "doctor" && x.id !== u.id).forEach((doc) =>
      notifyPush(db, doc.id, "system", `تدهور حالة: ${p.name} — ${data.label}`)
    );
  }
  if (p.userId) notifyPush(db, p.userId, "system", `حُدّثت حالتك الصحية: ${data.label}`);
  persist();
  return hs;
}

/* ================= channels ================= */

export interface ChannelView {
  channel: Channel;
  members: number;
  unread: number;
  joined: boolean;
  lastMessage?: ChannelMessage;
  createdByUser?: { id: string; name: string; color: string };
}

export async function listChannels(): Promise<ChannelView[]> {
  const u = requireAuth();
  await delay(280);
  const db = getDB();
  return db.channels.map((ch) => {
    const member = db.channelMembers.find((m) => m.channelId === ch.id && m.userId === u.id);
    const msgs = db.channelMessages.filter((m) => m.channelId === ch.id);
    const last = msgs[msgs.length - 1];
    const creator = db.users.find((x) => x.id === ch.createdBy);
    return {
      channel: ch,
      members: db.channelMembers.filter((m) => m.channelId === ch.id).length,
      unread: member ? msgs.filter((m) => m.senderId !== u.id && m.at > member.lastReadAt).length : 0,
      joined: !!member,
      lastMessage: last,
      createdByUser: creator ? { id: creator.id, name: creator.name, color: creator.color } : undefined,
    };
  });
}

export async function createChannel(data: { name: string; purpose: string; color: string }): Promise<Channel> {
  const u = requireRole("doctor", "admin");
  await delay(420);
  const db = getDB();
  if (db.channels.some((c) => c.name.trim() === data.name.trim())) throw new ApiError("توجد قناة بهذا الاسم بالفعل");
  const ch: Channel = {
    id: uid("ch"), name: data.name.trim(), purpose: data.purpose.trim(), color: data.color,
    createdBy: u.id, open: false, createdAt: new Date().toISOString().slice(0, 10),
  };
  db.channels.unshift(ch);
  db.channelMembers.push({ channelId: ch.id, userId: u.id, lastReadAt: new Date().toISOString(), joinedAt: new Date().toISOString().slice(0, 10) });
  auditPush(db, u.id, u.name, "إنشاء قناة", ch.name, "info");
  persist();
  return ch;
}

export async function toggleChannelJoin(channelId: string): Promise<void> {
  const u = requireAuth();
  await delay(300);
  const db = getDB();
  const ch = db.channels.find((c) => c.id === channelId);
  if (!ch) throw new ApiError("القناة غير موجودة");
  const idx = db.channelMembers.findIndex((m) => m.channelId === channelId && m.userId === u.id);
  if (idx >= 0) {
    if (ch.createdBy === u.id) throw new ApiError("لا يمكنك مغادرة قناة أنشأتها — انقل ملكيتها أولًا");
    db.channelMembers.splice(idx, 1);
  } else {
    if (u.role === "patient" && !ch.open) throw new ApiError("هذه القناة مخصصة للطاقم الطبي");
    db.channelMembers.push({ channelId, userId: u.id, lastReadAt: new Date().toISOString(), joinedAt: new Date().toISOString().slice(0, 10) });
  }
  persist();
}

export async function listChannelMessages(channelId: string): Promise<ChannelMessage[]> {
  const u = requireAuth();
  await delay(260);
  const db = getDB();
  const member = db.channelMembers.find((m) => m.channelId === channelId && m.userId === u.id);
  if (!member) throw new ApiError("انضم للقناة لقراءة رسائلها");
  const msgs = db.channelMessages.filter((m) => m.channelId === channelId).sort((a, b) => a.at.localeCompare(b.at));
  member.lastReadAt = new Date().toISOString();
  persist();
  return msgs;
}

export async function postChannelMessage(channelId: string, text: string): Promise<ChannelMessage> {
  const u = requireAuth();
  await delay(320);
  const db = getDB();
  const member = db.channelMembers.find((m) => m.channelId === channelId && m.userId === u.id);
  if (!member) throw new ApiError("انضم للقناة قبل الكتابة");
  const msg: ChannelMessage = { id: uid("cm"), channelId, senderId: u.id, text: text.trim(), at: new Date().toISOString() };
  db.channelMessages.push(msg);
  member.lastReadAt = msg.at;
  /* notify other members */
  db.channelMembers.filter((m) => m.channelId === channelId && m.userId !== u.id).forEach((m) =>
    notifyPush(db, m.userId, "message", `رسالة في «${db.channels.find((c) => c.id === channelId)?.name}»: ${text.slice(0, 40)}${text.length > 40 ? "…" : ""}`)
  );
  persist();
  return msg;
}

/* ================= clinical cases ================= */

export async function listCases(): Promise<MedicalCase[]> {
  const u = requireAuth();
  await delay(300);
  const db = getDB();
  let list = db.cases;
  if (u.role === "patient") {
    const mine = db.patients.find((p) => p.userId === u.id)?.id;
    list = list.filter((c) => c.patientId === mine);
  }
  const rank = { critical: 0, urgent: 1, routine: 2 } as const;
  return [...list].sort((a, b) => rank[a.priority] - rank[b.priority] || b.updatedAt.localeCompare(a.updatedAt));
}

export async function createCase(data: {
  patientId: string; title: string; summary: string; priority: MedicalCase["priority"]; doctorId?: string;
}): Promise<MedicalCase> {
  const u = requireRole("doctor", "admin");
  await delay(450);
  const db = getDB();
  const p = db.patients.find((x) => x.id === data.patientId);
  if (!p) throw new ApiError("المريض غير موجود");
  const now = new Date().toISOString();
  const c: MedicalCase = {
    id: uid("cs"), patientId: data.patientId, title: data.title.trim(), summary: data.summary.trim(),
    priority: data.priority, status: "open", doctorId: data.doctorId, createdBy: u.id,
    createdAt: now, updatedAt: now,
  };
  db.cases.unshift(c);
  auditPush(db, u.id, u.name, "فتح حالة سريرية", `${p.name} — ${c.title}`, data.priority === "critical" ? "critical" : "info");
  if (c.doctorId && c.doctorId !== u.id) notifyPush(db, c.doctorId, "system", `كُلّفت بحالة جديدة: ${p.name} — ${c.title}`);
  persist();
  return c;
}

export async function setCaseStatus(id: string, status: MedicalCase["status"]): Promise<void> {
  const u = requireRole("doctor", "admin");
  await delay(350);
  const db = getDB();
  const c = db.cases.find((x) => x.id === id);
  if (!c) throw new ApiError("الحالة غير موجودة");
  c.status = status;
  c.updatedAt = new Date().toISOString();
  if (status === "resolved") c.resolvedAt = c.updatedAt;
  const p = db.patients.find((x) => x.id === c.patientId);
  auditPush(db, u.id, u.name, `تحديث حالة: ${status === "resolved" ? "إغلاق" : status === "in-progress" ? "بدء متابعة" : "إعادة فتح"}`, `${p?.name ?? ""} — ${c.title}`, "info");
  if (p?.userId) notifyPush(db, p.userId, "system", status === "resolved" ? `أُغلقت حالتك: ${c.title}` : `تُتابع حالتك: ${c.title}`);
  persist();
}

export async function assignCase(id: string, doctorId: string): Promise<void> {
  const u = requireRole("doctor", "admin");
  await delay(300);
  const db = getDB();
  const c = db.cases.find((x) => x.id === id);
  if (!c) throw new ApiError("الحالة غير موجودة");
  c.doctorId = doctorId;
  c.updatedAt = new Date().toISOString();
  const doc = db.users.find((x) => x.id === doctorId);
  auditPush(db, u.id, u.name, "تكليف طبيب بحالة", `${doc?.name ?? ""} — ${c.title}`, "info");
  notifyPush(db, doctorId, "system", `كُلّفت بحالة: ${c.title}`);
  persist();
}

/* ================= branches (multi-location) ================= */

export async function listBranches(): Promise<Branch[]> {
  requireAuth();
  await delay(220);
  return [...getDB().branches];
}

export async function createBranch(payload: { name: string; city: string; manager: string; phone: string; color: string }): Promise<Branch> {
  const u = requireRole("admin");
  await delay(450);
  const db = getDB();
  if (db.branches.some((b) => b.name.trim() === payload.name.trim())) throw new ApiError("يوجد فرع بهذا الاسم بالفعل");
  const b: Branch = { id: uid("b"), ...payload, active: true, createdAt: new Date().toISOString().slice(0, 10) };
  db.branches.push(b);
  auditPush(db, u.id, u.name, "افتتاح فرع جديد", b.name, "info");
  persist();
  return b;
}

export async function branchStats(): Promise<{ branchId: string; patients: number; doctors: number; todayAppts: number }[]> {
  requireRole("admin");
  await delay(300);
  const db = getDB();
  const t = todayISO();
  return db.branches.map((b) => ({
    branchId: b.id,
    patients: db.patients.filter((p) => p.branchId === b.id).length,
    doctors: db.users.filter((u) => u.role === "doctor" && (u.branchIds ?? []).includes(b.id)).length,
    todayAppts: db.appointments.filter((a) => a.branchId === b.id && a.date === t && a.status !== "cancelled").length,
  }));
}

export async function toggleBranch(id: string, active: boolean): Promise<void> {
  const u = requireRole("admin");
  await delay(300);
  const db = getDB();
  const b = db.branches.find((x) => x.id === id);
  if (!b) throw new ApiError("الفرع غير موجود");
  b.active = active;
  auditPush(db, u.id, u.name, active ? "تفعيل فرع" : "إيقاف فرع", b.name, "warning");
  persist();
}

/* ================= clinical AI (summaries & reports) ================= */

export async function generatePatientInsight(patientId: string): Promise<PatientInsight> {
  const u = requireAuth();
  await delay(900);
  const db = getDB();
  const p = db.patients.find((x) => x.id === patientId);
  if (!p) throw new ApiError("المريض غير موجود");
  const docName = (id: string) => db.users.find((x) => x.id === id)?.name ?? "طبيب";
  const insight = analyzePatient(
    p,
    db.records.filter((r) => r.patientId === patientId),
    db.prescriptions.filter((r) => r.patientId === patientId),
    db.vitalsLogs.filter((v) => v.patientId === patientId),
    db.healthStates.filter((h) => h.patientId === patientId).sort((a, b) => b.at.localeCompare(a.at)),
    db.appointments.filter((a) => a.patientId === patientId),
    docName
  );
  auditPush(db, u.id, u.name, "توليد ملخص ذكي", `${p.name} — ${insight.oneLiner}`, "info");
  persist();
  return insight;
}

export async function generateBranchReport(branchId: string | null): Promise<WeeklyReport> {
  const u = requireRole("doctor", "admin");
  await delay(800);
  const db = getDB();
  const branch = branchId ? db.branches.find((b) => b.id === branchId) ?? null : null;
  const patients = branch ? db.patients.filter((p) => p.branchId === branch.id) : [...db.patients];
  const pids = new Set(patients.map((p) => p.id));
  const report = weeklyReport(
    branch, patients,
    db.appointments.filter((a) => pids.has(a.patientId)),
    db.healthStates.filter((h) => pids.has(h.patientId)),
    db.cases.filter((c) => pids.has(c.patientId) && c.status !== "resolved").length
  );
  auditPush(db, u.id, u.name, "توليد تقرير أسبوعي", report.title, "info");
  persist();
  return report;
}

/* ================= billing (الفوترة الإلكترونية) ================= */

export async function listInvoices(): Promise<Invoice[]> {
  const u = requireAuth();
  await delay(280);
  const db = getDB();
  let list = db.invoices;
  if (u.role === "patient") {
    const mine = db.patients.find((p) => p.userId === u.id)?.id;
    list = list.filter((i) => i.patientId === mine);
  }
  return [...list].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
}

export async function createInvoice(payload: {
  patientId: string; branchId?: string; items: { name: string; qty: number; price: number }[];
  discount?: number; insurance?: string;
}): Promise<Invoice> {
  const u = requireRole("admin", "doctor");
  await delay(480);
  const db = getDB();
  const p = db.patients.find((x) => x.id === payload.patientId);
  if (!p) throw new ApiError("المريض غير موجود");
  const items = payload.items.map((it, i) => ({ id: `${uid("it")}_${i}`, ...it }));
  const subtotal = items.reduce((s, it) => s + it.qty * it.price, 0);
  const discount = payload.discount ?? 0;
  const vat = Math.round((subtotal - discount) * VAT_RATE * 100) / 100;
  const total = Math.round((subtotal - discount + vat) * 100) / 100;
  const num = db.invoices.length + 1;
  const inv: Invoice = {
    id: uid("inv"), number: `INV-${new Date().getFullYear()}-${String(num).padStart(4, "0")}`,
    patientId: payload.patientId, branchId: payload.branchId, items, subtotal, vat, discount, total,
    status: "issued", insurance: payload.insurance, claimStatus: "none",
    issuedAt: new Date().toISOString().slice(0, 10),
    dueAt: addDaysISO(14), createdBy: u.id,
  };
  db.invoices.unshift(inv);
  auditPush(db, u.id, u.name, "إصدار فاتورة", `${p.name} — ${inv.number} (${total} ر.س)`, "info");
  if (p.userId) notifyPush(db, p.userId, "system", `فاتورة جديدة ${inv.number} بقيمة ${total} ر.س — تستحق خلال 14 يومًا`);
  persist();
  return inv;
}

export async function setInvoiceStatus(id: string, status: Invoice["status"]): Promise<void> {
  const u = requireRole("admin", "doctor");
  await delay(320);
  const db = getDB();
  const inv = db.invoices.find((x) => x.id === id);
  if (!inv) throw new ApiError("الفاتورة غير موجودة");
  inv.status = status;
  if (status === "paid") inv.paidAt = new Date().toISOString().slice(0, 10);
  auditPush(db, u.id, u.name, `تحديث فاتورة إلى «${status}»`, inv.number, "info");
  persist();
}

export async function submitClaim(id: string): Promise<void> {
  const u = requireRole("admin", "doctor");
  await delay(420);
  const db = getDB();
  const inv = db.invoices.find((x) => x.id === id);
  if (!inv) throw new ApiError("الفاتورة غير موجودة");
  if (!inv.insurance) throw new ApiError("لا يوجد تأمين مرتبط بهذه الفاتورة");
  inv.claimStatus = "submitted";
  auditPush(db, u.id, u.name, "تقديم مطالبة تأمين", `${inv.number} — ${inv.insurance}`, "info");
  persist();
}

/* ================= referrals (التحويلات الطبية) ================= */

export async function listReferrals(): Promise<Referral[]> {
  const u = requireAuth();
  await delay(260);
  const db = getDB();
  let list = db.referrals;
  if (u.role === "doctor") {
    list = list.filter((r) => r.fromDoctorId === u.id || r.toDoctorId === u.id);
  }
  if (u.role === "patient") {
    const mine = db.patients.find((p) => p.userId === u.id)?.id;
    list = list.filter((r) => r.patientId === mine);
  }
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createReferral(payload: {
  patientId: string; toDoctorId: string; toBranchId?: string; reason: string;
  urgency: "routine" | "urgent"; notes?: string;
}): Promise<Referral> {
  const u = requireRole("doctor");
  await delay(450);
  const db = getDB();
  const p = db.patients.find((x) => x.id === payload.patientId);
  if (!p) throw new ApiError("المريض غير موجود");
  if (payload.toDoctorId === u.id) throw new ApiError("لا يمكنك التحويل إلى نفسك");
  const r: Referral = {
    id: uid("rf"), patientId: payload.patientId, fromDoctorId: u.id,
    toDoctorId: payload.toDoctorId, toBranchId: payload.toBranchId, reason: payload.reason.trim(),
    urgency: payload.urgency, notes: payload.notes, status: "pending",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  db.referrals.unshift(r);
  auditPush(db, u.id, u.name, "تحويل طبي", `${p.name} — ${payload.reason}`, payload.urgency === "urgent" ? "warning" : "info");
  notifyPush(db, payload.toDoctorId, "system", `تحويل ${payload.urgency === "urgent" ? "عاجل" : "جديد"}: ${p.name} — ${payload.reason}`);
  persist();
  return r;
}

export async function setReferralStatus(id: string, status: Referral["status"]): Promise<void> {
  const u = requireRole("doctor", "admin");
  await delay(320);
  const db = getDB();
  const r = db.referrals.find((x) => x.id === id);
  if (!r) throw new ApiError("التحويل غير موجود");
  r.status = status;
  r.respondedAt = new Date().toISOString().slice(0, 10);
  const p = db.patients.find((x) => x.id === r.patientId);
  auditPush(db, u.id, u.name, `تحديث تحويل إلى «${status}»`, `${p?.name ?? ""} — ${r.reason}`, "info");
  notifyPush(db, r.fromDoctorId, "system", `تحويلك (${r.reason}) أصبح: ${status === "accepted" ? "مقبولًا" : status === "completed" ? "مكتملًا" : "مرفوضًا"}`);
  persist();
}

/* ================= pharmacy inventory (مخزون الصيدلية) ================= */

export function stockFlag(it: InventoryItem): "ok" | "low" | "out" | "expiring" {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const daysToExpiry = Math.ceil((new Date(it.expiry).getTime() - today.getTime()) / 86400000);
  if (it.stock === 0) return "out";
  if (daysToExpiry <= 60) return "expiring";
  if (it.stock <= it.minStock) return "low";
  return "ok";
}

export async function listInventory(): Promise<InventoryItem[]> {
  requireRole("admin", "doctor");
  await delay(280);
  return [...getDB().inventory].sort((a, b) => a.stock / (a.minStock || 1) - b.stock / (b.minStock || 1));
}

export async function adjustStock(id: string, delta: number): Promise<InventoryItem> {
  const u = requireRole("admin", "doctor");
  await delay(300);
  const db = getDB();
  const it = db.inventory.find((x) => x.id === id);
  if (!it) throw new ApiError("الصنف غير موجود");
  it.stock = Math.max(0, it.stock + delta);
  it.updatedAt = new Date().toISOString().slice(0, 10);
  auditPush(db, u.id, u.name, delta >= 0 ? "إضافة مخزون" : "صرف من المخزون", `${it.name} (${delta > 0 ? "+" : ""}${delta})`, "info");
  persist();
  return { ...it };
}

export async function addInventoryItem(payload: {
  name: string; nameEn: string; category: string; stock: number; minStock: number;
  price: number; expiry: string; supplier: string; branchId?: string;
}): Promise<InventoryItem> {
  const u = requireRole("admin");
  await delay(450);
  const db = getDB();
  const it: InventoryItem = {
    id: uid("st"), ...payload, unit: "علبة",
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  db.inventory.unshift(it);
  auditPush(db, u.id, u.name, "إضافة صنف للمخزون", it.name, "info");
  persist();
  return it;
}

/** Evaluates a drug set against the knowledge base + patient allergies; every flagged check is audited */
export async function checkInteractions(drugs: string[], allergies: string[] = []): Promise<InteractionResult> {
  const u = requireAuth();
  await delay(280);
  const res = evaluateInteractions(drugs, allergies);
  const total = res.hits.length + res.allergyHits.length;
  if (total > 0) {
    const db = getDB();
    const severe = res.allergyHits.length > 0 || res.hits.some((h) => h.severity === "severe");
    auditPush(
      db, u.id, u.name, "فحص تفاعلات دوائية",
      `${drugs.filter(Boolean).join("، ")} ← ${res.hits.length} تفاعل و${res.allergyHits.length} تنبيه حساسية`,
      severe ? "critical" : "warning"
    );
    persist();
  }
  return res;
}
