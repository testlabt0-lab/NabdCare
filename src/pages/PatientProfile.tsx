import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError, type StaffInfo } from "../lib/api";
import type { Appointment, MedicalRecord, Patient, Prescription } from "../lib/types";
import { RECORD_TYPES } from "../lib/types";
import { ageOf, cx, fmtDate, fmtDateShort, timeAgo } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, Reveal, StatusBadge, Tag, useToast } from "../components/ui";
import { IcAlert, IcCalendar, IcChat, IcChevS, IcEdit, IcFile, IcHeartPulse, IcPhone, IcPill, IcPlus, IcPulse, IcRefresh, IcShieldCheck, IcUser } from "../components/icons";
import { SEVERITY_META, type InteractionResult } from "../lib/api";
import type { Route } from "../components/Layout";
import { PatientForm, type PatientDraft } from "./Patients";

type Tab = "overview" | "records" | "rx" | "appts";

/* ================= sparkline ================= */

function Spark({ values, color, label, unit }: { values: number[]; color: string; label: string; unit: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${34 - ((v - min) / Math.max(1, max - min)) * 28}`).join(" ");
  return (
    <div className="rounded-xl border border-line bg-mist/40 p-4 transition hover:border-pine-200">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold text-ink/50">{label}</p>
        <p className="num font-display text-lg font-bold" style={{ color }}>{values[0]}<span className="text-[10px] font-normal text-ink/40"> {unit}</span></p>
      </div>
      <svg viewBox="0 0 100 36" className="mt-2 h-12 w-full" preserveAspectRatio="none">
        <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-1 text-[10px] text-ink/35 num">آخر {values.length} قياسات — الأحدث يمينًا</p>
    </div>
  );
}

/* ================= drug safety card ================= */

function SafetyCard({ patient, rxs }: { patient: Patient; rxs: Prescription[] }) {
  const [res, setRes] = useState<InteractionResult | null>(null);
  const [busy, setBusy] = useState(true);
  const meds = useMemo(
    () => rxs.filter((r) => r.status === "active").flatMap((r) => r.items.map((i) => i.name)),
    [rxs]
  );
  const key = meds.join("|") + "·" + patient.allergies.join("|");

  useEffect(() => {
    if (meds.length === 0) { setRes(null); setBusy(false); return; }
    setBusy(true);
    let alive = true;
    api.checkInteractions(meds, patient.allergies)
      .then((r) => { if (alive) setRes(r); })
      .catch(() => {})
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const severe = res ? res.allergyHits.length > 0 || res.hits.some((h) => h.severity === "severe") : false;
  const all = res ? [...res.allergyHits, ...res.hits] : [];

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-pine-100 text-pine-700"><IcShieldCheck size={18} /></span>
        <div className="flex-1">
          <h3 className="font-display text-sm font-bold text-ink">السلامة الدوائية</h3>
          <p className="text-[10px] text-ink/45">فحص حي للمستحضرات النشطة ضد قاعدة التفاعلات وحساسية الملف</p>
        </div>
        {meds.length > 0 && (
          <button onClick={() => { setBusy(true); api.checkInteractions(meds, patient.allergies).then(setRes).catch(() => {}).finally(() => setBusy(false)); }}
            className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-[11px] font-bold text-ink/55 transition hover:border-pine-300 hover:text-pine-700">
            <IcRefresh size={13} /> إعادة الفحص
          </button>
        )}
      </div>
      <div className="p-5">
        {meds.length === 0 ? (
          <p className="flex items-center gap-2 py-4 text-xs text-ink/45">
            <IcPill size={15} className="text-ink/30" /> لا مستحضرات نشطة حاليًا — عند إصدار وصفة تُفحص تفاعلاتها هنا تلقائيًا
          </p>
        ) : busy ? (
          <div className="flex items-center gap-3 py-5">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-pine-300 border-t-pine-600" />
            <p className="text-xs font-bold text-ink/50">جارٍ فحص {meds.length} مستحضر ضد {patient.allergies.length} حساسية مسجلة…</p>
          </div>
        ) : all.length === 0 ? (
          <div className="anim-scale flex items-center gap-3 rounded-xl border border-pine-200 bg-pine-50 px-4 py-4">
            <IcShieldCheck size={22} className="shrink-0 text-pine-600" />
            <div>
              <p className="text-sm font-bold text-pine-700">الخطة العلاجية آمنة — لا تفاعلات معروفة</p>
              <p className="mt-0.5 text-[11px] text-ink/50 num">فُحص {meds.length} مستحضر نشط: {meds.join("، ")}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className={cx("flex items-center gap-2.5 rounded-xl px-4 py-3", severe ? "bg-clay-50" : "bg-honey-50")}>
              <IcAlert size={18} className={severe ? "text-clay-600" : "text-honey-700"} />
              <p className={cx("text-xs font-bold", severe ? "text-clay-700" : "text-honey-700")}>
                {res!.allergyHits.length > 0 ? `تنبيه حساسية + ` : ""}{all.length} تنبيه دوائي يتطلب مراجعة الخطة
              </p>
            </div>
            <div className="space-y-2">
              {all.map((h, i) => {
                const meta = SEVERITY_META[h.severity];
                return (
                  <div key={i} className="flex items-start gap-3 rounded-xl border border-line px-4 py-3 transition hover:border-pine-200">
                    <Tag tone={meta.tone}>{meta.label}</Tag>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-ink">{h.kind === "allergy" ? `${h.drugA} ⟵ ${h.drugB}` : `${h.drugA} ↔ ${h.drugB}`}</p>
                      <p className="mt-0.5 text-[11px] leading-5 text-ink/60">{h.recommendation}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= record modal ================= */

function RecordModal({ patientId, onClose, onDone }: { patientId: string; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [f, setF] = useState({ type: RECORD_TYPES[0], symptoms: "", diagnosis: "", notes: "", bp: "120/80", hr: 72, temp: 36.6, weight: 70 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.diagnosis.trim()) { setErr("التشخيص حقل إلزامي"); return; }
    setBusy(true);
    try {
      await api.createRecord({ patientId, date: new Date().toISOString().slice(0, 10), type: f.type, symptoms: f.symptoms, diagnosis: f.diagnosis, notes: f.notes || undefined, vitals: { bp: f.bp, hr: f.hr, temp: f.temp, weight: f.weight } });
      push("success", "أُضيف السجل الطبي وأُشعر المريض");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الحفظ");
      setBusy(false);
    }
  };

  const num = (v: string) => Number(v) || 0;

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label">نوع الزيارة</label>
          <select className="field" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {RECORD_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">ضغط الدم</label>
          <input className="field num" dir="ltr" style={{ textAlign: "left" }} value={f.bp} onChange={(e) => setF({ ...f, bp: e.target.value })} placeholder="120/80" />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">الأعراض</label>
          <input className="field" value={f.symptoms} onChange={(e) => setF({ ...f, symptoms: e.target.value })} placeholder="ما الذي يشتكي منه المريض؟" />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">التشخيص *</label>
          <input className="field" value={f.diagnosis} onChange={(e) => setF({ ...f, diagnosis: e.target.value })} placeholder="التشخيص السريري" />
        </div>
        <div>
          <label className="field-label">النبض (نبضة/د)</label>
          <input type="number" className="field num" value={f.hr} onChange={(e) => setF({ ...f, hr: num(e.target.value) })} />
        </div>
        <div>
          <label className="field-label">الحرارة (°م)</label>
          <input type="number" step="0.1" className="field num" value={f.temp} onChange={(e) => setF({ ...f, temp: num(e.target.value) })} />
        </div>
        <div>
          <label className="field-label">الوزن (كغ)</label>
          <input type="number" className="field num" value={f.weight} onChange={(e) => setF({ ...f, weight: num(e.target.value) })} />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">ملاحظات</label>
          <textarea className="field min-h-16 resize-y" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </div>
      </div>
      {err && <p className="rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcPlus size={15} /> حفظ السجل</Btn>
      </div>
    </form>
  );
}

/* ================= page ================= */

export default function PatientProfile({ id, nav }: { id: string; nav: (r: Route) => void }) {
  const { user, privacy } = useAuth();
  const { push } = useToast();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [rxs, setRxs] = useState<Prescription[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [staff, setStaff] = useState<StaffInfo[]>([]);
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [addingRecord, setAddingRecord] = useState(false);
  const [loading, setLoading] = useState(true);

  const doctorName = useMemo(() => {
    const m = new Map(staff.map((s) => [s.id, s.name]));
    return (docId: string) => m.get(docId) ?? "طبيب";
  }, [staff]);

  const reload = () => {
    setLoading(true);
    Promise.all([api.listPatients(), api.listRecords(id), api.listPrescriptions(), api.listAppointments(), api.listStaff()])
      .then(([ps, rs, rx, ap, st]) => {
        setPatient(ps.find((p) => p.id === id) ?? null);
        setRecords(rs); setRxs(rx.filter((r) => r.patientId === id));
        setAppts(ap.filter((a) => a.patientId === id).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)));
        setStaff(st); setLoading(false);
      })
      .catch(() => setLoading(false));
  };
  useEffect(() => { void reload(); }, [id]);

  if (loading) return <div className="h-96 animate-pulse rounded-xl bg-ink/[0.06]" />;
  if (!patient) {
    return <Empty icon={<IcUser size={26} />} title="المريض غير موجود" action={<Btn onClick={() => nav({ page: "patients" })}>عودة للسجل</Btn>} />;
  }

  const hrVals = records.map((r) => r.vitals.hr);
  const sysVals = records.map((r) => Number(r.vitals.bp.split("/")[0]) || 0);
  const canEdit = user!.role !== "patient";
  const canMessage = user!.role === "doctor" && !!patient.userId;

  const TABS: { key: Tab; label: string; count: number }[] = [
    { key: "overview", label: "نظرة عامة", count: 0 },
    { key: "records", label: "السجلات الطبية", count: records.length },
    { key: "rx", label: "الوصفات", count: rxs.length },
    { key: "appts", label: "المواعيد", count: appts.length },
  ];

  const startChat = async () => {
    if (!patient.userId) return;
    const convId = await api.getOrCreateConversation(patient.userId);
    nav({ page: "messages", param: convId });
  };

  return (
    <div className="space-y-5">
      <Reveal>
        <button onClick={() => nav({ page: user!.role === "patient" ? "profile" : "patients" })}
          className="flex items-center gap-1.5 text-xs font-bold text-ink/45 transition hover:text-pine-700">
          <IcChevS size={15} className="rotate-180" /> عودة إلى {user!.role === "patient" ? "اللوحة" : "سجل المرضى"}
        </button>
      </Reveal>

      {/* header */}
      <Reveal delay={60}>
        <div className="card overflow-hidden">
          {patient.allergies.length > 0 && (
            <div className="flex items-center gap-2.5 border-b border-clay-500/25 bg-clay-50 px-5 py-2.5 text-xs font-bold text-clay-700">
              <IcAlert size={15} /> تنبيه حساسية: {patient.allergies.join("، ")}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-5 p-6">
            <Avatar name={patient.name} color={patient.gender === "female" ? "#a83c5b" : "#14654c"} size={72} />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl font-bold text-ink"><PName name={patient.name} /></h2>
              <p className="mt-1 text-xs text-ink/50">
                {ageOf(patient.birthDate)} سنة · {patient.gender === "female" ? "أنثى" : "ذكر"} · {patient.city} · مسجل منذ {fmtDateShort(patient.createdAt)}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <Tag>{patient.bloodType}</Tag>
                <Tag tone="sea">{patient.insurance}</Tag>
                {patient.chronic.map((c) => <Tag key={c} tone="honey">{c}</Tag>)}
                {patient.chronic.length === 0 && <Tag tone="mist">لا أمراض مزمنة</Tag>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {canMessage && <Btn variant="outline" onClick={startChat}><IcChat size={15} /> مراسلة</Btn>}
              {canEdit && (
                <>
                  <Btn variant="outline" onClick={() => nav({ page: "appointments", param: `new:${patient.id}` })}><IcCalendar size={15} /> حجز موعد</Btn>
                  {user!.role === "doctor" && <Btn variant="soft" onClick={() => setAddingRecord(true)}><IcPlus size={15} /> سجل زيارة</Btn>}
                  <Btn variant="dark" onClick={() => setEditing(true)}><IcEdit size={15} /> تعديل</Btn>
                </>
              )}
            </div>
          </div>
        </div>
      </Reveal>

      {/* tabs */}
      <Reveal delay={120}>
        <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-line bg-white p-1.5 no-scrollbar">
          {TABS.map((tb) => (
            <button key={tb.key} onClick={() => setTab(tb.key)}
              className={cx("flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-bold transition-all",
                tab === tb.key ? "bg-pine-900 text-white shadow" : "text-ink/50 hover:bg-mist hover:text-ink")}>
              {tb.label}
              {tb.count > 0 && <span className={cx("num rounded-full px-1.5 py-0.5 text-[10px]", tab === tb.key ? "bg-pine-700 text-pine-100" : "bg-mist text-ink/50")}>{tb.count}</span>}
            </button>
          ))}
        </div>
      </Reveal>

      {/* tab bodies */}
      {tab === "overview" && (
        <div className="space-y-5">
        <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
          <Reveal delay={160}>
            <div className="card p-5">
              <h3 className="font-display mb-4 text-base font-bold">البيانات الأساسية</h3>
              <div className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
                {[
                  ["رقم الهوية", patient.nationalId || "—", true],
                  ["رقم الجوال", patient.phone, true],
                  ["تاريخ الميلاد", fmtDate(patient.birthDate), false],
                  ["المدينة", patient.city, false],
                  ["فصيلة الدم", patient.bloodType, true],
                  ["التأمين", patient.insurance, false],
                ].map(([l, v, ltr]) => (
                  <div key={l as string} className="flex items-center justify-between gap-3 border-b border-line/60 pb-2.5">
                    <span className="text-xs font-semibold text-ink/45">{l as string}</span>
                    <span className={cx("text-sm font-bold text-ink", (ltr as boolean) && "num")} dir={(ltr as boolean) ? "ltr" : undefined}>{privacy && l === "رقم الهوية" ? "••••••••" : v as string}</span>
                  </div>
                ))}
              </div>
              {patient.notes && (
                <div className="mt-4 rounded-xl border border-honey-500/30 bg-honey-50 p-4">
                  <p className="text-[11px] font-bold text-honey-700">ملاحظات سريرية</p>
                  <p className="mt-1 text-sm leading-6 text-ink/75">{patient.notes}</p>
                </div>
              )}
            </div>
          </Reveal>
          <Reveal delay={220}>
            <div className="card p-5">
              <h3 className="font-display mb-4 flex items-center gap-2 text-base font-bold"><IcHeartPulse size={18} className="text-clay-500" /> اتجاه العلامات الحيوية</h3>
              {records.length < 2 ? (
                <p className="py-8 text-center text-xs text-ink/40">يلزم سجلّان على الأقل لرسم الاتجاه</p>
              ) : (
                <div className="space-y-3">
                  <Spark values={sysVals} color="#14654c" label="الضغط الانقباضي" unit="ملم زئبق" />
                  <Spark values={hrVals} color="#e05b45" label="النبض" unit="نبضة/د" />
                </div>
              )}
            </div>
          </Reveal>
        </div>
        <Reveal delay={240}>
          <SafetyCard patient={patient} rxs={rxs} />
        </Reveal>
        </div>
      )}

      {tab === "records" && (
        <Reveal delay={140}>
          <div className="card overflow-hidden">
            {records.length === 0 ? (
              <Empty icon={<IcFile size={26} />} title="لا سجلات طبية" hint="ستظهر هنا نتائج الزيارات والتشخيصات" />
            ) : (
              <div className="divide-y divide-line/70">
                {records.map((r) => (
                  <div key={r.id} className="grid gap-3 px-5 py-4 transition hover:bg-pine-50/40 md:grid-cols-[1fr_auto]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-ink">{r.diagnosis}</h4>
                        <Tag tone="sea">{r.type}</Tag>
                      </div>
                      <p className="mt-1 text-xs text-ink/55"><b>الأعراض:</b> {r.symptoms || "—"}</p>
                      {r.notes && <p className="mt-0.5 text-xs text-ink/45">{r.notes}</p>}
                    </div>
                    <div className="flex flex-col items-start gap-1.5 md:items-end">
                      <p className="text-[11px] font-bold text-ink/50">{fmtDate(r.date)} · {doctorName(r.doctorId)}</p>
                      <div className="flex gap-1.5">
                        <Tag tone="mist"><IcPulse size={11} /> <span className="num">{r.vitals.bp}</span></Tag>
                        <Tag tone="mist"><IcHeartPulse size={11} /> <span className="num">{r.vitals.hr}</span></Tag>
                        <Tag tone="mist"><span className="num">{r.vitals.temp}°</span></Tag>
                        <Tag tone="mist"><span className="num">{r.vitals.weight} كغ</span></Tag>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Reveal>
      )}

      {tab === "rx" && (
        <Reveal delay={140}>
          <div className="grid gap-4 lg:grid-cols-2">
            {rxs.length === 0 && <div className="card lg:col-span-2"><Empty icon={<IcPill size={26} />} title="لا وصفات" hint="تصدر الوصفات من الطبيب بعد الكشف" /></div>}
            {rxs.map((r) => (
              <div key={r.id} className="card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-ink">{r.diagnosis}</p>
                    <p className="mt-0.5 text-[11px] text-ink/45">{doctorName(r.doctorId)} · {fmtDate(r.createdAt)}</p>
                  </div>
                  <Tag tone={r.status === "active" ? "pine" : "mist"}>{r.status === "active" ? "سارية" : "مكتملة"}</Tag>
                </div>
                <div className="mt-3 space-y-2">
                  {r.items.map((it, i) => (
                    <div key={i} className="flex items-center gap-3 rounded-lg bg-mist/60 px-3 py-2">
                      <IcPill size={15} className="shrink-0 text-pine-600" />
                      <p className="flex-1 text-xs"><b>{it.name}</b> — {it.dose} · {it.frequency} · <span className="text-ink/45">{it.duration}</span></p>
                    </div>
                  ))}
                </div>
                {r.notes && <p className="mt-3 rounded-lg border border-honey-500/30 bg-honey-50 px-3 py-2 text-[11px] text-honey-700">{r.notes}</p>}
              </div>
            ))}
          </div>
        </Reveal>
      )}

      {tab === "appts" && (
        <Reveal delay={140}>
          <div className="card overflow-hidden">
            {appts.length === 0 ? (
              <Empty icon={<IcCalendar size={26} />} title="لا مواعيد" hint="احجز موعدًا ليظهر هنا" />
            ) : (
              <div className="divide-y divide-line/70">
                {appts.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <div className="w-24">
                      <p className="num text-sm font-bold text-ink">{a.date.slice(5).replace("-", "/")}</p>
                      <p className="num text-[11px] text-ink/45">{a.time}</p>
                    </div>
                    <span className="hidden h-8 w-px bg-line sm:block" />
                    <p className="flex-1 text-sm font-semibold text-ink/80">{a.type} <span className="text-[11px] font-normal text-ink/40">· {staff.find((s) => s.id === a.doctorId)?.name}</span></p>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </Reveal>
      )}

      {editing && (
        <Modal title="تعديل ملف المريض" subtitle="التعديل يُسجَّل في سجل التدقيق" onClose={() => setEditing(false)} wide>
          <PatientForm initial={patient} title="تعديل" onCancel={() => setEditing(false)}
            onSave={async (d: PatientDraft) => {
              await api.savePatient(d, patient.id);
              push("success", "تم تحديث البيانات");
              setEditing(false);
              void reload();
            }} />
        </Modal>
      )}

      {addingRecord && (
        <Modal title="سجل زيارة جديد" subtitle={privacy ? "مريض — وضع الخصوصية" : patient.name} onClose={() => setAddingRecord(false)} wide>
          <RecordModal patientId={patient.id} onClose={() => setAddingRecord(false)} onDone={() => { setAddingRecord(false); void reload(); }} />
        </Modal>
      )}
    </div>
  );
}


