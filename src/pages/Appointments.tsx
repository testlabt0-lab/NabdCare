import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError, type StaffInfo } from "../lib/api";
import type { Appointment, Patient } from "../lib/types";
import { APPT_STATUS_META, APPT_TYPES, RECORD_TYPES, type ApptStatus } from "../lib/types";
import { addDaysISO, cx, dayName, fmtDate, isoDate, monthTitle, todayISO, weekDays, weekStart } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, Reveal, SkeletonRows, StatusBadge, Tag, useToast } from "../components/ui";
import { IcCalendar, IcCheck, IcChevE, IcChevS, IcClock, IcPlus, IcStetho, IcVideo, IcX, IcFile } from "../components/icons";
import TelehealthRoom from "./Telehealth";

const TIMES = Array.from({ length: 24 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "0"}`);
const STATUS_FILTERS: (ApptStatus | "all")[] = ["all", "pending", "confirmed", "in-progress", "completed", "cancelled"];

/* ================= booking modal ================= */

function BookingModal({ patients, staff, selfPatientId, presetPatient, onClose, onDone }: {
  patients: Patient[]; staff: StaffInfo[]; selfPatientId?: string; presetPatient?: string;
  onClose: () => void; onDone: () => void;
}) {
  const { user } = useAuth();
  const { push } = useToast();
  const doctors = staff.filter((s) => s.role === "doctor" && s.active);
  const [f, setF] = useState({
    patientId: presetPatient ?? selfPatientId ?? patients[0]?.id ?? "",
    doctorId: doctors[0]?.id ?? "",
    date: addDaysISO(1),
    time: "10:00",
    type: APPT_TYPES[0],
    notes: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.patientId || !f.doctorId) { setErr("اختر المريض والطبيب"); return; }
    setBusy(true); setErr("");
    try {
      await api.createAppointment(f);
      push("success", user!.role === "patient" ? "أُرسل طلب الحجز — بانتظار تأكيد الاستقبال" : "تم تأكيد الموعد وإشعار المريض");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الحجز");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {user!.role !== "patient" && (
          <div className="sm:col-span-2">
            <label className="field-label">المريض</label>
            <select className="field" value={f.patientId} onChange={(e) => setF({ ...f, patientId: e.target.value })}>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="field-label">الطبيب</label>
          <select className="field" value={f.doctorId} onChange={(e) => setF({ ...f, doctorId: e.target.value })}>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} — {d.specialty}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">نوع الزيارة</label>
          <select className="field" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {APPT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">التاريخ</label>
          <input type="date" min={todayISO()} className="field num" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </div>
        <div>
          <label className="field-label">الوقت</label>
          <select className="field num" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })}>
            {TIMES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">ملاحظات</label>
          <textarea className="field min-h-16 resize-y" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="سبب الزيارة، تجهيزات مطلوبة…" />
        </div>
      </div>
      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcCalendar size={15} /> {user!.role === "patient" ? "إرسال الطلب" : "حجز وتأكيد"}</Btn>
      </div>
    </form>
  );
}

/* ================= completion modal ================= */

function CompleteModal({ appt, initialNotes = "", onClose, onDone }: { appt: Appointment; initialNotes?: string; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [withRecord, setWithRecord] = useState(true);
  const [f, setF] = useState({ type: RECORD_TYPES[0], symptoms: "", diagnosis: "", notes: initialNotes, bp: "120/80", hr: 72, temp: 36.6, weight: 70 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    if (withRecord && !f.diagnosis.trim()) { setErr("أدخل التشخيص أو ألغِ تسجيل السجل"); return; }
    setBusy(true); setErr("");
    try {
      await api.completeAppointment(appt.id, withRecord
        ? { type: f.type, symptoms: f.symptoms, diagnosis: f.diagnosis, notes: f.notes || undefined, vitals: { bp: f.bp, hr: f.hr, temp: f.temp, weight: f.weight } }
        : undefined);
      push("success", withRecord ? "اكتمل الموعد وسُجّلت الزيارة" : "اكتمل الموعد");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الإكمال");
      setBusy(false);
    }
  };

  const num = (v: string) => Number(v) || 0;

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-mist/50 px-4 py-3 transition hover:border-pine-200">
        <input type="checkbox" checked={withRecord} onChange={(e) => setWithRecord(e.target.checked)} className="h-4 w-4 accent-pine-600" />
        <span className="flex items-center gap-2 text-sm font-bold text-ink"><IcFile size={16} className="text-pine-600" /> إرفاق سجل زيارة بالعلامات الحيوية</span>
      </label>
      {withRecord && (
        <div className="anim-fade grid gap-3.5 sm:grid-cols-2">
          <select className="field" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {RECORD_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <input className="field num" dir="ltr" style={{ textAlign: "left" }} value={f.bp} onChange={(e) => setF({ ...f, bp: e.target.value })} placeholder="الضغط 120/80" />
          <input className="field sm:col-span-2" value={f.symptoms} onChange={(e) => setF({ ...f, symptoms: e.target.value })} placeholder="الأعراض" />
          <input className="field sm:col-span-2" value={f.diagnosis} onChange={(e) => setF({ ...f, diagnosis: e.target.value })} placeholder="التشخيص *" />
          <input type="number" className="field num" value={f.hr} onChange={(e) => setF({ ...f, hr: num(e.target.value) })} placeholder="النبض" />
          <input type="number" step="0.1" className="field num" value={f.temp} onChange={(e) => setF({ ...f, temp: num(e.target.value) })} placeholder="الحرارة" />
          <input type="number" className="field num" value={f.weight} onChange={(e) => setF({ ...f, weight: num(e.target.value) })} placeholder="الوزن" />
          <input className="field" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="ملاحظات" />
        </div>
      )}
      {err && <p className="rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn loading={busy} onClick={submit}><IcCheck size={15} /> إكمال الزيارة</Btn>
      </div>
    </div>
  );
}

/* ================= page ================= */

export default function Appointments({ param, nav }: { param?: string; nav: (r: { page: "patient" | "appointments"; param?: string }) => void }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [appts, setAppts] = useState<Appointment[] | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [staff, setStaff] = useState<StaffInfo[]>([]);
  const [weekAnchor, setWeekAnchor] = useState(() => weekStart(new Date()).toISOString().slice(0, 10));
  const [statusFilter, setStatusFilter] = useState<ApptStatus | "all">("all");
  const [booking, setBooking] = useState<{ open: boolean; presetPatient?: string }>({ open: false });
  const [detail, setDetail] = useState<Appointment | null>(null);
  const [completing, setCompleting] = useState<Appointment | null>(null);
  const [completingNotes, setCompletingNotes] = useState("");
  const [video, setVideo] = useState<Appointment | null>(null);
  const [busyAct, setBusyAct] = useState(false);

  const role = user!.role;
  const selfPatientId = useMemo(() => patients.find((p) => p.userId === user!.id)?.id, [patients, user]);

  useEffect(() => {
    Promise.all([api.listAppointments(), api.listPatients(), api.listStaff()])
      .then(([a, p, s]) => { setAppts(a); setPatients(p); setStaff(s); })
      .catch(() => setAppts([]));
  }, []);

  const [videoReq, setVideoReq] = useState<string | null>(null);

  useEffect(() => {
    if (!param) return;
    if (param.startsWith("new")) {
      const preset = param.split(":")[1];
      setBooking({ open: true, presetPatient: preset });
    } else if (param.startsWith("video:")) {
      setVideoReq(param.split(":")[1]);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(param)) {
      setWeekAnchor(weekStart(new Date(param + "T12:00:00")).toISOString().slice(0, 10));
    }
  }, [param]);

  /* open the telehealth room once the schedule is loaded */
  useEffect(() => {
    if (!videoReq || !appts) return;
    const a = appts.find((x) => x.id === videoReq);
    if (a) setVideo(a);
    setVideoReq(null);
  }, [videoReq, appts]);

  const reload = () => api.listAppointments().then(setAppts).catch(() => {});

  const days = weekDays(weekAnchor);
  const t = todayISO();

  const visible = useMemo(() => {
    if (!appts) return null;
    return appts.filter((a) => {
      if (role === "doctor" && a.doctorId !== user!.id) return false;
      if (role === "patient" && a.patientId !== selfPatientId) return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      return true;
    });
  }, [appts, role, user, selfPatientId, statusFilter]);

  const byDay = (d: string) => (visible ?? []).filter((a) => a.date === d).sort((a, b) => a.time.localeCompare(b.time));

  const pNameOf = (id: string) => patients.find((p) => p.id === id)?.name ?? "مريض";
  const docOf = (id: string) => staff.find((s) => s.id === id)?.name ?? "طبيب";
  const act = async (id: string, status: ApptStatus) => {
    setBusyAct(true);
    try {
      await api.setApptStatus(id, status);
      push("success", "تم تحديث حالة الموعد");
      setDetail(null);
      void reload();
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر التحديث");
    } finally {
      setBusyAct(false);
    }
  };

  const weekTotal = days.reduce((s, d) => s + byDay(d).length, 0);

  return (
    <div className="space-y-5">
      {/* toolbar */}
      <Reveal>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-line bg-white p-1">
            <button onClick={() => setWeekAnchor(addDaysISO(-7, weekAnchor))} className="rounded-md p-2 text-ink/50 transition hover:bg-mist hover:text-ink" aria-label="الأسبوع السابق"><IcChevS size={16} /></button>
            <button onClick={() => setWeekAnchor(isoDate(weekStart(new Date())))} className="rounded-md px-3 py-1.5 text-xs font-bold text-pine-700 transition hover:bg-pine-50">اليوم</button>
            <button onClick={() => setWeekAnchor(addDaysISO(7, weekAnchor))} className="rounded-md p-2 text-ink/50 transition hover:bg-mist hover:text-ink" aria-label="الأسبوع التالي"><IcChevE size={16} /></button>
          </div>
          <div className="min-w-40">
            <p className="font-display text-lg font-bold text-ink">{monthTitle(weekAnchor)}</p>
            <p className="text-[11px] text-ink/45 num">{weekTotal} موعدًا هذا الأسبوع</p>
          </div>
          <div className="ms-auto flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((s) => (
              <button key={s} onClick={() => setStatusFilter(s)}
                className={cx("rounded-full border px-3 py-1.5 text-[11px] font-bold transition",
                  statusFilter === s ? "border-pine-600 bg-pine-600 text-white" : "border-line bg-white text-ink/50 hover:border-pine-300 hover:text-ink")}>
                {s === "all" ? "الكل" : APPT_STATUS_META[s].label}
              </button>
            ))}
          </div>
          <Btn onClick={() => setBooking({ open: true })}><IcPlus size={16} /> موعد جديد</Btn>
        </div>
      </Reveal>

      {/* week grid */}
      <Reveal delay={80}>
        {visible === null ? (
          <div className="card"><SkeletonRows n={5} /></div>
        ) : (
          <div className="no-scrollbar -mx-1 overflow-x-auto px-1 pb-2">
            <div className="grid min-w-[1080px] grid-cols-7 gap-2.5">
              {days.map((d) => {
                const isToday = d === t;
                const list = byDay(d);
                return (
                  <div key={d} className={cx("flex min-h-[340px] flex-col rounded-xl border bg-white/70 transition-colors", isToday ? "border-pine-300 shadow-[0_0_0_3px_rgba(23,122,91,0.08)]" : "border-line")}>
                    <div className={cx("rounded-t-xl border-b px-3 py-2.5 text-center", isToday ? "border-pine-200 bg-pine-50" : "border-line/70 bg-mist/50")}>
                      <p className={cx("text-[11px] font-bold", isToday ? "text-pine-700" : "text-ink/50")}>{dayName(d)}</p>
                      <p className={cx("num font-display text-lg font-bold leading-6", isToday ? "text-pine-700" : "text-ink/75")}>{Number(d.slice(8))}</p>
                      {isToday && <span className="mx-auto mt-0.5 block h-1 w-6 rounded-full bg-pine-500" />}
                    </div>
                    <div className="flex-1 space-y-2 p-2">
                      {list.length === 0 && (
                        <p className="pt-8 text-center text-[10px] text-ink/25">— لا مواعيد —</p>
                      )}
                      {list.map((a) => {
                        const meta = APPT_STATUS_META[a.status];
                        return (
                          <button key={a.id} onClick={() => setDetail(a)}
                            className={cx("group w-full rounded-lg border border-line border-s-4 bg-white p-2.5 text-start shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
                              a.status === "pending" && "border-s-honey-500",
                              a.status === "confirmed" && "border-s-pine-500",
                              a.status === "in-progress" && "border-s-sea-500",
                              a.status === "completed" && "border-s-ink/25",
                              a.status === "cancelled" && "border-s-clay-500 opacity-60")}
                          >
                            <div className="flex items-center justify-between">
                              <span className="num font-display text-sm font-bold text-ink">{a.time}</span>
                              <span className={cx("h-1.5 w-1.5 rounded-full", meta.dot)} />
                            </div>
                            <PName name={role === "patient" ? docOf(a.doctorId) : pNameOf(a.patientId)} className="mt-1 block truncate text-xs font-bold text-ink/85" />
                            <p className="truncate text-[10px] text-ink/45">{role === "admin" ? docOf(a.doctorId) + " · " : ""}{a.type}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Reveal>

      <Reveal delay={140}>
        <p className="flex items-center gap-2 text-[11px] text-ink/40">
          <IcClock size={13} /> أوقات العيادة: 08:00 – 20:00 · اضغط على أي موعد لعرض التفاصيل وتنفيذ الإجراءات
        </p>
      </Reveal>

      {/* modals */}
      {booking.open && (
        <Modal title={role === "patient" ? "طلب موعد جديد" : "حجز موعد"} subtitle={role === "patient" ? "يُرسل الطلب للاستقبال ثم يصلك إشعار بالتأكيد" : "يُتحقق من تعارض الجدول تلقائيًا"}
          onClose={() => setBooking({ open: false })} wide>
          <BookingModal patients={patients} staff={staff} selfPatientId={selfPatientId} presetPatient={booking.presetPatient}
            onClose={() => setBooking({ open: false })}
            onDone={() => { setBooking({ open: false }); void reload(); }} />
        </Modal>
      )}

      {detail && (
        <Modal title="تفاصيل الموعد" subtitle={`${fmtDate(detail.date)} — ${detail.time}`} onClose={() => setDetail(null)}>
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-mist/50 p-4">
              <div className="flex items-center gap-3">
                <Avatar name={pNameOf(detail.patientId)} color="#14654c" size={44} />
                <div className="min-w-0 flex-1">
                  <button className="block truncate text-sm font-bold text-ink hover:text-pine-700"
                    onClick={() => role !== "patient" && nav({ page: "patient", param: detail.patientId })}>
                    <PName name={pNameOf(detail.patientId)} />
                  </button>
                  <p className="text-[11px] text-ink/45">{docOf(detail.doctorId)} · {detail.type}</p>
                </div>
                <StatusBadge status={detail.status} />
              </div>
              {detail.notes && <p className="mt-3 border-t border-line/70 pt-3 text-xs leading-5 text-ink/60">{detail.notes}</p>}
            </div>

            {(detail.status === "pending" || detail.status === "confirmed" || detail.status === "in-progress") && role !== "patient" && (
              <div className="flex flex-wrap justify-end gap-2">
                {detail.status === "pending" && (
                  <Btn variant="soft" loading={busyAct} onClick={() => act(detail.id, "confirmed")}><IcCheck size={15} /> تأكيد</Btn>
                )}
                {(detail.status === "confirmed" || detail.status === "pending") && role === "doctor" && (
                  <Btn variant="outline" loading={busyAct} onClick={() => act(detail.id, "in-progress")}><IcStetho size={15} /> بدء الكشف</Btn>
                )}
                {(detail.status === "confirmed" || detail.status === "in-progress") && role === "doctor" && (
                  <Btn variant="dark" onClick={() => { setVideo(detail); setDetail(null); }}><IcVideo size={15} /> مكالمة فيديو</Btn>
                )}
                {role === "doctor" && (
                  <Btn onClick={() => { setCompletingNotes(""); setCompleting(detail); setDetail(null); }}><IcFile size={15} /> إكمال الزيارة</Btn>
                )}
                <Btn variant="danger" loading={busyAct} onClick={() => act(detail.id, "cancelled")}><IcX size={15} /> إلغاء</Btn>
              </div>
            )}
            {(detail.status === "confirmed" || detail.status === "in-progress") && role === "patient" && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-pine-700">الموعد مؤكد — يمكنك الانضمام للاستشارة عن بُعد</p>
                <Btn variant="dark" onClick={() => { setVideo(detail); setDetail(null); }}><IcVideo size={15} /> انضم للمكالمة</Btn>
              </div>
            )}
            {role === "patient" && detail.status === "pending" && (
              <p className="rounded-lg bg-honey-50 px-3.5 py-2.5 text-xs font-semibold text-honey-700">طلبك قيد مراجعة الاستقبال — سيصلك إشعار فور التأكيد</p>
            )}
          </div>
        </Modal>
      )}

      {completing && (
        <Modal title="إكمال الزيارة" subtitle={pNameOf(completing.patientId)} onClose={() => setCompleting(null)} wide>
          <CompleteModal appt={completing} initialNotes={completingNotes} onClose={() => setCompleting(null)}
            onDone={() => { setCompleting(null); setCompletingNotes(""); void reload(); }} />
        </Modal>
      )}

      {video && (() => {
        const pt = patients.find((p) => p.id === video.patientId);
        const isDoctor = role === "doctor";
        return (
          <TelehealthRoom
            selfName={user!.name}
            selfColor={user!.color}
            selfTitle={isDoctor ? "طبيب" : "مريض"}
            peer={
              isDoctor
                ? { name: pNameOf(video.patientId), color: pt?.gender === "female" ? "#a83c5b" : "#14654c", title: "مريض" }
                : { name: docOf(video.doctorId), color: "#2f7fa3", title: "طبيب" }
            }
            isDoctor={isDoctor}
            onClose={() => setVideo(null)}
            onEnd={(notesText, secs) => {
              setVideo(null);
              const dur = secs >= 60 ? `${Math.round(secs / 60)} دقيقة` : `${secs} ثانية`;
              if (isDoctor && video.status !== "completed" && video.status !== "cancelled") {
                setCompletingNotes(`استشارة عن بُعد (${dur})${notesText ? " — " + notesText : ""}`);
                setCompleting(video);
              } else {
                push("success", "انتهت المكالمة");
              }
            }}
          />
        );
      })()}

      {visible && visible.length === 0 && statusFilter === "all" && (
        <div className="card">
          <Empty icon={<IcCalendar size={26} />} title="لا مواعيد في هذا الأسبوع"
            hint={role === "patient" ? "احجز موعدك القادم الآن" : "حرّك الأسبوع أو أضف موعدًا جديدًا"}
            action={<Btn onClick={() => setBooking({ open: true })}><IcPlus size={16} /> موعد جديد</Btn>} />
        </div>
      )}
    </div>
  );
}


