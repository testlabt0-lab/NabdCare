import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError, type PatientInsight, type StaffInfo } from "../lib/api";
import type { Appointment, HealthState, MedicalRecord, Patient, Prescription, VitalsLog } from "../lib/types";
import { RECORD_TYPES } from "../lib/types";
import { ageOf, cx, download, fmtClock, fmtDate, fmtDateShort, timeAgo } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, Reveal, StatusBadge, Tag, useToast } from "../components/ui";
import VitalsChart from "../components/VitalsChart";
import LabResults from "../components/LabResults";
import { IcAlert, IcCalendar, IcChat, IcCheck, IcChevS, IcDrop, IcEdit, IcFile, IcHeartPulse, IcPill, IcPlus, IcPrinter, IcPulse, IcRefresh, IcScale, IcShieldCheck, IcSparkle, IcUser, IcX } from "../components/icons";

/* ================= printable medical report ================= */

function PrintReport({ patient, rxs, records, vitals, doctorName, onClose }: {
  patient: Patient; rxs: Prescription[]; records: MedicalRecord[]; vitals: VitalsLog[];
  doctorName: (id: string) => string; onClose: () => void;
}) {
  const { privacy } = useAuth();
  const active = rxs.filter((r) => r.status === "active");
  const latest = vitals[0];
  const shownRecords = records.slice(0, 4);
  const now = new Date();

  const Field = ({ l, v }: { l: string; v: string }) => (
    <div className="border-b border-line/70 py-2">
      <p className="text-[10px] font-bold text-ink/40">{l}</p>
      <p className="mt-0.5 text-sm font-bold text-ink">{v}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[75] overflow-y-auto bg-pine-950/70 p-4 backdrop-blur-sm lg:p-8">
      <div className="anim-scale mx-auto max-w-3xl">
        <div className="print-area overflow-hidden rounded-xl bg-white shadow-2xl">
          {/* letterhead */}
          <div className="pattern-cross flex items-center justify-between bg-pine-950 px-8 py-6 text-white">
            <div className="flex items-center gap-3.5">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-pine-800 text-pine-300"><IcPulse size={26} /></span>
              <div>
                <p className="font-display text-2xl font-bold leading-7">نَبض — التقرير الطبي</p>
                <p className="text-[11px] text-pine-300">عيادة نَبض التخصصية · الرياض · 920012345 · nabd.health</p>
              </div>
            </div>
            <div className="text-end">
              <p className="font-display text-sm font-bold text-pine-300">ملخّص الحالة</p>
              <p className="num text-[11px] text-pine-200/80">{now.toISOString().slice(0, 10)}</p>
            </div>
          </div>

          <div className="space-y-6 px-8 py-6">
            {/* patient */}
            <section>
              <h3 className="font-display mb-3 border-s-4 border-pine-600 ps-3 text-base font-bold text-ink">بيانات المريض</h3>
              <div className="grid grid-cols-2 gap-x-8 sm:grid-cols-3">
                <Field l="الاسم" v={privacy ? patient.name[0] + ". " + patient.name.split(" ").pop() : patient.name} />
                <Field l="العمر / الجنس" v={`${ageOf(patient.birthDate)} سنة · ${patient.gender === "female" ? "أنثى" : "ذكر"}`} />
                <Field l="فصيلة الدم" v={patient.bloodType} />
                <Field l="رقم الجوال" v={patient.phone} />
                <Field l="المدينة" v={patient.city} />
                <Field l="التأمين" v={patient.insurance} />
              </div>
            </section>

            {/* alerts */}
            {(patient.allergies.length > 0 || patient.chronic.length > 0) && (
              <section>
                <h3 className="font-display mb-3 border-s-4 border-clay-500 ps-3 text-base font-bold text-ink">تنبيهات سريرية</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-clay-500/30 bg-clay-50 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-clay-700"><IcAlert size={14} /> الحساسية</p>
                    <p className="mt-1.5 text-sm font-bold text-ink">{patient.allergies.length ? patient.allergies.join("، ") : "لا توجد"}</p>
                  </div>
                  <div className="rounded-xl border border-honey-500/40 bg-honey-50 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-honey-700"><IcHeartPulse size={14} /> أمراض مزمنة</p>
                    <p className="mt-1.5 text-sm font-bold text-ink">{patient.chronic.length ? patient.chronic.join("، ") : "لا توجد"}</p>
                  </div>
                </div>
              </section>
            )}

            {/* active prescriptions */}
            <section>
              <h3 className="font-display mb-3 border-s-4 border-honey-500 ps-3 text-base font-bold text-ink">الخطة العلاجية السارية</h3>
              {active.length === 0 ? (
                <p className="rounded-lg bg-mist px-4 py-3 text-xs text-ink/50">لا مستحضرات نشطة حاليًا</p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-line">
                  {active.flatMap((r) => r.items.map((it, i) => (
                    <div key={r.id + i} className="flex items-center gap-3 border-b border-line/60 px-4 py-2.5 text-xs last:border-0">
                      <IcPill size={14} className="shrink-0 text-pine-600" />
                      <p className="flex-1"><b>{it.name}</b> — {it.dose} · {it.frequency} · {it.duration}</p>
                      <span className="text-[10px] text-ink/40">{r.diagnosis}</span>
                    </div>
                  )))}
                </div>
              )}
            </section>

            {/* latest vitals */}
            {latest && (
              <section>
                <h3 className="font-display mb-3 border-s-4 border-sea-500 ps-3 text-base font-bold text-ink">أحدث القياسات الحيوية</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ["الضغط", latest.bpSys !== undefined ? `${latest.bpSys}/${latest.bpDia}` : "—"],
                    ["النبض", latest.hr !== undefined ? `${latest.hr} /د` : "—"],
                    ["السكر", latest.glucose !== undefined ? `${latest.glucose} مج/دل` : "—"],
                    ["الوزن", latest.weight !== undefined ? `${latest.weight} كغ` : "—"],
                  ].map(([l, v]) => (
                    <div key={l} className="rounded-xl border border-line bg-mist/40 px-3.5 py-3 text-center">
                      <p className="text-[10px] font-bold text-ink/40">{l}</p>
                      <p className="num mt-1 text-base font-bold text-ink" dir="ltr">{v}</p>
                    </div>
                  ))}
                </div>
                <p className="num mt-1.5 text-[10px] text-ink/40">سُجلت {fmtClock(latest.recordedAt)} · {latest.source === "self" ? "قياس ذاتي من المريض" : "قياس عيادي"}</p>
              </section>
            )}

            {/* recent encounters */}
            <section>
              <h3 className="font-display mb-3 border-s-4 border-pine-600 ps-3 text-base font-bold text-ink">آخر الزيارات</h3>
              {shownRecords.length === 0 ? (
                <p className="rounded-lg bg-mist px-4 py-3 text-xs text-ink/50">لا زيارات مسجلة</p>
              ) : (
                <div className="space-y-2">
                  {shownRecords.map((r) => (
                    <div key={r.id} className="flex items-start gap-3 rounded-lg border border-line/70 px-4 py-2.5 text-xs">
                      <span className="num mt-0.5 w-20 shrink-0 font-bold text-pine-700">{fmtDateShort(r.date)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-ink">{r.diagnosis}</p>
                        <p className="text-[11px] text-ink/50">{r.type} · {doctorName(r.doctorId)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* signatures */}
          <div className="grid grid-cols-2 gap-10 border-t border-line px-8 py-6 text-xs">
            <div>
              <p className="mb-8 font-bold text-ink/50">توقيع الطبيب المعالج</p>
              <div className="border-t-2 border-dashed border-ink/30 pt-1.5 text-[10px] text-ink/40">الاسم والختم</div>
            </div>
            <div>
              <p className="mb-8 font-bold text-ink/50">توقيع المريض / ولي الأمر</p>
              <div className="border-t-2 border-dashed border-ink/30 pt-1.5 text-[10px] text-ink/40">أقرّ باستلام نسخة من هذا التقرير</div>
            </div>
          </div>
          <p className="border-t border-line/60 bg-mist/50 px-8 py-3 text-center text-[10px] text-ink/40">
            أُنشئ هذا التقرير إلكترونيًا من منصة نَبض في {now.toLocaleString("ar-u-nu-latn")} — تُعتمد النسخة المطبوعة بعد التوقيع والختم
          </p>
        </div>

        {/* actions */}
        <div className="no-print mt-4 flex justify-center gap-2 pb-4">
          <Btn variant="ghost" className="bg-white/10 text-white hover:bg-white/20" onClick={onClose}><IcX size={15} /> إغلاق</Btn>
          <Btn onClick={() => window.print()}><IcPrinter size={15} /> طباعة / حفظ PDF</Btn>
        </div>
      </div>
    </div>
  );
}
import { SEVERITY_META, type InteractionResult } from "../lib/api";
import type { Route } from "../components/Layout";
import { PatientForm, type PatientDraft } from "./Patients";

type Tab = "overview" | "health" | "ai" | "vitals" | "labs" | "records" | "rx" | "appts";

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

/* ================= clinical AI view ================= */

const RISK_META = {
  high: { label: "عالٍ", cls: "border-clay-500/30 bg-clay-50 text-clay-700" },
  medium: { label: "متوسط", cls: "border-honey-500/40 bg-honey-50 text-honey-700" },
  low: { label: "منخفض", cls: "border-sea-500/30 bg-sea-50 text-sea-700" },
} as const;

function AIView({ patientId }: { patientId: string }) {
  const [insight, setInsight] = useState<PatientInsight | null>(null);
  const [busy, setBusy] = useState(true);
  const [shown, setShown] = useState(0);

  const gen = () => {
    setBusy(true); setInsight(null); setShown(0);
    api.generatePatientInsight(patientId)
      .then((r) => { setInsight(r); setBusy(false); })
      .catch(() => setBusy(false));
  };
  useEffect(gen, [patientId]);

  /* staggered paragraph reveal — feels like the engine is writing */
  useEffect(() => {
    if (!insight || shown >= insight.paragraphs.length) return;
    const t = window.setTimeout(() => setShown((s) => s + 1), 430);
    return () => window.clearTimeout(t);
  }, [insight, shown]);

  const score = insight?.careScore ?? 0;
  const C = 2 * Math.PI * 40;
  const scoreColor = score >= 75 ? "#177a5b" : score >= 50 ? "#dfa32f" : "#e05b45";

  return (
    <div className="space-y-5">
      <div className="card pattern-cross overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 p-6">
          <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-pine-900 text-pine-300">
            <IcSparkle size={26} className={busy ? "animate-pulse" : ""} />
            <span className="absolute -bottom-1 -end-1 h-3.5 w-3.5 rounded-full border-2 border-white bg-honey-400 pulse-dot" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-lg font-bold text-ink">الملخص السريري الذكي</h3>
            <p className="text-[11px] text-ink/50">
              {busy ? "يحلّل المحرك السجلات والوصفات والقياسات وخط الحالة…" : `وُلّد ${timeAgo(insight!.generatedAt)} — تحليل حتمي قابل للتفسير من بيانات الملف نفسها`}
            </p>
          </div>
          <Btn variant="outline" onClick={gen} disabled={busy}><IcRefresh size={15} /> إعادة التوليد</Btn>
        </div>
        {busy ? (
          <div className="flex items-center gap-3 border-t border-line px-6 py-5">
            <span className="flex gap-1">
              <span className="typing-dot h-2 w-2 rounded-full bg-pine-500" />
              <span className="typing-dot h-2 w-2 rounded-full bg-pine-500" />
              <span className="typing-dot h-2 w-2 rounded-full bg-pine-500" />
            </span>
            <p className="text-xs font-bold text-ink/50">قراءة العلامات الحيوية ومطابقة التفاعلات الدوائية…</p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-6 border-t border-line px-6 py-5">
            <div className="relative h-24 w-24 shrink-0">
              <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
                <circle cx="50" cy="50" r="40" fill="none" stroke="#e3ece6" strokeWidth="9" />
                <circle cx="50" cy="50" r="40" fill="none" stroke={scoreColor} strokeWidth="9" strokeLinecap="round"
                  strokeDasharray={C} strokeDashoffset={C * (1 - score / 100)} style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(.22,1,.36,1)" }} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="num font-display text-2xl font-extrabold" style={{ color: scoreColor }}>{score}</span>
                <span className="text-[8px] font-bold text-ink/40">مؤشر الضبط</span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-bold text-ink">{insight!.oneLiner}</p>
              <p className="mt-1 text-xs leading-5 text-ink/50">
                {insight!.risks.length === 0
                  ? "لا تنبيهات سلامة فعالة — الخطة الحالية آمنة وفق قاعدة التفاعلات والحساسيات."
                  : `${insight!.risks.length} تنبيه فعّال (${insight!.risks.filter((r) => r.level === "high").length} عالٍ) — التفاصيل أدناه.`}
              </p>
            </div>
          </div>
        )}
      </div>

      {insight && (
        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <div className="card space-y-3 p-6">
            <h4 className="font-display flex items-center gap-2 text-sm font-bold text-ink">
              <IcFile size={16} className="text-pine-600" /> السرد السريري
            </h4>
            {insight.paragraphs.slice(0, shown).map((p, i) => (
              <p key={i} className="anim-fade border-s-2 border-pine-200 ps-3.5 text-xs leading-6 text-ink/75">{p}</p>
            ))}
            {shown < insight.paragraphs.length && (
              <span className="flex gap-1 ps-3.5">
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-pine-400" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-pine-400" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-pine-400" />
              </span>
            )}
          </div>

          <div className="space-y-5">
            {insight.risks.length > 0 && (
              <div className="card p-5">
                <h4 className="font-display mb-3 flex items-center gap-2 text-sm font-bold text-ink">
                  <IcAlert size={16} className="text-clay-500" /> تنبيهات السلامة
                </h4>
                <div className="space-y-2">
                  {insight.risks.map((r, i) => (
                    <div key={i} className={cx("anim-fade rounded-lg border px-3.5 py-2.5", RISK_META[r.level].cls)} style={{ animationDelay: `${i * 70}ms` }}>
                      <p className="text-[10px] font-extrabold">{RISK_META[r.level].label}</p>
                      <p className="mt-0.5 text-[11px] font-semibold leading-5">{r.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {insight.trends.length > 0 && (
              <div className="card p-5">
                <h4 className="font-display mb-3 flex items-center gap-2 text-sm font-bold text-ink">
                  <IcPulse size={16} className="text-pine-600" /> الاتجاهات
                </h4>
                <div className="space-y-2">
                  {insight.trends.map((tr, i) => (
                    <div key={i} className="flex items-center gap-3 rounded-lg border border-line px-3.5 py-2.5 transition hover:border-pine-200">
                      <span className={cx("num w-14 shrink-0 rounded-md px-2 py-1 text-center text-[10px] font-extrabold",
                        tr.direction === "flat" ? "bg-mist text-ink/50" : tr.good ? "bg-pine-50 text-pine-700" : "bg-clay-50 text-clay-600")}>
                        {tr.direction === "up" ? "صاعد" : tr.direction === "down" ? "هابط" : "مستقر"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink">{tr.label}</p>
                        <p className="num text-[10px] text-ink/45">{tr.delta}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <p className="flex items-center gap-2 text-[10px] text-ink/35">
        <IcSparkle size={12} className="text-pine-500" />
        محرك استنتاج حتمي يعمل على بيانات الملف الفعلية ولا يرسلها خارج الجهاز في وضع المحاكاة — أداة إسناد للطبيب وليست بديلًا عن التقييم السريري.
      </p>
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

/* ================= vitals tab ================= */

function VitalsTab({ patient, vitals, isSelf, onAdded }: {
  patient: Patient; vitals: VitalsLog[]; isSelf: boolean; onAdded: () => void;
}) {
  const { push } = useToast();
  const [f, setF] = useState({ bpSys: "", bpDia: "", hr: "", weight: "", glucose: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const asc = useMemo(() => [...vitals].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)), [vitals]);
  const labels = asc.map((v) => v.recordedAt.slice(0, 10));
  const col = (k: keyof VitalsLog) => asc.map((v) => v[k] as number | undefined);
  const flags = asc.map((v) => !!v.flagged);
  const latest = vitals[0]; // list comes desc
  const hasGlucose = asc.some((v) => v.glucose !== undefined);

  const status = latest
    ? latest.flagged
      ? { label: latest.alertText ?? "خارج النطاق", cls: "bg-clay-50 text-clay-700 border-clay-500/30", dot: "bg-clay-500" }
      : { label: "ضمن النطاق الآمن", cls: "bg-pine-50 text-pine-700 border-pine-200", dot: "bg-pine-500" }
    : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const payload = {
      bpSys: f.bpSys ? Number(f.bpSys) : undefined,
      bpDia: f.bpDia ? Number(f.bpDia) : undefined,
      hr: f.hr ? Number(f.hr) : undefined,
      weight: f.weight ? Number(f.weight) : undefined,
      glucose: f.glucose ? Number(f.glucose) : undefined,
    };
    try {
      const { alert } = await api.addVital(payload);
      if (alert) push("error", alert);
      else push("success", "سُجلت القياسات في ملفك");
      setF({ bpSys: "", bpDia: "", hr: "", weight: "", glucose: "" });
      onAdded();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر التسجيل");
    } finally {
      setBusy(false);
    }
  };

  if (vitals.length === 0 && !isSelf) {
    return <div className="card"><Empty icon={<IcHeartPulse size={26} />} title="لا قياسات مسجلة" hint="ستظهر هنا القراءات الذاتية وقراءات العيادة" /></div>;
  }

  return (
    <div className="space-y-5">
      {/* latest reading hero + form */}
      <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
        <Reveal>
          <div className="card pattern-cross relative h-full overflow-hidden p-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold text-ink/45">آخر قراءة {latest && <span className="num">· {timeAgo(latest.recordedAt)}</span>}</p>
              {latest && <Tag tone={latest.source === "self" ? "sea" : "pine"}>{latest.source === "self" ? "قياس ذاتي" : "قياس العيادة"}</Tag>}
            </div>
            {latest ? (
              <>
                <div className="mt-3 flex items-end gap-4">
                  <div>
                    <p className="num font-display text-5xl font-bold leading-none text-ink" dir="ltr">
                      {latest.bpSys ?? "—"}<span className="text-2xl text-ink/40">/</span>{latest.bpDia ?? "—"}
                    </p>
                    <p className="mt-1 text-[10px] font-bold text-ink/40">ضغط الدم — ملم زئبق</p>
                  </div>
                  {status && (
                    <span className={cx("mb-1 flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold", status.cls)}>
                      <span className={cx("h-1.5 w-1.5 rounded-full", status.dot, latest.flagged && "pulse-dot")} /> {status.label}
                    </span>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {[
                    { ic: <IcHeartPulse size={15} />, l: "النبض", v: latest.hr, u: "/د" },
                    { ic: <IcScale size={15} />, l: "الوزن", v: latest.weight, u: "كغ" },
                    { ic: <IcDrop size={15} />, l: "السكر", v: latest.glucose, u: "مج/دل" },
                    { ic: <IcPulse size={15} />, l: "الأكسجين", v: latest.spo2, u: "٪" },
                  ].map((c) => (
                    <div key={c.l} className={cx("rounded-xl border px-3 py-2.5 transition hover:-translate-y-0.5", c.v === undefined ? "border-line/60 bg-mist/30" : "border-line bg-white shadow-sm")}>
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-ink/45">{c.ic} {c.l}</span>
                      <p className="num mt-1 text-lg font-bold text-ink" dir="ltr">{c.v ?? "—"}<span className="text-[10px] font-normal text-ink/40"> {c.v !== undefined ? c.u : ""}</span></p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-8 text-center text-xs text-ink/40">لا قياسات بعد — سجّل أول قراءة من النموذج المجاور</p>
            )}
          </div>
        </Reveal>

        {isSelf && (
          <Reveal delay={80}>
            <form onSubmit={submit} className="card h-full p-5">
              <h3 className="font-display flex items-center gap-2 text-sm font-bold text-ink"><IcPlus size={16} className="text-pine-600" /> سجّل قياس اليوم</h3>
              <p className="mt-0.5 text-[10px] text-ink/40">القراءات خارج النطاق تُشعر طبيبك المعالج فورًا</p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {([["bpSys", "الانقباضي"], ["bpDia", "الانبساطي"], ["hr", "النبض"], ["weight", "الوزن"], ["glucose", "السكر"]] as const).map(([k, l]) => (
                  <div key={k}>
                    <label className="field-label">{l}</label>
                    <input type="number" inputMode="decimal" className="field num py-2 text-xs" placeholder="—"
                      value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
                  </div>
                ))}
              </div>
              {err && <p className="anim-scale mt-3 rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
              <div className="mt-4 flex items-center justify-between gap-3">
                <p className="num text-[10px] text-ink/35">{fmtClock(new Date().toISOString())} الآن — وقت مناسب للقياس</p>
                <Btn type="submit" loading={busy} variant="soft"><IcHeartPulse size={15} /> حفظ القياس</Btn>
              </div>
            </form>
          </Reveal>
        )}
      </div>

      {/* charts */}
      {asc.length >= 2 && (
        <>
          <Reveal delay={120}>
            <div className="card p-5">
              <h3 className="font-display mb-4 text-sm font-bold text-ink">ضغط الدم عبر الزمن</h3>
              <VitalsChart labels={labels} unit="ملم" flagged={flags}
                band={{ lo: 90, hi: 140, label: "النطاق الآمن (انقباضي)" }}
                series={[
                  { key: "sys", label: "الانقباضي", color: "#14654c", values: col("bpSys") },
                  { key: "dia", label: "الانبساطي", color: "#2f7fa3", values: col("bpDia") },
                ]} />
            </div>
          </Reveal>
          <div className="grid gap-5 xl:grid-cols-2">
            <Reveal delay={160}>
              <div className="card p-5">
                <h3 className="font-display mb-4 text-sm font-bold text-ink">النبض</h3>
                <VitalsChart labels={labels} unit="نبضة/د" height={180}
                  band={{ lo: 60, hi: 100, label: "طبيعي" }}
                  series={[{ key: "hr", label: "النبض", color: "#e05b45", values: col("hr") }]} />
              </div>
            </Reveal>
            <Reveal delay={200}>
              <div className="card p-5">
                <h3 className="font-display mb-4 text-sm font-bold text-ink">الوزن</h3>
                <VitalsChart labels={labels} unit="كغ" height={180}
                  series={[{ key: "w", label: "الوزن", color: "#dfa32f", values: col("weight") }]} />
              </div>
            </Reveal>
          </div>
          {hasGlucose && (
            <Reveal delay={220}>
              <div className="card p-5">
                <h3 className="font-display mb-4 text-sm font-bold text-ink">سكر الدم الصيامي</h3>
                <VitalsChart labels={labels} unit="مج/دل"
                  band={{ lo: 70, hi: 140, label: "النطاق المستهدف" }}
                  series={[{ key: "g", label: "السكر", color: "#7a4fa3", values: col("glucose") }]} />
              </div>
            </Reveal>
          )}
        </>
      )}
    </div>
  );
}

/* ================= health states tab ================= */

const HS_META: Record<HealthState["status"], { label: string; color: string; bg: string; arrow: string; desc: string }> = {
  stable: { label: "مستقرة", color: "#14654c", bg: "#eff8f2", arrow: "→", desc: "الحالة تحت السيطرة على الخطة الحالية" },
  improving: { label: "في تحسّن", color: "#177a5b", bg: "#ddf0e5", arrow: "↗", desc: "استجابة إيجابية للعلاج — استمرار الخطة" },
  deteriorating: { label: "في تدهور", color: "#dfa32f", bg: "#faf0d9", arrow: "↘", desc: "تتطلب مراجعة الخطة العلاجية قريبًا" },
  critical: { label: "حرجة", color: "#e05b45", bg: "#fdeee9", arrow: "!", desc: "متابعة لصيقة وإشعار عاجل للفريق" },
};

function HealthTab({ patient, states, canEdit, onChanged }: {
  patient: Patient; states: HealthState[]; canEdit: boolean; onChanged: () => void;
}) {
  const { push } = useToast();
  const [form, setForm] = useState(false);
  const [f, setF] = useState({ status: "stable" as HealthState["status"], label: "", note: "" });
  const [busy, setBusy] = useState(false);
  const current = states[0];
  const meta = current ? HS_META[current.status] : null;

  /* trajectory: did it get better or worse across the timeline? */
  const score = { critical: 0, deteriorating: 1, stable: 2, improving: 3 } as const;
  const trend = states.length >= 2 ? score[states[0].status] - score[states[states.length - 1].status] : 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.label.trim()) { push("error", "أدخل وصف الحالة"); return; }
    setBusy(true);
    try {
      await api.addHealthState({ patientId: patient.id, status: f.status, label: f.label.trim(), note: f.note.trim() || undefined });
      push("success", f.status === "critical" ? "سُجّلت حالة حرجة وأُشعر الفريق" : "حُدّثت الحالة الصحية");
      setForm(false); setF({ status: "stable", label: "", note: "" });
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
      {/* current state hero */}
      <Reveal>
        <div className="card h-fit overflow-hidden">
          <div className="pattern-cross p-6" style={{ background: meta ? meta.bg : undefined }}>
            <div className="flex items-center gap-5">
              <span className="anim-float flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white text-3xl font-bold shadow-md" style={{ color: meta?.color }}>
                {meta?.arrow ?? "؟"}
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-ink/45">الحالة الراهنة</p>
                <h3 className="font-display text-2xl font-extrabold leading-8" style={{ color: meta?.color ?? "#13251e" }}>
                  {meta?.label ?? "غير مقيّمة"}
                </h3>
                {current && <p className="truncate text-xs font-semibold text-ink/70">{current.label}</p>}
                {current && <p className="mt-1 text-[10px] text-ink/45 num">آخر تحديث {timeAgo(current.at)}</p>}
              </div>
            </div>
            {meta && (
              <p className="mt-4 rounded-xl bg-white/70 px-4 py-2.5 text-[11px] font-semibold leading-5 text-ink/65 backdrop-blur">
                {meta.desc}
                {trend > 0 && <span className="ms-1 font-bold text-pine-600">— الاتجاه العام يتحسّن</span>}
                {trend < 0 && <span className="ms-1 font-bold text-clay-600">— الاتجاه العام يتراجع</span>}
              </p>
            )}
          </div>
          {canEdit && (
            <div className="p-4">
              {!form ? (
                <Btn variant="dark" className="w-full justify-center" onClick={() => setForm(true)}><IcPlus size={15} /> تسجيل تحديث للحالة</Btn>
              ) : (
                <form onSubmit={submit} className="anim-fade space-y-3 rounded-xl border border-line bg-mist/50 p-4">
                  <div className="grid grid-cols-4 gap-1.5">
                    {(["improving", "stable", "deteriorating", "critical"] as const).map((s) => (
                      <button type="button" key={s} onClick={() => setF({ ...f, status: s })}
                        className={cx("rounded-lg border py-2 text-[10px] font-bold transition-all",
                          f.status === s ? "shadow-sm" : "border-line bg-white text-ink/45 hover:border-pine-200")}
                        style={f.status === s ? { background: HS_META[s].bg, color: HS_META[s].color, borderColor: HS_META[s].color } : undefined}>
                        {HS_META[s].arrow} {HS_META[s].label}
                      </button>
                    ))}
                  </div>
                  <input className="field" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="وصف الحالة — مثال: ضغط منضبط على العلاج" />
                  <input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="ملاحظة (اختياري)" />
                  <div className="flex justify-end gap-2">
                    <Btn type="button" variant="ghost" onClick={() => setForm(false)}>إلغاء</Btn>
                    <Btn type="submit" loading={busy}><IcCheck size={14} /> حفظ</Btn>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </Reveal>

      {/* trajectory timeline */}
      <Reveal delay={80}>
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h3 className="font-display text-sm font-bold text-ink">مسار الحالة عبر الزمن</h3>
            <Tag tone="mist"><span className="num">{states.length}</span> تحديث</Tag>
          </div>
          {states.length === 0 ? (
            <Empty icon={<IcPulse size={24} />} title="لا تحديثات بعد" hint={canEdit ? "سجّل أول تقييم سريري للحالة" : "يحدّث الطبيب الحالة بعد كل تقييم"} />
          ) : (
            <div className="p-5">
              <div className="relative ms-3 space-y-5 border-s-2 border-line ps-6">
                {states.map((s, i) => {
                  const m = HS_META[s.status];
                  return (
                    <div key={s.id} className="anim-fade relative" style={{ animationDelay: `${i * 70}ms` }}>
                      <span className="absolute -start-[31px] top-1 flex h-4 w-4 items-center justify-center rounded-full border-[3px] border-white shadow"
                        style={{ background: m.color }}>
                        {i === 0 && <span className="h-full w-full animate-ping rounded-full opacity-30" style={{ background: m.color }} />}
                      </span>
                      <div className={cx("rounded-xl border p-4 transition hover:shadow-md", i === 0 ? "border-pine-200 bg-pine-50/50 shadow-sm" : "border-line bg-white")}>
                        <div className="flex flex-wrap items-center gap-2">
                          <Tag tone={s.status === "critical" ? "clay" : s.status === "deteriorating" ? "honey" : "pine"}>{m.arrow} {m.label}</Tag>
                          {i === 0 && <Tag tone="sea">الحالي</Tag>}
                          <span className="num ms-auto text-[10px] text-ink/40">{timeAgo(s.at)}</span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-ink">{s.label}</p>
                        {s.note && <p className="mt-0.5 text-[11px] leading-5 text-ink/55">{s.note}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Reveal>
    </div>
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
  const [vitals, setVitals] = useState<VitalsLog[]>([]);
  const [health, setHealth] = useState<HealthState[]>([]);
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [addingRecord, setAddingRecord] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const doctorName = useMemo(() => {
    const m = new Map(staff.map((s) => [s.id, s.name]));
    return (docId: string) => m.get(docId) ?? "طبيب";
  }, [staff]);

  const reload = () => {
    setLoading(true);
    Promise.all([api.listPatients(), api.listRecords(id), api.listPrescriptions(), api.listAppointments(), api.listStaff(), api.listVitals(id), api.listHealthStates(id)])
      .then(([ps, rs, rx, ap, st, vt, hs]) => {
        setPatient(ps.find((p) => p.id === id) ?? null);
        setRecords(rs); setRxs(rx.filter((r) => r.patientId === id));
        setAppts(ap.filter((a) => a.patientId === id).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)));
        setStaff(st); setVitals(vt); setHealth(hs); setLoading(false);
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
    { key: "health", label: "الحالة الصحية", count: health.length },
    { key: "ai", label: "الذكاء السريري", count: 0 },
    { key: "vitals", label: "قياساتي", count: vitals.length },
    { key: "labs", label: "المختبر", count: 0 },
    { key: "records", label: "السجلات الطبية", count: records.length },
    { key: "rx", label: "الوصفات", count: rxs.length },
    { key: "appts", label: "المواعيد", count: appts.length },
  ];

  const startChat = async () => {
    if (!patient.userId) return;
    const convId = await api.getOrCreateConversation(patient.userId);
    nav({ page: "messages", param: convId });
  };

  const doFhir = async () => {
    try {
      const bundle = await api.exportFhir(patient.id);
      download(`nabd-fhir-${patient.id}.json`, JSON.stringify(bundle, null, 2), "application/fhir+json");
      push("success", `صُدّر الملف — ${String(bundle.total)} موردًا بصيغة FHIR R4`);
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر التصدير");
    }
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
              <Btn variant="outline" onClick={() => setReportOpen(true)}><IcPrinter size={15} /> تقرير للطباعة</Btn>
              <Btn variant="outline" onClick={() => void doFhir()} title="تصدير الملف بصيغة HL7 FHIR R4 للتكامل مع الأنظمة الصحية"><IcFile size={15} /> تصدير FHIR</Btn>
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

      {tab === "ai" && (
        <Reveal delay={140}>
          <AIView patientId={patient.id} />
        </Reveal>
      )}

      {tab === "vitals" && (
        <VitalsTab patient={patient} vitals={vitals} isSelf={user!.role === "patient" && patient.userId === user!.id} onAdded={() => void reload()} />
      )}

      {tab === "labs" && (
        <Reveal delay={140}>
          <LabResults patient={patient} doctorName={doctorName} canReport={user!.role !== "patient"} onChanged={() => void reload()} />
        </Reveal>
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

      {reportOpen && (
        <PrintReport
          patient={patient}
          rxs={rxs}
          records={records}
          vitals={vitals}
          doctorName={doctorName}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}


