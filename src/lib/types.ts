export type Role = "doctor" | "patient" | "admin";

export interface Branch {
  id: string;
  name: string;
  city: string;
  manager: string;
  phone: string;
  color: string;
  active: boolean;
  createdAt: string;
}

export interface User {
  id: string;
  username: string;
  passwordHash: string;
  name: string;
  role: Role;
  specialty?: string;
  color: string;
  active: boolean;
  twoFA: boolean;
  patientId?: string;
  lastLogin?: string;
  createdAt: string;
  passkeys?: { id: string; createdAt: string }[];
  branchIds?: string[]; // doctors/admins: branches they serve; empty = all
}

export interface Patient {
  id: string;
  userId?: string;
  name: string;
  nationalId: string;
  gender: "male" | "female";
  birthDate: string; // ISO
  phone: string;
  city: string;
  bloodType: string;
  insurance: string;
  chronic: string[];
  allergies: string[];
  notes?: string;
  branchId?: string;
  createdAt: string;
}

export type ApptStatus = "pending" | "confirmed" | "in-progress" | "completed" | "cancelled";

export interface Appointment {
  id: string;
  patientId: string;
  doctorId: string;
  date: string; // ISO yyyy-mm-dd
  time: string; // HH:mm
  type: string;
  status: ApptStatus;
  notes?: string;
  branchId?: string;
  createdAt: string;
  reminded?: { h24?: boolean; h2?: boolean };
}

export interface Conversation {
  id: string;
  participants: string[]; // user ids
  createdAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  sentAt: string;
  read: boolean;
}

export interface MedItem {
  name: string;
  dose: string;
  frequency: string;
  duration: string;
}

export interface Prescription {
  id: string;
  patientId: string;
  doctorId: string;
  diagnosis: string;
  items: MedItem[];
  notes?: string;
  status: "active" | "completed";
  createdAt: string;
}

export interface Vitals {
  bp: string;
  hr: number;
  temp: number;
  weight: number;
}

export interface MedicalRecord {
  id: string;
  patientId: string;
  doctorId: string;
  date: string; // ISO
  type: string;
  symptoms: string;
  diagnosis: string;
  vitals: Vitals;
  notes?: string;
}

export interface VitalsLog {
  id: string;
  patientId: string;
  source: "clinic" | "self";
  recordedAt: string; // ISO datetime
  bpSys?: number;
  bpDia?: number;
  hr?: number;
  temp?: number;
  weight?: number;
  glucose?: number;
  spo2?: number;
  notes?: string;
  flagged?: boolean;
  alertText?: string;
}

export interface SlotInfo {
  time: string; // HH:mm
  status: "open" | "booked" | "past" | "break" | "closed";
}

export interface DayAvailability {
  date: string;
  open: number;
  total: number;
  firstOpen?: string;
  closed: boolean;
}

export type AuditSeverity = "info" | "warning" | "critical";

export interface AuditEntry {
  id: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  severity: AuditSeverity;
  at: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  kind: "appointment" | "message" | "rx" | "system";
  text: string;
  at: string;
  read: boolean;
  action?: { type: "appt"; appointmentId: string };
}

export interface Settings {
  sessionTimeoutMin: number;
  require2FA: boolean;
  strongPassword: boolean;
  autoLock: boolean;
}

/* ================= health states (الأحوال الصحية) ================= */

export type HealthStatus = "stable" | "improving" | "deteriorating" | "critical";

export interface HealthState {
  id: string;
  patientId: string;
  status: HealthStatus;
  label: string; // short clinical label, e.g. "ضغط منضبط على العلاج"
  note?: string;
  byUserId: string; // clinician who recorded it
  at: string; // ISO datetime
}

/* ================= channels (قنوات الفريق) ================= */

export interface Channel {
  id: string;
  name: string;
  purpose: string;
  color: string;
  createdBy: string;
  open: boolean; // patients may self-join open channels
  createdAt: string;
}

export interface ChannelMember {
  channelId: string;
  userId: string;
  lastReadAt: string;
  joinedAt: string;
}

export interface ChannelMessage {
  id: string;
  channelId: string;
  senderId: string;
  text: string;
  at: string;
}

/* ================= clinical cases (الحالات) ================= */

export type CasePriority = "routine" | "urgent" | "critical";
export type CaseStatus = "open" | "in-progress" | "resolved";

export interface MedicalCase {
  id: string;
  patientId: string;
  title: string;
  summary: string;
  priority: CasePriority;
  status: CaseStatus;
  doctorId?: string; // assigned doctor
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

/* ================= laboratory results (نتائج المختبر) ================= */

export type LabStatus = "ordered" | "collected" | "reported";
export type LabFlag = "normal" | "high" | "low" | "critical";

export interface LabAnalyte {
  id: string;
  name: string; // arabic
  nameEn: string;
  value: number | null; // null = not yet resulted
  unit: string;
  refLow: number | null;
  refHigh: number | null;
  flag: LabFlag;
}

export interface LabOrder {
  id: string;
  patientId: string;
  doctorId: string;
  panel: string; // e.g. "صورة الدم الكاملة (CBC)"
  panelEn: string;
  status: LabStatus;
  notes?: string;
  orderedAt: string; // ISO
  reportedAt?: string;
  analytes: LabAnalyte[];
}

export interface DB {
  users: User[];
  patients: Patient[];
  appointments: Appointment[];
  conversations: Conversation[];
  messages: Message[];
  prescriptions: Prescription[];
  records: MedicalRecord[];
  audit: AuditEntry[];
  notifications: AppNotification[];
  settings: Settings;
  vitalsLogs: VitalsLog[];
  healthStates: HealthState[];
  channels: Channel[];
  channelMembers: ChannelMember[];
  channelMessages: ChannelMessage[];
  cases: MedicalCase[];
  branches: Branch[];
  labOrders: LabOrder[];
  invoices: Invoice[];
  referrals: Referral[];
  inventory: InventoryItem[];
}

/* ================= billing (الفوترة الإلكترونية) ================= */

export type InvoiceStatus = "draft" | "issued" | "partial" | "paid" | "overdue" | "cancelled";
export type ClaimStatus = "none" | "submitted" | "approved" | "rejected";

export interface InvoiceItem {
  id: string;
  name: string;
  qty: number;
  price: number;
}

export interface Invoice {
  id: string;
  number: string; // e.g. INV-2026-0012
  patientId: string;
  branchId?: string;
  items: InvoiceItem[];
  subtotal: number;
  vat: number; // 15%
  discount: number;
  total: number;
  status: InvoiceStatus;
  insurance?: string;
  claimStatus: ClaimStatus;
  issuedAt: string;
  dueAt: string;
  paidAt?: string;
  createdBy: string;
}

export const INVOICE_STATUS_META: Record<InvoiceStatus, { label: string; tone: "pine" | "honey" | "clay" | "sea" | "mist" }> = {
  draft: { label: "مسودة", tone: "mist" },
  issued: { label: "صادرة", tone: "sea" },
  partial: { label: "سداد جزئي", tone: "honey" },
  paid: { label: "مسددة", tone: "pine" },
  overdue: { label: "متأخرة", tone: "clay" },
  cancelled: { label: "ملغاة", tone: "mist" },
};

export const VAT_RATE = 0.15;

/* ================= referrals (التحويلات الطبية) ================= */

export type ReferralStatus = "pending" | "accepted" | "completed" | "declined";

export interface Referral {
  id: string;
  patientId: string;
  fromDoctorId: string;
  toDoctorId: string;
  toBranchId?: string;
  reason: string;
  urgency: "routine" | "urgent";
  notes?: string;
  status: ReferralStatus;
  createdAt: string;
  respondedAt?: string;
}

export const REFERRAL_STATUS_META: Record<ReferralStatus, { label: string; tone: "pine" | "honey" | "clay" | "sea" | "mist" }> = {
  pending: { label: "بانتظار القبول", tone: "honey" },
  accepted: { label: "مقبولة", tone: "sea" },
  completed: { label: "مكتملة", tone: "pine" },
  declined: { label: "مرفوضة", tone: "clay" },
};

/* ================= pharmacy inventory (مخزون الصيدلية) ================= */

export interface InventoryItem {
  id: string;
  name: string;
  nameEn: string;
  category: string;
  stock: number;
  minStock: number;
  unit: string;
  price: number;
  expiry: string; // ISO date
  supplier: string;
  branchId?: string;
  updatedAt: string;
}

export type StockFlag = "ok" | "low" | "out" | "expiring";

export const INVENTORY_CATEGORIES = [
  "أدوية قلب وضغط", "أدوية سكري", "مضادات حيوية", "مسكنات", "فيتامينات ومكملات",
  "أدوية تنفسية", "أدوية جهاز هضمي", "مستلزمات طبية",
];

export const SUPPLIERS = ["سبينيس فارما", "الدواء المتحدة", "مخازن الصحة", "النهدي الطبية", "بووتس السعودية"];

export interface Session {
  token: string;
  userId: string;
  expiresAt: number;
}

/* ---------- constants ---------- */

export const SPECIALTIES = ["أمراض القلب", "طب الأطفال", "الباطنة العامة", "طب الأسرة", "النساء والولادة"];

export const APPT_TYPES = ["كشف أول مرة", "متابعة دورية", "استشارة", "فحص شامل", "تطعيمات", "مراجعة نتائج"];

export const APPT_STATUS_META: Record<ApptStatus, { label: string; cls: string; dot: string }> = {
  pending: { label: "بانتظار التأكيد", cls: "bg-honey-50 text-honey-700 border-honey-400/40", dot: "bg-honey-500" },
  confirmed: { label: "مؤكد", cls: "bg-pine-50 text-pine-700 border-pine-200", dot: "bg-pine-500" },
  "in-progress": { label: "قيد الكشف", cls: "bg-sea-50 text-sea-700 border-sea-500/30", dot: "bg-sea-500" },
  completed: { label: "مكتمل", cls: "bg-mist text-ink/55 border-line", dot: "bg-ink/30" },
  cancelled: { label: "ملغي", cls: "bg-clay-50 text-clay-700 border-clay-500/25", dot: "bg-clay-500" },
};

export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export const CITIES = ["الرياض", "جدة", "الدمام", "مكة المكرمة", "المدينة المنورة", "الخبر", "تبوك", "أبها", "بريدة", "حائل"];

export const INSURANCES = ["تأمين صحي — فئة أ", "تأمين صحي — فئة ب", "وزارة الصحة", "خاص (بدون تأمين)"];

export const RECORD_TYPES = ["كشف عام", "متابعة ضغط", "متابعة سكري", "فحص قلب", "تطعيم", "تحاليل مخبرية", "أشعة"];
