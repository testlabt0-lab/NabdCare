/**
 * Nabd — live adapter: real HTTP calls to the NestJS backend (/api/v1)
 * with token rotation, Arabic error surfacing, shape mapping to the UI
 * contracts, and Socket.IO realtime for messaging.
 */
import { io, type Socket } from "socket.io-client";
import { getApiBase } from "./mode";
import type { InteractionResult } from "./interactions";
import { ApiError } from "./sim";
import type {
  User, Patient, Appointment, ApptStatus, Message, Prescription,
  MedicalRecord, AuditEntry, AppNotification, Settings, MedItem, Role,
  SlotInfo, DayAvailability, VitalsLog,
  HealthState, Channel, ChannelMessage, MedicalCase, Branch, LabOrder,
  Invoice, Referral, InventoryItem,
} from "./types";
import type { ChannelView } from "./sim";
import type { PatientInsight, WeeklyReport } from "./ai";
import type { ConversationView } from "./sim";

/* ================= tokens ================= */

const TOKENS_KEY = "nabd_tokens_v1";

interface Tokens { accessToken: string; refreshToken: string }

function getTokens(): Tokens | null {
  try {
    const raw = localStorage.getItem(TOKENS_KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}
function saveTokens(t: Tokens | null) {
  if (t) localStorage.setItem(TOKENS_KEY, JSON.stringify(t));
  else localStorage.removeItem(TOKENS_KEY);
}
export function hasTokens(): boolean {
  return !!getTokens();
}

/* ================= http core ================= */

async function rawFetch(path: string, method: string, body?: unknown, access?: string): Promise<Response> {
  const ctrl = new AbortController();
  const t = window.setTimeout(() => ctrl.abort(), 20_000);
  try {
    return await fetch(getApiBase() + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
  } finally {
    window.clearTimeout(t);
  }
}

async function http<T>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const { method = "GET", body, auth = true } = opts;
  const tokens = getTokens();

  let res: Response;
  try {
    res = await rawFetch(path, method, body, auth ? tokens?.accessToken : undefined);
  } catch {
    throw new ApiError("تعذّر الوصول إلى الخادم — تأكد من تشغيل الخلفية (cd backend && npm run start:dev)");
  }

  // one-shot refresh + retry
  if (res.status === 401 && auth && tokens?.refreshToken) {
    const rr = await rawFetch("/auth/refresh", "POST", { refreshToken: tokens.refreshToken }).catch(() => null);
    if (rr?.ok) {
      const j = (await rr.json()) as { accessToken: string; refreshToken: string };
      saveTokens({ accessToken: j.accessToken, refreshToken: j.refreshToken });
      try {
        res = await rawFetch(path, method, body, j.accessToken);
      } catch {
        throw new ApiError("تعذّر الوصول إلى الخادم");
      }
    } else {
      saveTokens(null);
      throw new ApiError("انتهت الجلسة — سجّل الدخول مجددًا");
    }
  }

  if (!res.ok) {
    let msg = "حدث خطأ في الخادم";
    try {
      const j = (await res.json()) as { message?: unknown };
      if (typeof j.message === "string") msg = j.message;
      else if (Array.isArray(j.message) && j.message.length) msg = String(j.message[0]);
    } catch {
      /* keep default */
    }
    throw new ApiError(msg);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/* ================= shape mappers (server → UI contracts) ================= */

const lc = (s: string) => s.toLowerCase();

function mapUser(u: any): User {
  return {
    id: u.id, username: u.username, passwordHash: "***", name: u.name,
    role: lc(u.role) as Role, specialty: u.specialty ?? undefined, color: u.color ?? "#14654c",
    active: !!u.active, twoFA: !!u.twoFAEnabled, patientId: u.patientId ?? u.patient?.id,
    lastLogin: u.lastLoginAt ?? undefined,
    createdAt: typeof u.createdAt === "string" ? u.createdAt.slice(0, 10) : "",
  };
}

function mapPatient(p: any): Patient {
  return {
    id: p.id, userId: p.userId ?? undefined, name: p.name, nationalId: p.nationalId ?? "",
    gender: lc(p.gender) as Patient["gender"],
    birthDate: String(p.birthDate).slice(0, 10), phone: p.phone, city: p.city,
    bloodType: p.bloodType, insurance: p.insurance,
    chronic: p.chronic ?? [], allergies: p.allergies ?? [], notes: p.notes ?? undefined,
    createdAt: String(p.createdAt).slice(0, 10),
  };
}

function mapAppt(a: any): Appointment {
  return {
    id: a.id, patientId: a.patientId, doctorId: a.doctorId,
    date: String(a.date).slice(0, 10), time: a.time, type: a.type,
    status: lc(a.status).replace("_", "-") as ApptStatus,
    notes: a.notes ?? undefined, createdAt: String(a.createdAt),
  };
}

function mapRecord(r: any): MedicalRecord {
  return {
    id: r.id, patientId: r.patientId, doctorId: r.doctorId,
    date: String(r.date).slice(0, 10), type: r.type,
    symptoms: r.symptoms ?? "", diagnosis: r.diagnosis, notes: r.notes ?? undefined,
    vitals: { bp: r.bp, hr: r.hr, temp: r.temp, weight: r.weight },
  };
}

function mapRx(r: any): Prescription {
  return {
    id: r.id, patientId: r.patientId, doctorId: r.doctorId, diagnosis: r.diagnosis,
    status: lc(r.status) as Prescription["status"], notes: r.notes ?? undefined,
    items: (r.items ?? []) as MedItem[],
    createdAt: String(r.createdAt).slice(0, 10),
  };
}

function mapMsg(m: any): Message {
  return {
    id: m.id, conversationId: m.conversationId, senderId: m.senderId,
    text: m.body ?? m.text ?? "", sentAt: m.sentAt, read: true,
  };
}

function mapAudit(a: any): AuditEntry {
  return {
    id: a.id, userId: a.userId ?? "unknown", userName: a.actorName,
    action: a.action, details: a.details ?? "", severity: lc(a.severity) as AuditEntry["severity"],
    at: a.createdAt,
  };
}

function mapNotif(n: any): AppNotification {
  return { id: n.id, userId: n.userId, kind: n.kind, text: n.text, read: !!n.read, at: n.createdAt };
}

/* ================= auth ================= */

export async function login(username: string, password: string): Promise<User> {
  const j = await http<{ accessToken: string; refreshToken: string; user: any }>("/auth/login", {
    method: "POST", body: { username, password }, auth: false,
  });
  saveTokens({ accessToken: j.accessToken, refreshToken: j.refreshToken });
  return mapUser(j.user);
}

export async function me(): Promise<User | null> {
  if (!getTokens()) return null;
  try {
    return mapUser(await http<any>("/auth/me"));
  } catch (e) {
    if (e instanceof ApiError && e.message.includes("الجلسة")) return null;
    throw e;
  }
}

export async function logout(): Promise<void> {
  try {
    await http("/auth/logout", { method: "POST" });
  } catch {
    /* best effort */
  }
  saveTokens(null);
}

/* ================= patients ================= */

export async function listPatients(): Promise<Patient[]> {
  return (await http<any[]>("/patients")).map(mapPatient);
}

export async function savePatient(data: Omit<Patient, "id" | "createdAt">, id?: string): Promise<Patient> {
  const body = {
    name: data.name, nationalId: data.nationalId || undefined,
    gender: data.gender.toUpperCase(), birthDate: data.birthDate, phone: data.phone,
    city: data.city, bloodType: data.bloodType, insurance: data.insurance,
    chronic: data.chronic, allergies: data.allergies, notes: data.notes, userId: data.userId,
  };
  const j = id
    ? await http<any>(`/patients/${id}`, { method: "PATCH", body })
    : await http<any>("/patients", { method: "POST", body });
  return mapPatient(j);
}

export async function removePatient(id: string): Promise<void> {
  await http(`/patients/${id}`, { method: "DELETE" });
}

/* ================= appointments ================= */

export async function listAppointments(): Promise<Appointment[]> {
  return (await http<any[]>("/appointments")).map(mapAppt);
}

export async function createAppointment(data: { patientId: string; doctorId: string; date: string; time: string; type: string; notes?: string }): Promise<Appointment> {
  return mapAppt(await http<any>("/appointments", { method: "POST", body: data }));
}

export async function setApptStatus(id: string, status: ApptStatus): Promise<void> {
  await http(`/appointments/${id}/status`, {
    method: "PATCH",
    body: { status: status.toUpperCase().replace("-", "_") },
  });
}

export async function completeAppointment(id: string, rec?: { symptoms: string; diagnosis: string; notes?: string; vitals: MedicalRecord["vitals"]; type: string }): Promise<void> {
  await http(`/appointments/${id}/complete`, {
    method: "POST",
    body: rec
      ? { record: { type: rec.type, symptoms: rec.symptoms, diagnosis: rec.diagnosis, notes: rec.notes, bp: rec.vitals.bp, hr: rec.vitals.hr, temp: rec.vitals.temp, weight: rec.vitals.weight } }
      : {},
  });
}

/* ================= messaging ================= */

export async function listConversations(): Promise<ConversationView[]> {
  const j = await http<any[]>("/conversations");
  return j.map((c) => ({
    id: c.id,
    participants: [c.peer?.id ?? ""],
    createdAt: c.createdAt,
    other: c.peer
      ? { id: c.peer.id, username: c.peer.username ?? "", passwordHash: "***", name: c.peer.name, role: lc(c.peer.role) as Role, specialty: c.peer.specialty ?? undefined, color: c.peer.color, active: c.peer.active, twoFA: false, createdAt: "" }
      : ({ id: "", username: "", passwordHash: "", name: "—", role: "doctor", color: "#14654c", active: true, twoFA: false, createdAt: "" } as User),
    lastMessage: c.lastMessage ? mapMsg(c.lastMessage) : undefined,
    unread: c.unread ?? 0,
  }));
}

export async function getOrCreateConversation(otherUserId: string): Promise<string> {
  const j = await http<{ id: string }>("/conversations", { method: "POST", body: { userId: otherUserId } });
  return j.id;
}

export async function listMessages(convId: string): Promise<Message[]> {
  return (await http<any[]>(`/conversations/${convId}/messages`)).map(mapMsg);
}

export async function sendMessage(convId: string, text: string): Promise<Message> {
  return mapMsg(await http<any>(`/conversations/${convId}/messages`, { method: "POST", body: { body: text } }));
}

export async function markConversationRead(): Promise<void> {
  /* the server clears unread counters on GET messages */
}

export async function simulateDoctorReply(): Promise<Message> {
  throw new ApiError("في الوضع الحي تأتي الردود من الأطباء فعليًا عبر المقبس اللحظي");
}

/* ---- availability & slots ---- */

export async function listSlots(doctorId: string, date: string): Promise<SlotInfo[]> {
  const qs = new URLSearchParams({ doctorId, date });
  return http<SlotInfo[]>(`/appointments/slots?${qs.toString()}`);
}

export async function doctorAvailability(doctorId: string, days = 10): Promise<DayAvailability[]> {
  const qs = new URLSearchParams({ doctorId, days: String(days) });
  return http<DayAvailability[]>(`/appointments/availability?${qs.toString()}`);
}

/* ---- vitals (real endpoints: GET/POST /vitals) ---- */

export async function listVitals(patientId?: string): Promise<VitalsLog[]> {
  const qs = patientId ? `?patientId=${encodeURIComponent(patientId)}` : "";
  const rows = await http<any[]>(`/vitals${qs}`);
  return rows.map((r) => ({ ...r, recordedAt: r.recordedAt as string }));
}

export async function addVital(data: {
  bpSys?: number; bpDia?: number; hr?: number; weight?: number; glucose?: number; spo2?: number; temp?: number;
  notes?: string; patientId?: string; source?: "clinic" | "self";
}): Promise<{ reading: VitalsLog; alert?: string }> {
  return http<{ reading: VitalsLog; alert?: string }>("/vitals", { method: "POST", body: data });
}

/* ---- passkeys (real WebAuthn against /auth/passkey/*) ---- */

export async function passkeySetup(username: string, password: string): Promise<{ name: string }> {
  return http<{ name: string }>("/auth/passkey/setup", { method: "POST", body: { username, password } });
}

export async function passkeyLogin(): Promise<User> {
  const r = await http<{ accessToken: string; refreshToken: string; user: User }>("/auth/passkey/login", { method: "POST" });
  saveTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken });
  return r.user;
}

/* ---- FHIR export (GET /patients/:id/fhir) ---- */

export async function exportFhir(patientId: string): Promise<Record<string, unknown>> {
  return http<Record<string, unknown>>(`/patients/${patientId}/fhir`);
}

/* ---- health states (real endpoints: GET/POST /patients/:id/health) ---- */

export async function listHealthStates(patientId?: string): Promise<HealthState[]> {
  const qs = patientId ? `?patientId=${encodeURIComponent(patientId)}` : "";
  return http<HealthState[]>(`/health-states${qs}`);
}

export async function addHealthState(data: {
  patientId: string; status: HealthState["status"]; label: string; note?: string;
}): Promise<HealthState> {
  return http<HealthState>(`/patients/${data.patientId}/health`, { method: "POST", body: data });
}

/* ---- channels (real endpoints under /channels) ---- */

export async function listChannels(): Promise<ChannelView[]> {
  return http<ChannelView[]>("/channels");
}

export async function createChannel(data: { name: string; purpose: string; color: string }): Promise<Channel> {
  return http<Channel>("/channels", { method: "POST", body: data });
}

export async function toggleChannelJoin(channelId: string): Promise<void> {
  await http<{ ok: boolean }>(`/channels/${channelId}/toggle`, { method: "POST" });
}

export async function listChannelMessages(channelId: string): Promise<ChannelMessage[]> {
  return http<ChannelMessage[]>(`/channels/${channelId}/messages`);
}

export async function postChannelMessage(channelId: string, text: string): Promise<ChannelMessage> {
  return http<ChannelMessage>(`/channels/${channelId}/messages`, { method: "POST", body: { text } });
}

/* ---- clinical cases (real endpoints under /cases) ---- */

export async function listCases(): Promise<MedicalCase[]> {
  return http<MedicalCase[]>("/cases");
}

export async function createCase(data: {
  patientId: string; title: string; summary: string; priority: MedicalCase["priority"]; doctorId?: string;
}): Promise<MedicalCase> {
  return http<MedicalCase>("/cases", { method: "POST", body: data });
}

export async function setCaseStatus(id: string, status: MedicalCase["status"]): Promise<void> {
  await http<{ ok: boolean }>(`/cases/${id}/status`, { method: "PATCH", body: { status } });
}

export async function assignCase(id: string, doctorId: string): Promise<void> {
  await http<{ ok: boolean }>(`/cases/${id}/assign`, { method: "PATCH", body: { doctorId } });
}

/* ---- branches (real endpoints under /branches) ---- */

export async function listBranches(): Promise<Branch[]> {
  return http<Branch[]>("/branches");
}

export async function createBranch(payload: { name: string; city: string; manager: string; phone: string; color: string }): Promise<Branch> {
  return http<Branch>("/branches", { method: "POST", body: payload });
}

export async function toggleBranch(id: string, active: boolean): Promise<void> {
  await http<{ ok: boolean }>(`/branches/${id}/active`, { method: "PATCH", body: { active } });
}

export async function branchStats(): Promise<{ branchId: string; patients: number; doctors: number; todayAppts: number }[]> {
  return http<{ branchId: string; patients: number; doctors: number; todayAppts: number }[]>("/branches/stats");
}

/* ---- clinical AI (real endpoints under /ai) ---- */

export async function generatePatientInsight(patientId: string): Promise<PatientInsight> {
  return http<PatientInsight>(`/ai/patients/${patientId}/insight`, { method: "POST" });
}

export async function generateBranchReport(branchId: string | null): Promise<WeeklyReport> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  return http<WeeklyReport>(`/ai/report/weekly${qs}`, { method: "POST" });
}

/* ---- laboratory (real endpoints under /labs) ---- */

export async function listLabOrders(patientId?: string): Promise<LabOrder[]> {
  const qs = patientId ? `?patientId=${encodeURIComponent(patientId)}` : "";
  return http<LabOrder[]>(`/labs${qs}`);
}

export async function createLabOrder(data: {
  patientId: string; panel: string; notes?: string;
}): Promise<LabOrder> {
  return http<LabOrder>("/labs", { method: "POST", body: data });
}

export async function collectLabOrder(id: string): Promise<void> {
  await http<{ ok: boolean }>(`/labs/${id}/collect`, { method: "POST" });
}

export async function reportLabOrder(
  id: string,
  values: Record<string, number | null>
): Promise<LabOrder> {
  return http<LabOrder>(`/labs/${id}/report`, { method: "POST", body: { values } });
}

/* ---- billing (real endpoints under /invoices) ---- */

export async function listInvoices(): Promise<Invoice[]> {
  return http<Invoice[]>("/invoices");
}

export async function createInvoice(payload: {
  patientId: string; branchId?: string; items: { name: string; qty: number; price: number }[];
  discount?: number; insurance?: string;
}): Promise<Invoice> {
  return http<Invoice>("/invoices", { method: "POST", body: payload });
}

export async function setInvoiceStatus(id: string, status: Invoice["status"]): Promise<void> {
  await http<{ ok: boolean }>(`/invoices/${id}/status`, { method: "PATCH", body: { status } });
}

export async function submitClaim(id: string): Promise<void> {
  await http<{ ok: boolean }>(`/invoices/${id}/claim`, { method: "POST" });
}

/* ---- referrals (real endpoints under /referrals) ---- */

export async function listReferrals(): Promise<Referral[]> {
  return http<Referral[]>("/referrals");
}

export async function createReferral(payload: {
  patientId: string; toDoctorId: string; toBranchId?: string; reason: string;
  urgency: "routine" | "urgent"; notes?: string;
}): Promise<Referral> {
  return http<Referral>("/referrals", { method: "POST", body: payload });
}

export async function setReferralStatus(id: string, status: Referral["status"]): Promise<void> {
  await http<{ ok: boolean }>(`/referrals/${id}/status`, { method: "PATCH", body: { status } });
}

/* ---- inventory (real endpoints under /inventory) ---- */

export async function listInventory(): Promise<InventoryItem[]> {
  return http<InventoryItem[]>("/inventory");
}

export async function adjustStock(id: string, delta: number): Promise<InventoryItem> {
  return http<InventoryItem>(`/inventory/${id}/adjust`, { method: "PATCH", body: { delta } });
}

export async function addInventoryItem(payload: {
  name: string; nameEn: string; category: string; stock: number; minStock: number;
  price: number; expiry: string; supplier: string; branchId?: string;
}): Promise<InventoryItem> {
  return http<InventoryItem>("/inventory", { method: "POST", body: payload });
}

/* ---- drug interactions (real endpoint: GET /interactions/check) ---- */

export async function checkInteractions(drugs: string[], allergies: string[] = []): Promise<InteractionResult> {
  const qs = new URLSearchParams();
  const d = drugs.map((x) => x.trim()).filter(Boolean);
  if (d.length) qs.set("drugs", d.join("|"));
  if (allergies.length) qs.set("allergies", allergies.join("|"));
  return http<InteractionResult>(`/interactions/check?${qs.toString()}`);
}

/* ================= realtime (Socket.IO) ================= */

let socket: Socket | null = null;

function ensureSocket(): Socket | null {
  const tokens = getTokens();
  if (!tokens) return null;
  if (!socket) {
    const origin = getApiBase().replace(/\/api\/v1\/?$/, "");
    socket = io(`${origin}/ws`, { auth: { token: tokens.accessToken }, transports: ["websocket", "polling"] });
  }
  return socket;
}

export function subscribeRealtime(h: {
  onMessage: (m: Message) => void;
  onTyping: (convId: string, userId: string) => void;
}): () => void {
  const s = ensureSocket();
  if (!s) return () => {};
  const onMsg = (p: any) => h.onMessage(mapMsg({ ...(p.message ?? {}), conversationId: p.conversationId }));
  const onTyping = (p: any) => h.onTyping(p.conversationId, p.userId);
  s.on("message:new", onMsg);
  s.on("message:typing", onTyping);
  return () => {
    s.off("message:new", onMsg);
    s.off("message:typing", onTyping);
  };
}

export function emitTyping(convId: string) {
  ensureSocket()?.emit("message:typing", { conversationId: convId });
}

/* ================= prescriptions / records ================= */

export async function listPrescriptions(): Promise<Prescription[]> {
  return (await http<any[]>("/prescriptions")).map(mapRx);
}

export async function createPrescription(data: { patientId: string; diagnosis: string; items: MedItem[]; notes?: string }): Promise<Prescription> {
  return mapRx(await http<any>("/prescriptions", { method: "POST", body: data }));
}

export async function setPrescriptionStatus(id: string, status: "active" | "completed"): Promise<void> {
  await http(`/prescriptions/${id}/status`, { method: "PATCH", body: { status: status.toUpperCase() } });
}

export async function listRecords(patientId?: string): Promise<MedicalRecord[]> {
  const qs = patientId ? `?patientId=${encodeURIComponent(patientId)}` : "";
  return (await http<any[]>(`/records${qs}`)).map(mapRecord);
}

export async function createRecord(data: Omit<MedicalRecord, "id" | "doctorId">): Promise<MedicalRecord> {
  return mapRecord(await http<any>("/records", {
    method: "POST",
    body: {
      patientId: data.patientId, date: data.date, type: data.type,
      symptoms: data.symptoms, diagnosis: data.diagnosis, notes: data.notes,
      bp: data.vitals.bp, hr: data.vitals.hr, temp: data.vitals.temp, weight: data.vitals.weight,
    },
  }));
}

/* ================= notifications ================= */

export async function listNotifications(): Promise<AppNotification[]> {
  return (await http<any[]>("/notifications")).map(mapNotif);
}

export async function markNotificationsRead(): Promise<void> {
  await http("/notifications/read", { method: "PATCH" });
}

/* ================= staff & admin ================= */

export async function listStaff() {
  return http<any[]>("/staff");
}

export async function listUsers(): Promise<User[]> {
  return (await http<any[]>("/admin/users")).map(mapUser);
}

export async function setUserActive(id: string, active: boolean): Promise<void> {
  await http(`/admin/users/${id}/active`, { method: "PATCH", body: { active } });
}

export async function getSettings(): Promise<Settings> {
  return http<Settings>("/admin/settings");
}

export async function saveSettings(s: Settings): Promise<void> {
  await http("/admin/settings", { method: "PATCH", body: s });
}

export async function listAudit(): Promise<AuditEntry[]> {
  return (await http<any[]>("/audit?limit=200")).map(mapAudit);
}

export async function exportData(): Promise<string> {
  const j = await http<any>("/admin/export");
  return JSON.stringify(j, null, 2);
}

export async function resetData(): Promise<void> {
  throw new ApiError("إعادة التهيئة متاحة في وضع المحاكاة فقط — الخادم الحي يُدار عبر Prisma migrate/seed");
}

export async function tableStats(): Promise<{ table: string; count: number }[]> {
  return http("/admin/stats");
}
