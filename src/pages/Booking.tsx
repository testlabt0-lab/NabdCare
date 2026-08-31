import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError, type StaffInfo } from "../lib/api";
import { APPT_TYPES } from "../lib/types";
import type { Appointment, DayAvailability, SlotInfo } from "../lib/types";
import { addDaysISO, cx, fmtDate, todayISO } from "../lib/utils";
import { Avatar, Btn, PName, Reveal, Tag, useToast } from "../components/ui";
import { IcAlert, IcCalendar, IcCheck, IcCheckCircle, IcChevD, IcChevE, IcChevS, IcClock, IcHeartPulse, IcPulse, IcStetho } from "../components/icons";

const dayShort = (iso: string) =>
  new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "short" }).format(new Date(iso + "T12:00:00"));

/* symptom triage knowledge — rule-based urgency + specialty routing */
const SYMPTOMS = [
  { k: "chest", l: "ألم أو ضغط في الصدر", w: 3, spec: "أمراض القلب" },
  { k: "breath", l: "ضيق تنفس", w: 3, spec: "أمراض القلب" },
  { k: "dizzy", l: "دوخة أو إغماء", w: 2, spec: "أمراض القلب" },
  { k: "fever", l: "حمّى مرتفعة", w: 2, spec: "الباطنة العامة" },
  { k: "head", l: "صداع شديد", w: 2, spec: "الباطنة العامة" },
  { k: "abd", l: "ألم بطني", w: 2, spec: "الباطنة العامة" },
  { k: "child", l: "أعراض عند طفل", w: 2, spec: "طب الأطفال" },
  { k: "cough", l: "سعال مستمر", w: 1, spec: "الباطنة العامة" },
  { k: "rash", l: "طفح جلدي", w: 1, spec: "طب الأسرة" },
  { k: "fatigue", l: "إرهاق عام", w: 1, spec: "طب الأسرة" },
] as const;

/* ================= slot chip ================= */

function SlotChip({ s, selected, onPick }: { s: SlotInfo; selected: boolean; onPick: (t: string) => void }) {
  if (s.status === "break") {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed border-line bg-mist/40 px-2 py-2.5 text-[10px] font-bold text-ink/30">
        استراحة
      </div>
    );
  }
  const open = s.status === "open";
  return (
    <button
      disabled={!open}
      onClick={() => onPick(s.time)}
      className={cx(
        "num relative rounded-lg border px-2 py-2.5 text-xs font-bold transition-all duration-150",
        open && !selected && "border-pine-200 bg-white text-pine-700 shadow-sm hover:-translate-y-0.5 hover:border-pine-400 hover:shadow-md",
        open && selected && "anim-pop border-pine-600 bg-pine-600 text-white shadow-lg shadow-pine-600/25",
        s.status === "booked" && "cursor-not-allowed border-line bg-mist/70 text-ink/25 line-through",
        s.status === "past" && "cursor-not-allowed border-line/60 bg-transparent text-ink/20",
        s.status === "closed" && "cursor-not-allowed border-line/60 bg-mist/30 text-ink/20"
      )}
    >
      {s.time}
      {open && !selected && <span className="absolute -end-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-pine-400 pulse-dot" />}
      {open && selected && <IcCheck size={12} className="absolute -end-1 -top-1 rounded-full bg-white p-0.5 text-pine-600" />}
    </button>
  );
}

/* ================= page ================= */

export default function Booking({ nav }: { nav: (r: { page: "appointments" }) => void }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [doctors, setDoctors] = useState<StaffInfo[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [availByDoc, setAvailByDoc] = useState<Record<string, DayAvailability[]>>({});
  const [dateIdx, setDateIdx] = useState(0);
  const [slots, setSlots] = useState<SlotInfo[] | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [type, setType] = useState(APPT_TYPES[1]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Appointment | null>(null);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [noFile, setNoFile] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const [sx, setSx] = useState<string[]>([]);
  const [triageOpen, setTriageOpen] = useState(false);

  /* live triage: urgency level + recommended specialty */
  const triage = useMemo(() => {
    const sel = SYMPTOMS.filter((s) => sx.includes(s.k));
    if (sel.length === 0) return null;
    const score = sel.reduce((a, s) => a + s.w, 0);
    const top = [...sel].sort((a, b) => b.w - a.w)[0];
    const level =
      score >= 6
        ? { label: "زيارة عاجلة", cls: "border-clay-500/30 bg-clay-50 text-clay-700", hint: "إن اشتد الألم أو ضاق التنفس فتوجّه للطوارئ فورًا — لا تنتظر موعدًا." }
        : score >= 3
        ? { label: "خلال 48 ساعة", cls: "border-honey-500/40 bg-honey-50 text-honey-700", hint: "احجز أقرب فترة متاحة لدى التخصص الموصى به." }
        : { label: "روتينية هذا الأسبوع", cls: "border-pine-200 bg-pine-50 text-pine-700", hint: "اختر أي فترة تناسب جدولك." };
    return { level, spec: top.spec, score };
  }, [sx]);

  const applyTriage = () => {
    if (!triage) return;
    const doc = doctors.find((d) => d.specialty === triage.spec);
    if (doc) setDoctorId(doc.id);
    setType(triage.score >= 3 ? "كشف أول مرة" : "متابعة دورية");
    push("success", `طُبّقت التوصية: ${triage.spec}`);
  };

  const t = todayISO();

  useEffect(() => {
    const iv = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(iv);
  }, []);

  /* boot: doctors + own file */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [staff, patients] = await Promise.all([api.listStaff(), api.listPatients()]);
        if (!alive) return;
        const docs = staff.filter((s) => s.role === "doctor" && s.active);
        setDoctors(docs);
        const me = patients.find((p) => p.userId === user!.id);
        if (!me) { setNoFile(true); return; }
        setSelfId(me.id);
        if (docs[0]) setDoctorId(docs[0].id);
        // preload availability for the doctor rail
        const entries = await Promise.all(docs.map(async (d) => [d.id, await api.doctorAvailability(d.id, 10)] as const));
        if (alive) setAvailByDoc(Object.fromEntries(entries));
      } catch {
        /* surface via empty state */
      }
    })();
    return () => { alive = false; };
  }, [user]);

  /* when doctor changes: refresh the 10-day strip and pick first open day */
  useEffect(() => {
    if (!doctorId) return;
    let alive = true;
    (async () => {
      const days = availByDoc[doctorId] ?? (await api.doctorAvailability(doctorId, 10));
      if (!alive) return;
      setAvailByDoc((m) => ({ ...m, [doctorId]: days }));
      const firstOpen = days.findIndex((d) => !d.closed && d.open > 0);
      setDateIdx(firstOpen === -1 ? 0 : firstOpen);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId]);

  /* slots for the selected day */
  const days = availByDoc[doctorId] ?? [];
  const selectedDate = days[dateIdx]?.date;
  useEffect(() => {
    if (!doctorId || !selectedDate) { setSlots(null); return; }
    let alive = true;
    setSlots(null);
    setTime(null);
    api.listSlots(doctorId, selectedDate).then((s) => alive && setSlots(s)).catch(() => alive && setSlots([]));
    return () => { alive = false; };
  }, [doctorId, selectedDate]);

  const doc = doctors.find((d) => d.id === doctorId);
  const morning = useMemo(() => (slots ?? []).filter((s) => s.time < "13:00"), [slots]);
  const afternoon = useMemo(() => (slots ?? []).filter((s) => s.time >= "13:30"), [slots]);
  const openCount = (slots ?? []).filter((s) => s.status === "open").length;

  const hhmm = clock.toTimeString().slice(0, 8);
  const clinicOpen = clock.getHours() >= 8 && clock.getHours() < 20 && clock.getDay() !== 5;

  const earliestFor = (d: StaffInfo) => {
    const arr = availByDoc[d.id];
    if (!arr) return null;
    const todayAv = arr[0];
    if (todayAv && !todayAv.closed && todayAv.firstOpen) return { label: `اليوم ${todayAv.firstOpen}`, hot: true };
    const next = arr.find((x) => !x.closed && x.open > 0);
    return next ? { label: next.date === addDaysISO(1) ? `غدًا ${next.firstOpen}` : fmtDate(next.date), hot: false } : null;
  };

  const submit = async () => {
    if (!selfId || !doctorId || !selectedDate || !time) return;
    setBusy(true);
    try {
      const appt = await api.createAppointment({ patientId: selfId, doctorId, date: selectedDate, time, type, notes: notes || undefined });
      setDone(appt);
      push("success", "أُرسل طلب الحجز — سيصلك إشعار عند التأكيد");
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر الحجز — جرّب فترة أخرى");
    } finally {
      setBusy(false);
    }
  };

  /* ---------- success state ---------- */
  if (done) {
    return (
      <div className="mx-auto max-w-xl">
        <Reveal>
          <div className="card pattern-cross overflow-hidden text-center">
            <div className="bg-pine-900 px-6 py-10 text-pine-100">
              <span className="anim-pop mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-pine-700 ring-8 ring-pine-800">
                <IcCheckCircle size={40} className="text-pine-200" />
              </span>
              <h2 className="font-display mt-5 text-2xl font-bold text-white">وصل طلبك بنجاح</h2>
              <p className="mt-1.5 text-sm text-pine-200/90">سيراجعه فريق الاستقبال ويؤكده — تتابع حالته من صفحة مواعيدي</p>
            </div>
            <div className="space-y-3 px-6 py-6 text-start">
              {[
                ["الطبيب", doc?.name ?? ""],
                ["التاريخ", fmtDate(done.date) + " — " + done.time],
                ["نوع الزيارة", done.type],
                ["الحالة", "بانتظار التأكيد"],
              ].map(([l, v]) => (
                <div key={l} className="flex items-center justify-between border-b border-line/60 pb-2.5">
                  <span className="text-xs font-semibold text-ink/45">{l}</span>
                  <span className="text-sm font-bold text-ink">{v}</span>
                </div>
              ))}
              <div className="flex justify-center gap-2 pt-2">
                <Btn variant="ghost" onClick={() => { setDone(null); setTime(null); }}>حجز موعد آخر</Btn>
                <Btn onClick={() => nav({ page: "appointments" })}><IcCalendar size={15} /> مواعيدي</Btn>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    );
  }

  if (noFile) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <IcAlert size={30} className="mx-auto text-honey-500" />
        <h2 className="font-display mt-3 text-lg font-bold">لا يوجد ملف مريض مرتبط بحسابك</h2>
        <p className="mt-1 text-xs leading-6 text-ink/55">اطلب من الاستقبال ربط حسابك بملفك الطبي لتتمكن من الحجز الذاتي.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-24 lg:pb-4">
      {/* live header */}
      <Reveal>
        <div className="card pattern-cross flex flex-wrap items-center gap-4 overflow-hidden p-5">
          <span className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-pine-900 text-pine-300">
            <IcPulse size={24} />
            <span className={cx("absolute -bottom-1 -end-1 h-3.5 w-3.5 rounded-full border-2 border-white", clinicOpen ? "bg-pine-400 pulse-dot" : "bg-clay-500")} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold text-ink">احجز موعدك القادم</h2>
            <p className="text-xs text-ink/50">فترات حقيقية من جدول العيادة — المحجوز يظهر مشطوبًا فورًا</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-end">
              <p className="num font-display text-2xl font-bold leading-6 text-pine-800" dir="ltr">{hhmm}</p>
              <p className={cx("text-[10px] font-bold", clinicOpen ? "text-pine-600" : "text-clay-600")}>{clinicOpen ? "العيادة مفتوحة الآن" : "العيادة مغلقة الآن"}</p>
            </div>
            <div className="hidden items-center gap-1.5 sm:flex">
              {["الطبيب", "اليوم", "الفترة"].map((s, i) => {
                const step = !doctorId ? 0 : !selectedDate ? 1 : time ? 3 : 2;
                const active = i <= step;
                return (
                  <span key={s} className={cx("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold transition-all",
                    active ? "bg-pine-900 text-pine-100" : "bg-mist text-ink/35")}>
                    <span className="num">{["١", "٢", "٣"][i]}</span> {s}
                    {i < 2 && <IcChevS size={11} className="rotate-180 opacity-60" />}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </Reveal>

      {/* symptom triage */}
      <Reveal delay={40}>
        <div className="card overflow-hidden">
          <button onClick={() => setTriageOpen((v) => !v)}
            className="flex w-full items-center gap-3 px-5 py-3.5 text-start transition hover:bg-pine-50/40">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sea-50 text-sea-700"><IcHeartPulse size={18} /></span>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-sm font-bold text-ink">لا تعرف أي موعد تحتاج؟ افرز أعراضك</h3>
              <p className="text-[11px] text-ink/45">إرشاد فوري لدرجة الإلحاح والتخصص المناسب — {sx.length > 0 ? `${sx.length} عرض محدد` : "اختياري"}</p>
            </div>
            <IcChevD size={16} className={cx("shrink-0 text-ink/35 transition-transform duration-200", triageOpen && "rotate-180 text-pine-600")} />
          </button>
          {triageOpen && (
            <div className="anim-fade border-t border-line px-5 py-4">
              <div className="flex flex-wrap gap-2">
                {SYMPTOMS.map((s) => {
                  const on = sx.includes(s.k);
                  return (
                    <button key={s.k} onClick={() => setSx((a) => (on ? a.filter((x) => x !== s.k) : [...a, s.k]))}
                      className={cx("rounded-full border px-3.5 py-2 text-xs font-bold transition-all duration-150",
                        on ? "anim-pop border-pine-600 bg-pine-600 text-white shadow-md shadow-pine-600/20"
                          : "border-line bg-white text-ink/60 hover:-translate-y-0.5 hover:border-pine-300 hover:text-pine-700")}>
                      {s.l}
                    </button>
                  );
                })}
              </div>
              {triage && (
                <div className={cx("anim-scale mt-4 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3.5", triage.level.cls)}>
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <IcAlert size={17} /> درجة الإلحاح: {triage.level.label}
                  </span>
                  <span className="hidden h-4 w-px bg-current opacity-25 sm:block" />
                  <p className="min-w-0 flex-1 text-xs leading-5">{triage.level.hint} <b>التخصص المقترح: {triage.spec}</b></p>
                  <div className="flex gap-2">
                    <Btn variant="ghost" className="px-3 py-1.5 text-[11px]" onClick={() => setSx([])}>مسح</Btn>
                    <Btn variant="dark" className="px-3 py-1.5 text-[11px]" onClick={applyTriage}><IcCheck size={13} /> تطبيق التوصية</Btn>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Reveal>

      <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <div className="min-w-0 space-y-5">
          {/* doctor rail */}
          <Reveal delay={60}>
            <div>
              <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold text-ink/50"><IcStetho size={15} className="text-pine-600" /> اختر الطبيب</h3>
              <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
                {doctors.map((d) => {
                  const todayAv = availByDoc[d.id]?.[0];
                  const booked = todayAv ? todayAv.total - todayAv.open : 0;
                  const pct = todayAv ? Math.round((booked / todayAv.total) * 100) : 0;
                  const earliest = earliestFor(d);
                  const sel = d.id === doctorId;
                  return (
                    <button key={d.id} onClick={() => setDoctorId(d.id)}
                      className={cx("group w-60 shrink-0 rounded-xl border bg-white p-4 text-start transition-all duration-200",
                        sel ? "border-pine-500 shadow-lg shadow-pine-500/10 ring-2 ring-pine-500/20" : "border-line hover:-translate-y-0.5 hover:border-pine-300 hover:shadow-md")}>
                      <div className="flex items-center gap-3">
                        <Avatar name={d.name} color={d.color} size={42} />
                        <div className="min-w-0 flex-1">
                          <p className={cx("truncate text-sm font-bold", sel ? "text-pine-800" : "text-ink")}>{d.name}</p>
                          <p className="truncate text-[10px] text-ink/45">{d.specialty}</p>
                        </div>
                        {earliest?.hot && <Tag tone="pine">متاح اليوم</Tag>}
                      </div>
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[10px] font-bold text-ink/45">
                          <span>إقبال اليوم</span><span className="num">{todayAv ? `${booked}/${todayAv.total}` : "…"}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist">
                          <div className="anim-grow-bar h-full rounded-full bg-gradient-to-l from-pine-400 to-pine-600 transition-all duration-500"
                            style={{ width: `${pct}%`, transformOrigin: "right" }} />
                        </div>
                        {earliest && <p className="mt-2 flex items-center gap-1 text-[10px] font-bold text-pine-700"><IcClock size={11} /> أقرب فترة: {earliest.label}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </Reveal>

          {/* day strip */}
          <Reveal delay={110}>
            <div>
              <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold text-ink/50"><IcCalendar size={15} className="text-pine-600" /> اختر اليوم</h3>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {days.map((d, i) => {
                  const sel = i === dateIdx;
                  const closed = d.closed;
                  return (
                    <button key={d.date} disabled={closed} onClick={() => setDateIdx(i)}
                      className={cx("w-[74px] shrink-0 rounded-xl border px-2 py-2.5 text-center transition-all duration-150",
                        sel && !closed && "border-pine-600 bg-pine-900 text-white shadow-lg shadow-pine-900/20",
                        !sel && !closed && "border-line bg-white hover:-translate-y-0.5 hover:border-pine-300",
                        closed && "cursor-not-allowed border-line/60 bg-mist/40 opacity-60",
                        d.date === t && !sel && "border-pine-300 ring-1 ring-pine-300/50")}>
                      <p className={cx("text-[10px] font-bold", sel ? "text-pine-200" : closed ? "text-ink/35" : "text-ink/50")}>{dayShort(d.date)}</p>
                      <p className={cx("num font-display text-lg font-bold leading-6", sel ? "text-white" : "text-ink/80")}>{Number(d.date.slice(8))}</p>
                      {closed ? (
                        <p className="text-[9px] font-bold text-clay-500">إجازة</p>
                      ) : d.open > 0 ? (
                        <p className={cx("num text-[9px] font-bold", sel ? "text-pine-300" : "text-pine-600")}>{d.open} فترة</p>
                      ) : (
                        <p className="text-[9px] font-bold text-clay-500">مكتمل</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </Reveal>

          {/* slots */}
          <Reveal delay={160}>
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 border-b border-line bg-mist/50 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-sm font-bold text-ink">{doc?.name} — {selectedDate ? fmtDate(selectedDate) : ""}</h3>
                  <p className="text-[11px] text-ink/45">
                    {slots === null ? "جارٍ جلب الفترات…" : <><b className="num text-pine-700">{openCount}</b> فترة متاحة من أصل <b className="num">22</b></>}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[10px] font-bold text-ink/45">
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-pine-400" /> متاح</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-ink/15" /> محجوز</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-clay-400" /> خارج النطاق</span>
                </div>
              </div>
              {slots === null ? (
                <div className="grid grid-cols-4 gap-2 p-5 sm:grid-cols-6">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div key={i} className="h-10 animate-pulse rounded-lg bg-mist" style={{ animationDelay: `${i * 60}ms` }} />
                  ))}
                </div>
              ) : openCount === 0 ? (
                <div className="p-8 text-center">
                  <IcClock size={28} className="mx-auto text-ink/25" />
                  <p className="mt-2 text-sm font-bold text-ink/60">لا فترات متاحة في هذا اليوم</p>
                  {days.some((d, i) => i > dateIdx && d.open > 0) && (
                    <Btn variant="soft" className="mt-3" onClick={() => setDateIdx(days.findIndex((d, i) => i > dateIdx && d.open > 0))}>
                      <IcChevE size={15} /> اليوم التالي المتاح
                    </Btn>
                  )}
                </div>
              ) : (
                <div className="grid gap-6 p-5 sm:grid-cols-2">
                  {[["الفترة الصباحية", morning], ["الفترة المسائية", afternoon]].map(([title, list]) => (
                    <div key={title as string}>
                      <p className="mb-2.5 flex items-center gap-2 text-[11px] font-bold text-ink/45">
                        <IcHeartPulse size={13} className="text-pine-600" /> {title as string}
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {(list as SlotInfo[]).map((s) => (
                          <SlotChip key={s.time} s={s} selected={time === s.time} onPick={setTime} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Reveal>
        </div>

        {/* summary panel */}
        <Reveal delay={200}>
          <aside className="card h-fit p-5 lg:sticky lg:top-4">
            <h3 className="font-display flex items-center gap-2 text-sm font-bold text-ink"><IcCalendar size={16} className="text-pine-600" /> ملخص الحجز</h3>
            <div className="mt-4 space-y-3.5">
              <div className="flex items-center gap-3 rounded-xl border border-line bg-mist/40 px-3.5 py-3">
                {doc ? <Avatar name={doc.name} color={doc.color} size={38} /> : <span className="h-9 w-9 rounded-full bg-mist" />}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{doc?.name ?? "—"}</p>
                  <p className="text-[10px] text-ink/45">{doc?.specialty}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-line px-3.5 py-2.5 text-center">
                  <p className="text-[10px] font-bold text-ink/40">اليوم</p>
                  <p className="num mt-0.5 text-sm font-bold text-ink">{selectedDate ? fmtDate(selectedDate) : "—"}</p>
                </div>
                <div className={cx("rounded-xl border px-3.5 py-2.5 text-center transition-colors", time ? "border-pine-400 bg-pine-50" : "border-line")}>
                  <p className="text-[10px] font-bold text-ink/40">الفترة</p>
                  <p className={cx("num mt-0.5 text-sm font-bold", time ? "text-pine-700" : "text-ink/30")} dir="ltr">{time ?? "—"}</p>
                </div>
              </div>
              <div>
                <label className="field-label">نوع الزيارة</label>
                <select className="field" value={type} onChange={(e) => setType(e.target.value)}>
                  {APPT_TYPES.map((tt) => <option key={tt}>{tt}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">ملاحظة للطبيب <span className="font-normal">(اختياري)</span></label>
                <textarea className="field min-h-16 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="سبب الزيارة بإيجاز…" />
              </div>
              <Btn className="w-full justify-center" disabled={!time} loading={busy} onClick={() => void submit()}>
                {time ? <><IcCheck size={16} /> إرسال طلب الحجز</> : "اختر فترة أولًا"}
              </Btn>
              <p className="flex items-start gap-1.5 text-[10px] leading-4 text-ink/40">
                <IcAlert size={12} className="mt-0.5 shrink-0 text-honey-500" />
                الطلب يُرسل للاستقبال ولا يُؤكد تلقائيًا — يصلك إشعار فور التأكيد أو الاعتذار.
              </p>
            </div>
          </aside>
        </Reveal>
      </div>

      {/* mobile bottom bar */}
      {time && (
        <div className="anim-fade fixed inset-x-3 bottom-3 z-40 lg:hidden">
          <div className="flex items-center gap-3 rounded-2xl border border-pine-200 bg-white/95 p-3 shadow-2xl backdrop-blur">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-ink"><PName name={doc?.name ?? ""} /></p>
              <p className="num text-[11px] text-ink/50">{selectedDate && fmtDate(selectedDate)} — <b dir="ltr" className="text-pine-700">{time}</b></p>
            </div>
            <Btn loading={busy} onClick={() => void submit()}><IcCheck size={15} /> احجز</Btn>
          </div>
        </div>
      )}
    </div>
  );
}
