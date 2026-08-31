/**
 * Nabd — clinical intelligence engine.
 * Deterministic, explainable analysis over the patient's real records:
 * Arabic narrative summary, risk flags, trends, and a care-adherence score.
 * Also produces the branch-level weekly operations report.
 */
import type { Appointment, Branch, HealthState, MedicalRecord, Patient, Prescription, VitalsLog } from "./types";
import { evaluateInteractions } from "./interactions";
import { addDaysISO, ageOf, fmtDate, todayISO } from "./utils";

export interface RiskItem { level: "high" | "medium" | "low"; text: string }
export interface TrendItem { label: string; direction: "up" | "down" | "flat"; delta: string; good: boolean }

export interface PatientInsight {
  oneLiner: string;
  paragraphs: string[];
  risks: RiskItem[];
  trends: TrendItem[];
  careScore: number;
  generatedAt: string;
}

export function analyzePatient(
  patient: Patient,
  records: MedicalRecord[],
  rxs: Prescription[],
  vitals: VitalsLog[],
  health: HealthState[],
  appts: Appointment[],
  doctorName: (id: string) => string
): PatientInsight {
  const risks: RiskItem[] = [];
  const trends: TrendItem[] = [];
  const paragraphs: string[] = [];

  const activeRx = rxs.filter((r) => r.status === "active");
  const meds = activeRx.flatMap((r) => r.items.map((i) => i.name));
  const latestHealth = health[0];
  const recs = [...records].sort((a, b) => b.date.localeCompare(a.date));
  const vts = [...vitals].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  /* ---------- safety ---------- */
  const rxCheck = evaluateInteractions(meds, patient.allergies);
  rxCheck.allergyHits.forEach((h) =>
    risks.push({ level: "high", text: `حساسية مسجلة (${h.drugB}) تتعارض مع ${h.drugA} — ${h.recommendation}` })
  );
  rxCheck.hits.forEach((h) =>
    risks.push({ level: h.severity === "severe" ? "high" : h.severity === "moderate" ? "medium" : "low", text: `${h.drugA} ↔ ${h.drugB}: ${h.recommendation}` })
  );
  if (meds.length >= 5) risks.push({ level: "medium", text: `تعدد دوائي (${meds.length} مستحضرات نشطة) — راجع ضرورة كل مستحضر` });
  if (latestHealth?.status === "critical") risks.push({ level: "high", text: `الحالة مصنّفة حرجة: ${latestHealth.label}` });
  if (latestHealth?.status === "deteriorating") risks.push({ level: "medium", text: `اتجاه متدهور مسجّل: ${latestHealth.label}` });

  /* ---------- vitals trends ---------- */
  const bp = vts.filter((v) => v.bpSys !== undefined).slice(0, 4).reverse();
  let bpDelta = 0;
  if (bp.length >= 2) {
    bpDelta = (bp[bp.length - 1].bpSys ?? 0) - (bp[0].bpSys ?? 0);
    trends.push({
      label: "الضغط الانقباضي",
      direction: bpDelta > 3 ? "up" : bpDelta < -3 ? "down" : "flat",
      delta: `${bpDelta > 0 ? "+" : ""}${bpDelta} ملم زئبق عبر ${bp.length} قياسات`,
      good: bpDelta <= 0,
    });
    if (bpDelta > 5) risks.push({ level: "medium", text: `الضغط في صعود (${bpDelta > 0 ? "+" : ""}${bpDelta}) خلال القياسات الأخيرة` });
  }
  const lastSys = bp.length ? bp[bp.length - 1].bpSys : undefined;
  if (lastSys && lastSys >= 140) risks.push({ level: lastSys >= 160 ? "high" : "medium", text: `آخر قياس ضغط ${lastSys}/${bp[bp.length - 1].bpDia} فوق الهدف (<130/85)` });

  const gluc = vts.filter((v) => v.glucose !== undefined);
  if (gluc.length) {
    const g = gluc[0].glucose ?? 0;
    if (g >= 180) risks.push({ level: g >= 250 ? "high" : "medium", text: `سكر صيامي ${g} — أعلى من الهدف (80–130)` });
    if (gluc.length >= 2) {
      const d = g - (gluc[gluc.length - 1].glucose ?? g);
      trends.push({ label: "السكر الصيامي", direction: d > 5 ? "up" : d < -5 ? "down" : "flat", delta: `${d > 0 ? "+" : ""}${d} مغ/دل`, good: d <= 0 });
    }
  }
  const wt = vts.filter((v) => v.weight !== undefined);
  if (wt.length >= 2) {
    const d = (wt[0].weight ?? 0) - (wt[wt.length - 1].weight ?? 0);
    trends.push({ label: "الوزن", direction: d > 0.5 ? "up" : d < -0.5 ? "down" : "flat", delta: `${d > 0 ? "+" : ""}${d.toFixed(1)} كغ`, good: Math.abs(d) < 2 });
  }

  /* ---------- adherence ---------- */
  const cancelled = appts.filter((a) => a.status === "cancelled").length;
  const attended = appts.filter((a) => a.status === "completed").length;
  if (cancelled >= 2) risks.push({ level: "low", text: `${cancelled} مواعيد ملغاة — قد يؤثر على استمرارية المتابعة` });

  let score = 100;
  score -= risks.filter((r) => r.level === "high").length * 22;
  score -= risks.filter((r) => r.level === "medium").length * 10;
  score -= risks.filter((r) => r.level === "low").length * 4;
  if (vts.length === 0) { score -= 10; risks.push({ level: "low", text: "لا قياسات منزلية مسجلة — اطلب من المريض تسجيل ضغطه أسبوعيًا" }); }
  score = Math.max(8, Math.min(100, score));

  /* ---------- narrative ---------- */
  const age = ageOf(patient.birthDate);
  paragraphs.push(
    `${patient.name}، ${age} سنة من ${patient.city}` +
    (patient.chronic.length ? `، يتابع ${patient.chronic.join(" و")}` : "") +
    (patient.allergies.length ? `. تنبيه حساسية فعال: ${patient.allergies.join("، ")}` : ". لا حساسيات دوائية مسجلة.") +
    ` فصيلة الدم ${patient.bloodType} تحت ${patient.insurance}.`
  );

  if (bp.length) {
    const last = bp[bp.length - 1];
    const trendTxt = bpDelta < -3 ? "في تحسن تدريجي" : bpDelta > 3 ? "في ارتفاع ملحوظ" : "مستقر نسبيًا";
    paragraphs.push(
      `آخر قياس منزلي ${last.bpSys}/${last.bpDia} بنبض ${last.hr ?? "—"} — الاتجاه ${trendTxt}. ` +
      (lastSys && lastSys < 135 ? "القراءات ضمن نطاق السيطرة وفق آخر تعديل علاجي." : "القراءات ما زالت فوق الهدف وتستدعي مراجعة الخطة.")
    );
  }

  if (meds.length) {
    paragraphs.push(
      `الخطة العلاجية الحالية ${meds.length} مستحضرات عبر ${activeRx.length} وصفة سارية` +
      (rxCheck.hits.length || rxCheck.allergyHits.length
        ? `، ورصد الفاحص ${rxCheck.hits.length + rxCheck.allergyHits.length} تنبيه تفاعل يتطلب مراجعة قبل الصرف.`
        : "، ولا تفاعلات دوائية معروفة بينها أو مع الحساسيات المسجلة.")
    );
  }

  if (recs[0]) {
    paragraphs.push(
      `آخر زيارة موثقة في ${fmtDate(recs[0].date)} لدى ${doctorName(recs[0].doctorId)} بتشخيص «${recs[0].diagnosis}»` +
      (attended || cancelled ? `، مع ${attended} زيارة مكتملة${cancelled ? ` و${cancelled} ملغاة` : ""} في السجل.` : ".")
    );
  }

  const recLines: string[] = [];
  if (lastSys && lastSys >= 140) recLines.push("تكثيف المراقبة المنزلية للضغط وإحضار السجل في الزيارة القادمة");
  if (gluc.length && (gluc[0].glucose ?? 0) >= 180) recLines.push("مراجعة جرعة علاج السكري مع سحب هيموغلوبين سكري");
  if (rxCheck.hits.length + rxCheck.allergyHits.length > 0) recLines.push("معالجة تنبيهات التفاعل الدوائي قبل تجديد الوصفات");
  if (latestHealth && (latestHealth.status === "stable" || latestHealth.status === "improving") && recLines.length === 0)
    recLines.push("الاستمرار على الخطة الحالية مع المتابعة الدورية المعتادة");
  if (recLines.length) paragraphs.push("التوصيات: " + recLines.join("؛ ") + ".");

  const oneLiner =
    latestHealth?.status === "critical" ? "حالة حرجة — تدخل عاجل مطلوب" :
    latestHealth?.status === "deteriorating" ? "اتجاه متدهور — راجع الخطة هذا الأسبوع" :
    risks.some((r) => r.level === "high") ? "تنبيهات سلامة عالية تحتاج مراجعة" :
    latestHealth?.status === "improving" ? "تحسن مستمر — واصل الخطة" :
    "مستقر — متابعة دورية";

  return { oneLiner, paragraphs, risks, trends, careScore: score, generatedAt: new Date().toISOString() };
}

/* ================= branch weekly report ================= */

export interface WeeklyReport {
  title: string;
  period: string;
  kpis: { label: string; value: string }[];
  paragraphs: string[];
  generatedAt: string;
}

export function weeklyReport(
  branch: Branch | null,
  patients: Patient[],
  appts: Appointment[],
  health: HealthState[],
  casesCount: number
): WeeklyReport {
  const t = todayISO();
  const from = addDaysISO(-6);
  const week = appts.filter((a) => a.date >= from && a.date <= t);
  const completed = week.filter((a) => a.status === "completed").length;
  const cancelled = week.filter((a) => a.status === "cancelled").length;
  const cancelRate = week.length ? Math.round((cancelled / week.length) * 100) : 0;
  const upcoming = appts.filter((a) => a.date > t && (a.status === "confirmed" || a.status === "pending")).length;
  const atRisk = health.filter((h) => h.status === "critical" || h.status === "deteriorating").length;
  const newPatients = patients.filter((p) => p.createdAt.slice(0, 10) >= addDaysISO(-6)).length;

  /* busiest day */
  const byDay = new Map<string, number>();
  week.forEach((a) => byDay.set(a.date, (byDay.get(a.date) ?? 0) + 1));
  const busiest = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0];

  const scope = branch ? branch.name : "كامل الفروع";
  const kpis = [
    { label: "مواعيد الأسبوع", value: String(week.length) },
    { label: "مكتملة", value: String(completed) },
    { label: "نسبة الإلغاء", value: `${cancelRate}٪` },
    { label: "مرضى جدد", value: String(newPatients) },
    { label: "حالات تحت الخطر", value: String(atRisk) },
    { label: "مواعيد قادمة", value: String(upcoming) },
  ];

  const paragraphs = [
    `سجّل ${scope} ${week.length} موعدًا خلال الأيام السبعة الماضية، اكتمل منها ${completed} وأُلغي ${cancelled} بنسبة إلغاء ${cancelRate}٪` +
    (cancelRate > 20 ? " — النسبة مرتفعة وتستدعي تفعيل التذكيرات والتأكيد الهاتفي." : "، وهي ضمن النطاق الصحي المستهدف (أقل من 20٪)."),
    busiest
      ? `بلغ الضغط ذروته يوم ${fmtDate(busiest[0])} بـ${busiest[1]} موعدًا؛ يُوصى بموازنة الجدول أو فتح فترات إضافية في ذلك اليوم.`
      : "لا بيانات مواعيد كافية خلال الأسبوع لاستخلاص نمط الذروة.",
    `يوجد حاليًا ${atRisk} مريضًا بتصنيف حرج أو متدهور${casesCount ? `، و${casesCount} حالة سريرية مفتوحة` : ""} — تُعرض تفاصيلها في لوحة الحالات مع أولوياتها.`,
    `انضم ${newPatients} مرضى جدد هذا الأسبوع${branch ? ` إلى فرع ${branch.city}` : ""}، ويبلغ إجمالي الملفات ${patients.length}. قادم الأيام يحمل ${upcoming} موعدًا مجدولًا مسبقًا.`,
  ];

  return {
    title: `التقرير التشغيلي الأسبوعي — ${scope}`,
    period: `${fmtDate(from)} إلى ${fmtDate(t)}`,
    kpis,
    paragraphs,
    generatedAt: new Date().toISOString(),
  };
}
