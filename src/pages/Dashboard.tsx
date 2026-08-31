import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import type { Appointment, AuditEntry, MedicalRecord, Patient, Prescription, VitalsLog } from "../lib/types";
import { APPT_STATUS_META, type ApptStatus } from "../lib/types";
import { addDaysISO, cx, fmtClock, fmtDate, greeting, todayISO, timeAgo, ageOf } from "../lib/utils";
import { Avatar, Btn, Empty, PName, Reveal, StatusBadge, Tag, useCountUp, useToast } from "../components/ui";
import {
  IcCalendar, IcChat, IcCheck, IcClock, IcFile, IcHeartPulse, IcPill, IcPulse,
  IcTrend, IcUserPlus, IcUsers, IcX, IcStetho, IcAlert, IcDb, IcShieldCheck, IcTemp, IcGauge,
} from "../components/icons";
import type { StaffInfo } from "../lib/api";
import type { Route } from "../components/Layout";

/* ================= stat card ================= */

function Stat({ icon, label, value, sub, tone = "pine", delay = 0 }: {
  icon: ReactNode; label: string; value: number; sub: string; tone?: "pine" | "clay" | "honey" | "sea"; delay?: number;
}) {
  const v = useCountUp(value);
  return (
    <Reveal delay={delay}>
      <div className="card group relative overflow-hidden p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
        <span className={cx(
          "absolute -end-5 -top-5 h-24 w-24 rounded-full opacity-[0.08] transition-transform duration-500 group-hover:scale-125",
          tone === "pine" ? "bg-pine-600" : tone === "clay" ? "bg-clay-500" : tone === "honey" ? "bg-honey-500" : "bg-sea-500"
        )} />
        <div className="flex items-start justify-between">
          <span className={cx(
            "flex h-11 w-11 items-center justify-center rounded-xl",
            tone === "pine" ? "bg-pine-100 text-pine-600" : tone === "clay" ? "bg-clay-50 text-clay-600" : tone === "honey" ? "bg-honey-50 text-honey-700" : "bg-sea-50 text-sea-700"
          )}>{icon}</span>
          <span className="font-display num text-4xl font-bold text-ink">{v}</span>
        </div>
        <p className="mt-3 text-sm font-bold text-ink/80">{label}</p>
        <p className="mt-0.5 text-[11px] text-ink/45">{sub}</p>
      </div>
    </Reveal>
  );
}

/* ================= charts ================= */

function WeekBars({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex h-40 items-end gap-2.5">
      {data.map((d, i) => (
        <div key={d.label + i} className="group flex flex-1 flex-col items-center gap-1.5">
          <span className="num text-[10px] font-bold text-ink/0 transition group-hover:text-pine-700">{d.value}</span>
          <div
            className="anim-grow-bar w-full max-w-[38px] rounded-t-md bg-gradient-to-t from-pine-600 to-pine-400 transition-all duration-300 group-hover:from-pine-700 group-hover:to-pine-500"
            style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 8 : 3, animationDelay: `${i * 70}ms`, opacity: d.value === 0 ? 0.25 : 1 }}
          />
          <span className="text-[10px] font-medium text-ink/45">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

function Donut({ segments }: { segments: { value: number; color: string; label: string }[] }) {
  const total = Math.max(1, segments.reduce((s, x) => s + x.value, 0));
  const R = 40, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex items-center gap-6">
      <svg viewBox="0 0 100 100" className="h-36 w-36 -rotate-90">
        <circle cx="50" cy="50" r={R} fill="none" stroke="#e7efe9" strokeWidth="13" />
        {segments.map((s) => {
          const frac = s.value / total;
          const el = (
            <circle key={s.label} cx="50" cy="50" r={R} fill="none" stroke={s.color} strokeWidth="13"
              strokeDasharray={`${frac * C} ${C}`} strokeDashoffset={-acc * C} strokeLinecap="butt"
              className="transition-all duration-700" />
          );
          acc += frac;
          return el;
        })}
        <circle cx="50" cy="50" r="26" fill="white" />
      </svg>
      <div className="space-y-2">
        {segments.map((s) => (
          <div key={s.label} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            <span className="text-ink/60">{s.label}</span>
            <span className="num ms-auto font-bold text-ink">{s.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================= shared loader ================= */

function useClinicData() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [rxs, setRxs] = useState<Prescription[]>([]);
  const [recs, setRecs] = useState<MedicalRecord[]>([]);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [staff, setStaff] = useState<StaffInfo[]>([]);
  const [vitals, setVitals] = useState<VitalsLog[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = () => {
    Promise.all([
      api.listPatients(), api.listAppointments(), api.listPrescriptions(), api.listRecords(),
      api.listAudit().catch(() => [] as AuditEntry[]), api.listStaff(),
      api.listVitals().catch(() => [] as VitalsLog[]),
    ]).then(([p, a, r, m, au, st, vt]) => {
      setPatients(p); setAppts(a); setRxs(r); setRecs(m); setAudits(au); setStaff(st); setVitals(vt);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(reload, []);
  return { patients, appts, rxs, recs, audits, staff, vitals, loading, reload };
}

const pName = (patients: Patient[], id: string) => patients.find((p) => p.id === id)?.name ?? "—";
const docName = (users: Map<string, string>, id: string) => users.get(id) ?? "—";

/* ================= doctor ================= */

function DoctorView({ nav, patients, appts, rxs, vitals, reload }: {
  nav: (r: Route) => void; patients: Patient[]; appts: Appointment[]; rxs: Prescription[]; vitals: VitalsLog[]; reload: () => void;
}) {
  const { user } = useAuth();
  const t = todayISO();
  const mine = appts.filter((a) => a.doctorId === user!.id);
  const todayList = mine.filter((a) => a.date === t && a.status !== "cancelled").sort((a, b) => a.time.localeCompare(b.time));
  const unreadTarget = mine.filter((a) => a.status === "pending").length;

  const week = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDaysISO(i - 6);
      const value = mine.filter((a) => a.date === d && a.status === "completed").length;
      return { label: new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "short" }).format(new Date(d + "T12:00:00")), value };
    });
  }, [mine]);

  const segs = (["completed", "confirmed", "in-progress", "pending", "cancelled"] as ApptStatus[]).map((s) => ({
    label: APPT_STATUS_META[s].label,
    value: mine.filter((a) => a.status === s).length,
    color: s === "completed" ? "#9db8ab" : s === "confirmed" ? "#177a5b" : s === "in-progress" ? "#2f7fa3" : s === "pending" ? "#dfa32f" : "#e05b45",
  }));

  return (
    <div className="space-y-6">
      <Reveal>
        <div className="pattern-cross relative overflow-hidden rounded-xl bg-pine-950 p-6 text-white lg:p-8">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-pine-300">{greeting()}،</p>
              <h2 className="font-display mt-1 text-3xl font-bold">{user!.name} <span className="text-lg font-medium text-pine-300">· {user!.specialty}</span></h2>
              <p className="mt-2 flex items-center gap-2 text-xs text-pine-200/85">
                <span className="h-2 w-2 rounded-full bg-pine-400 pulse-dot" />
                لديك {todayList.length} موعدًا اليوم — {unreadTarget > 0 ? `${unreadTarget} بانتظار التأكيد` : "الجدول مؤكد بالكامل"}
              </p>
            </div>
            <div className="flex gap-2.5">
              <Btn variant="soft" onClick={() => nav({ page: "patients" })}><IcUserPlus size={16} /> مريض جديد</Btn>
              <Btn variant="dark" className="border border-pine-700" onClick={() => nav({ page: "appointments" })}><IcCalendar size={16} /> الجدول الكامل</Btn>
            </div>
          </div>
          <IcHeartPulse size={190} className="absolute -bottom-8 -start-6 z-0 text-pine-800/50" />
        </div>
      </Reveal>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<IcCalendar size={20} />} label="مواعيد اليوم" value={todayList.length} sub="في عيادتك" delay={60} />
        <Stat icon={<IcClock size={20} />} label="بانتظار التأكيد" value={unreadTarget} sub="طلبات حجز جديدة" tone="honey" delay={120} />
        <Stat icon={<IcUsers size={20} />} label="المرضى المسجلون" value={patients.length} sub="إجمالي السجلات النشطة" tone="sea" delay={180} />
        <Stat icon={<IcPill size={20} />} label="وصفات سارية" value={rxs.filter((r) => r.status === "active").length} sub="صادرة من جميع الأطباء" tone="clay" delay={240} />
      </div>

      {vitals.filter((v) => v.flagged).length > 0 && (
        <Reveal delay={100}>
          <div className="overflow-hidden rounded-xl border border-clay-500/25 bg-gradient-to-l from-clay-50 to-honey-50">
            <div className="flex items-center gap-2.5 border-b border-clay-500/15 px-5 py-3">
              <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-clay-500/15 text-clay-600">
                <IcAlert size={16} />
                <span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-clay-500 pulse-dot" />
              </span>
              <div>
                <h3 className="font-display text-sm font-bold text-clay-700">قراءات حيوية خارج النطاق</h3>
                <p className="text-[10px] text-clay-600/80">قياسات ذاتية أرسلها المرضى وتتطلب مراجعة</p>
              </div>
            </div>
            <div className="divide-y divide-clay-500/10">
              {vitals.filter((v) => v.flagged).slice(0, 3).map((v) => (
                <button key={v.id} onClick={() => nav({ page: "patient", param: v.patientId })}
                  className="flex w-full items-center gap-3 px-5 py-3 text-start transition hover:bg-white/60">
                  <Avatar name={pName(patients, v.patientId)} color="#a83c2b" size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-ink"><PName name={pName(patients, v.patientId)} /></p>
                    <p className="truncate text-[11px] text-clay-700">{v.alertText}</p>
                  </div>
                  {v.bpSys !== undefined && (
                    <span className="num rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-clay-600 shadow-sm" dir="ltr">{v.bpSys}/{v.bpDia}</span>
                  )}
                  {v.glucose !== undefined && v.bpSys === undefined && (
                    <span className="num rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-honey-700 shadow-sm" dir="ltr">{v.glucose}</span>
                  )}
                  <span className="w-16 shrink-0 text-end text-[10px] text-ink/40 num">{timeAgo(v.recordedAt)}</span>
                </button>
              ))}
            </div>
          </div>
        </Reveal>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        {/* today schedule */}
        <Reveal delay={140}>
          <div className="card h-full overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="font-display text-base font-bold">جدول اليوم</h3>
                <p className="text-[11px] text-ink/45">مرتّب حسب الوقت — الإجراءات تؤثر فورًا</p>
              </div>
              <Tag>{fmtDate(t)}</Tag>
            </div>
            <div className="divide-y divide-line/70">
              {todayList.length === 0 && <Empty icon={<IcCalendar size={26} />} title="لا مواعيد اليوم" hint="استمتع بيوم هادئ أو راجع ملفات مرضاك" />}
              {todayList.map((a, i) => (
                <div key={a.id} className="group flex items-center gap-4 px-5 py-3.5 transition hover:bg-pine-50/50" style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="w-14 text-center">
                    <p className="num font-display text-base font-bold text-pine-700">{a.time}</p>
                    <p className="text-[10px] text-ink/40">{a.type}</p>
                  </div>
                  <span className="h-9 w-px bg-line" />
                  <button onClick={() => nav({ page: "patient", param: a.patientId })} className="min-w-0 flex-1 text-start">
                    <PName name={pName(patients, a.patientId)} className="block truncate text-sm font-semibold text-ink group-hover:text-pine-700" />
                    <p className="text-[11px] text-ink/45">{a.notes ?? "بدون ملاحظات"}</p>
                  </button>
                  <StatusBadge status={a.status} />
                  <div className="flex gap-1.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    {a.status === "pending" && (
                      <button title="تأكيد" onClick={async () => { await api.setApptStatus(a.id, "confirmed"); reload(); }} className="rounded-lg bg-pine-100 p-2 text-pine-700 transition hover:bg-pine-600 hover:text-white"><IcCheck size={15} /></button>
                    )}
                    {(a.status === "confirmed" || a.status === "pending") && (
                      <button title="بدء الكشف" onClick={async () => { await api.setApptStatus(a.id, "in-progress"); reload(); }} className="rounded-lg bg-sea-50 p-2 text-sea-700 transition hover:bg-sea-500 hover:text-white"><IcStetho size={15} /></button>
                    )}
                    {a.status !== "completed" && (
                      <button title="إلغاء" onClick={async () => { await api.setApptStatus(a.id, "cancelled"); reload(); }} className="rounded-lg bg-clay-50 p-2 text-clay-600 transition hover:bg-clay-500 hover:text-white"><IcX size={15} /></button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="space-y-5">
          <Reveal delay={200}>
            <div className="card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-base font-bold">زيارات آخر ٧ أيام</h3>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-pine-600"><IcTrend size={14} /> عيادتك</span>
              </div>
              <WeekBars data={week} />
            </div>
          </Reveal>
          <Reveal delay={260}>
            <div className="card p-5">
              <h3 className="font-display mb-4 text-base font-bold">توزيع حالة المواعيد</h3>
              <Donut segments={segs} />
            </div>
          </Reveal>
        </div>
      </div>

      <Reveal delay={300}>
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h3 className="font-display text-base font-bold">أحدث المرضى</h3>
            <Btn variant="ghost" className="text-xs" onClick={() => nav({ page: "patients" })}>عرض الكل ←</Btn>
          </div>
          <div className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
            {patients.slice(0, 6).map((p) => (
              <button key={p.id} onClick={() => nav({ page: "patient", param: p.id })}
                className="flex items-center gap-3 border-b border-line/60 px-5 py-3.5 text-start transition hover:bg-pine-50/50">
                <Avatar name={p.name} color="#14654c" size={36} />
                <span className="min-w-0 flex-1">
                  <PName name={p.name} className="block truncate text-sm font-semibold" />
                  <span className="block text-[11px] text-ink/45">{ageOf(p.birthDate)} سنة · {p.city}</span>
                </span>
                {p.chronic.length > 0 && <Tag tone="clay">{p.chronic[0]}</Tag>}
              </button>
            ))}
          </div>
        </div>
      </Reveal>
    </div>
  );
}

/* ================= admin ================= */

function AdminView({ nav, patients, appts, rxs, audits, staff, reload }: {
  nav: (r: Route) => void; patients: Patient[]; appts: Appointment[]; rxs: Prescription[]; audits: AuditEntry[]; staff: StaffInfo[]; reload: () => void;
}) {
  const t = todayISO();
  const todayAll = appts.filter((a) => a.date === t && a.status !== "cancelled");
  const pending = appts.filter((a) => a.status === "pending").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const doctors = staff.filter((s) => s.role === "doctor" && s.active).length;

  const segs = (["completed", "confirmed", "in-progress", "pending", "cancelled"] as ApptStatus[]).map((s) => ({
    label: APPT_STATUS_META[s].label,
    value: appts.filter((a) => a.status === s).length,
    color: s === "completed" ? "#9db8ab" : s === "confirmed" ? "#177a5b" : s === "in-progress" ? "#2f7fa3" : s === "pending" ? "#dfa32f" : "#e05b45",
  }));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<IcUsers size={20} />} label="إجمالي المرضى" value={patients.length} sub="سجلات نشطة في القاعدة" delay={40} />
        <Stat icon={<IcCalendar size={20} />} label="مواعيد اليوم" value={todayAll.length} sub="في جميع العيادات" tone="sea" delay={100} />
        <Stat icon={<IcAlert size={20} />} label="طلبات معلقة" value={pending.length} sub="تحتاج تأكيد الاستقبال" tone="honey" delay={160} />
        <Stat icon={<IcStetho size={20} />} label="أطباء نشطون" value={doctors} sub={rxs.filter((r) => r.status === "active").length + " وصفة سارية"} tone="clay" delay={220} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Reveal delay={120}>
          <div className="card h-full overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="font-display text-base font-bold">طلبات بانتظار التأكيد</h3>
                <p className="text-[11px] text-ink/45">حجوزات المرضى تصل هنا أولًا</p>
              </div>
              <Tag tone="honey">{pending.length} طلب</Tag>
            </div>
            {pending.length === 0 ? (
              <Empty icon={<IcCheck size={26} />} title="لا طلبات معلقة" hint="كل الحجوزات مؤكدة — عمل رائع" />
            ) : (
              <div className="divide-y divide-line/70">
                {pending.slice(0, 5).map((a) => (
                  <div key={a.id} className="flex items-center gap-4 px-5 py-3.5">
                    <div className="w-20">
                      <p className="num text-sm font-bold text-ink">{a.date.slice(5).replace("-", "/")}</p>
                      <p className="num text-[11px] text-ink/45">{a.time}</p>
                    </div>
                    <span className="h-9 w-px bg-line" />
                    <div className="min-w-0 flex-1">
                      <PName name={pName(patients, a.patientId)} className="block truncate text-sm font-semibold" />
                      <p className="text-[11px] text-ink/45">{a.type}</p>
                    </div>
                    <button onClick={async () => { await api.setApptStatus(a.id, "confirmed"); reload(); }}
                      className="rounded-lg bg-pine-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-pine-700">تأكيد</button>
                    <button onClick={async () => { await api.setApptStatus(a.id, "cancelled"); reload(); }}
                      className="rounded-lg bg-clay-50 px-3 py-1.5 text-xs font-bold text-clay-600 transition hover:bg-clay-500 hover:text-white">رفض</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Reveal>

        <Reveal delay={180}>
          <div className="card p-5">
            <h3 className="font-display mb-4 text-base font-bold">حالة المواعيد — كامل العيادة</h3>
            <Donut segments={segs} />
          </div>
        </Reveal>
      </div>

      <Reveal delay={240}>
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h3 className="font-display text-base font-bold">آخر أحداث التدقيق</h3>
            <Btn variant="ghost" className="text-xs" onClick={() => nav({ page: "audit" })}>السجل الكامل ←</Btn>
          </div>
          <div className="divide-y divide-line/70">
            {audits.slice(0, 6).map((e) => (
              <div key={e.id} className="flex items-center gap-3.5 px-5 py-3">
                <span className={cx("h-2 w-2 shrink-0 rounded-full", e.severity === "critical" ? "bg-clay-500" : e.severity === "warning" ? "bg-honey-500" : "bg-pine-500")} />
                <p className="min-w-0 flex-1 truncate text-xs text-ink/70"><b className="text-ink">{e.action}:</b> {e.details}</p>
                <span className="shrink-0 text-[10px] text-ink/35 num">{timeAgo(e.at)}</span>
              </div>
            ))}
          </div>
        </div>
      </Reveal>
    </div>
  );
}

/* ================= countdown ring ================= */

function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

function fmtLeft(ms: number): string {
  if (ms <= 0) return "الآن";
  const mins = Math.floor(ms / 60000);
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d} يوم`);
  if (h > 0) parts.push(`${h} س`);
  if (d === 0) parts.push(`${m} د`);
  return parts.join(" و");
}

/* ================= patient ================= */

function PatientNextCard({ next, daysTo, nav, onChanged }: {
  next: Appointment; daysTo: number | null; nav: (r: Route) => void; onChanged: () => void;
}) {
  const { push } = useToast();
  const now = useNow(15_000);
  const target = new Date(`${next.date}T${next.time}:00`).getTime();
  const left = target - now;
  const hot = left > 0 && left <= 2 * 3600_000;
  /* ring: fraction of the final 24h elapsed */
  const frac = left <= 0 ? 1 : Math.min(1, Math.max(0.02, 1 - left / (24 * 3600_000)));
  const C = 2 * Math.PI * 44;
  const isToday = daysTo === 0;
  const canEnter = isToday && (next.status === "confirmed" || next.status === "in-progress");

  const act = async (status: "confirmed" | "cancelled", msg: string) => {
    try {
      await api.setApptStatus(next.id, status);
      push("success", msg);
      onChanged();
    } catch {
      push("error", "تعذّر التحديث");
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 p-7 text-center">
      <div className={cx("relative", hot && "anim-float")}>
        <svg viewBox="0 0 100 100" className="h-32 w-32 -rotate-90">
          <circle cx="50" cy="50" r="44" fill="none" stroke="#e3ece6" strokeWidth="7" />
          <circle cx="50" cy="50" r="44" fill="none" stroke={hot ? "#e05b45" : "#177a5b"} strokeWidth="7" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: "stroke-dashoffset 1s ease, stroke .4s" }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cx("h-2 w-2 rounded-full", hot ? "bg-clay-500 pulse-dot" : "bg-pine-500 pulse-dot")} />
          <p className={cx("num font-display mt-1 text-xl font-extrabold leading-6", hot ? "text-clay-600" : "text-pine-700")}>
            {left <= 0 ? "حان الموعد" : fmtLeft(left)}
          </p>
          <p className="text-[9px] font-bold text-ink/40">{left <= 0 ? "توجّه للعيادة" : "متبقية"}</p>
        </div>
      </div>
      <div>
        <p className="font-display text-4xl font-extrabold text-pine-800 num">{daysTo === 0 ? "اليوم" : daysTo === 1 ? "غدًا" : `بعد ${daysTo} أيام`}</p>
        <p className="mt-1 text-sm font-semibold text-ink/75">{fmtDate(next.date)} — الساعة <b className="num" dir="ltr">{next.time}</b></p>
        <p className="mt-0.5 text-xs text-ink/45">{next.type} · {next.notes ?? "احضر قبل الموعد بعشر دقائق"}</p>
      </div>
      <StatusBadge status={next.status} />
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        {canEnter && (
          <Btn variant="dark" className="bg-pine-800" onClick={() => nav({ page: "appointments", param: `video:${next.id}` })}>
            <IcHeartPulse size={15} /> ادخل الاستشارة
          </Btn>
        )}
        {next.status === "pending" && (
          <Btn onClick={() => void act("confirmed", "أكّدت حضورك — بانتظار تأكيد العيادة")}>
            <IcCheck size={15} /> تأكيد الحضور
          </Btn>
        )}
        {(next.status === "confirmed" || next.status === "pending") && (
          <Btn variant="ghost" className="text-clay-600 hover:bg-clay-50" onClick={() => void act("cancelled", "أُلغي الموعد")}>
            <IcX size={15} /> إلغاء الموعد
          </Btn>
        )}
      </div>
      {hot && <p className="anim-fade flex items-center gap-1.5 rounded-full bg-clay-50 px-3 py-1.5 text-[11px] font-bold text-clay-600"><IcAlert size={13} /> تذكير نشط: موعدك خلال أقل من ساعتين</p>}
    </div>
  );
}

function PatientView({ nav, patients, appts, rxs, recs, reload }: {
  nav: (r: Route) => void; patients: Patient[]; appts: Appointment[]; rxs: Prescription[]; recs: MedicalRecord[]; reload: () => void;
}) {
  const { user } = useAuth();
  const me = patients.find((p) => p.userId === user!.id);
  const t = todayISO();
  const mine = appts.filter((a) => a.patientId === me?.id);
  const next = mine.filter((a) => a.date >= t && a.status !== "cancelled" && a.status !== "completed").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  const myRx = rxs.filter((r) => r.patientId === me?.id && r.status === "active");
  const myRecs = recs.filter((r) => r.patientId === me?.id);
  const lastVitals = myRecs[0]?.vitals;
  const daysTo = next ? Math.max(0, Math.round((new Date(next.date + "T12:00:00").getTime() - new Date(t + "T12:00:00").getTime()) / 86400000)) : null;

  return (
    <div className="space-y-6">
      <Reveal>
        <div className="pattern-cross relative overflow-hidden rounded-xl bg-pine-950 p-6 text-white lg:p-8">
          <div className="relative z-10">
            <p className="text-sm text-pine-300">{greeting()}،</p>
            <h2 className="font-display mt-1 text-3xl font-bold">{user!.name}</h2>
            <p className="mt-2 text-xs text-pine-200/85">ملفك الصحي محدّث — آخر زيارة {myRecs[0] ? fmtDate(myRecs[0].date) : "لم تسجّل بعد"}</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Btn variant="soft" onClick={() => nav({ page: "appointments", param: "new" })}><IcCalendar size={16} /> احجز موعدًا</Btn>
              <Btn variant="dark" className="border border-pine-700" onClick={() => nav({ page: "messages" })}><IcChat size={16} /> راسل طبيبك</Btn>
            </div>
          </div>
          <IcHeartPulse size={180} className="absolute -bottom-8 -start-6 text-pine-800/50" />
        </div>
      </Reveal>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Reveal delay={100}>
          <div className="card h-full overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h3 className="font-display text-base font-bold">موعدك القادم</h3>
            </div>
            {next ? (
              <PatientNextCard next={next} daysTo={daysTo} nav={nav} onChanged={reload} />
            ) : (
              <Empty icon={<IcCalendar size={26} />} title="لا مواعيد قادمة" hint="اختر طبيبك وفترة مناسبة من الفترات المتاحة الآن"
                action={<Btn onClick={() => nav({ page: "booking" })}><IcCalendar size={16} /> احجز موعدك</Btn>} />
            )}
          </div>
        </Reveal>

        <div className="space-y-5">
          <Reveal delay={160}>
            <div className="card p-5">
              <h3 className="font-display mb-4 text-base font-bold">آخر العلامات الحيوية</h3>
              {lastVitals ? (
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { l: "الضغط", v: lastVitals.bp, u: "ملم زئبق", icon: <IcPulse size={17} /> },
                    { l: "النبض", v: String(lastVitals.hr), u: "نبضة/د", icon: <IcHeartPulse size={17} /> },
                    { l: "الحرارة", v: String(lastVitals.temp), u: "°م", icon: <IcTemp size={17} /> },
                    { l: "الوزن", v: String(lastVitals.weight), u: "كغ", icon: <IcGauge size={17} /> },
                  ].map((x) => (
                    <div key={x.l} className="rounded-xl border border-line bg-mist/50 p-3 transition hover:border-pine-200">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink/50">{x.icon}{x.l}</span>
                      <p className="num mt-1 font-display text-xl font-bold text-pine-700">{x.v} <span className="text-[10px] font-normal text-ink/40">{x.u}</span></p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-ink/40">لا قياسات مسجلة بعد</p>
              )}
            </div>
          </Reveal>
          <Reveal delay={220}>
            <div className="card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-base font-bold">وصفاتك السارية</h3>
                <Btn variant="ghost" className="text-xs" onClick={() => nav({ page: "prescriptions" })}>الكل ←</Btn>
              </div>
              {myRx.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink/40">لا وصفات سارية</p>
              ) : myRx.map((r) => (
                <div key={r.id} className="mb-2 flex items-center gap-3 rounded-lg border border-line px-3.5 py-2.5 transition hover:border-pine-200 hover:bg-pine-50/40">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-honey-50 text-honey-700"><IcPill size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-ink">{r.diagnosis}</p>
                    <p className="text-[10px] text-ink/45">{r.items.length} مستحضر · {fmtDate(r.createdAt)}</p>
                  </div>
                  <Tag tone="pine">سارية</Tag>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>

      <Reveal delay={280}>
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h3 className="font-display text-base font-bold">سجل زياراتك</h3>
            <Btn variant="ghost" className="text-xs" onClick={() => nav({ page: "profile" })}>ملفي الكامل ←</Btn>
          </div>
          <div className="divide-y divide-line/70">
            {myRecs.slice(0, 4).map((r) => (
              <div key={r.id} className="flex items-center gap-4 px-5 py-3.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pine-50 text-pine-600"><IcFile size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{r.diagnosis}</p>
                  <p className="text-[11px] text-ink/45">{r.type} · {fmtDate(r.date)}</p>
                </div>
                <Tag tone="mist">{r.vitals.bp}</Tag>
              </div>
            ))}
          </div>
        </div>
      </Reveal>
    </div>
  );
}

/* ================= root ================= */

export default function Dashboard({ nav }: { nav: (r: Route) => void }) {
  const { user } = useAuth();
  const d = useClinicData();

  if (d.loading) {
    return (
      <div className="space-y-6">
        <div className="h-40 animate-pulse rounded-xl bg-ink/[0.06]" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-ink/[0.06]" />)}
        </div>
        <div className="h-72 animate-pulse rounded-xl bg-ink/[0.06]" />
      </div>
    );
  }

  if (user!.role === "doctor") return <DoctorView nav={nav} {...d} />;
  if (user!.role === "admin") return <AdminView nav={nav} {...d} />;
  return <PatientView nav={nav} {...d} />;
}

export { docName };
export { IcShieldCheck as DashShield, IcDb as DashDb };
