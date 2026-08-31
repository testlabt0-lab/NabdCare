/**
 * Nabd — clinical intelligence engine (server-side port).
 * Deterministic, explainable analysis — mirrors the frontend engine in
 * src/lib/ai.ts + src/lib/interactions.ts so both modes produce identical output.
 */

/* ================= shared date helpers ================= */

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => isoDate(new Date());
export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDate(d);
}
export const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("ar-u-nu-latn", { day: "numeric", month: "long" }).format(new Date(iso + "T12:00:00"));
export function ageOf(birthISO: string): number {
  const b = new Date(birthISO + "T12:00:00");
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

/* ================= drug knowledge base ================= */

export type InteractionSeverity = "severe" | "moderate" | "mild";
export interface InteractionHit {
  kind: "pair" | "allergy"; drugA: string; drugB: string;
  severity: InteractionSeverity; mechanism: string; recommendation: string;
}
export interface InteractionResult {
  hits: InteractionHit[]; allergyHits: InteractionHit[]; drugsChecked: string[]; checkedAt: string;
}

const DRUG_DB: { name: string; allergyClass?: string }[] = [
  { name: "أملوديبين" }, { name: "أتورفاستاتين" }, { name: "أسبرين", allergyClass: "أسبرين" },
  { name: "أسبرين أطفال", allergyClass: "أسبرين" }, { name: "كلوبيدوغريل" }, { name: "وارفارين" },
  { name: "ميتفورمين" }, { name: "غليكلازيد" }, { name: "ليفوثيروكسين" }, { name: "أوميبرازول" },
  { name: "أموكسيسيلين", allergyClass: "بنسلين" }, { name: "سيفترياكسون", allergyClass: "بنسلين" },
  { name: "إيبوبروفين", allergyClass: "أسبرين" }, { name: "ديكلوفيناك", allergyClass: "أسبرين" },
  { name: "باراسيتامول" }, { name: "ميتوبرولول" }, { name: "لوسارتان" }, { name: "إنالابريل" },
  { name: "سبيرونولاكتون" }, { name: "فوروسيميد" }, { name: "سالبوتامول" }, { name: "بوديزونيد" },
  { name: "سيتريزين" }, { name: "أميودارون" }, { name: "ديغوكسين" }, { name: "سيبروفلوكساسين" },
  { name: "أزيتروميسين" }, { name: "كلاريثروميسين" }, { name: "ترامادول" }, { name: "سيرترالين" },
  { name: "غابابنتين" },
];

const PAIRS: [string, string, InteractionSeverity, string, string][] = [
  ["وارفارين", "أسبرين", "severe", "تراكب مضاد للتخثر مع مضاد صفائح يضاعف خطر النزيف", "تجنب الجمع إلا بداعي طبي قاطع؛ أقل جرعة أسبرين مع مراقبة INR دوريًا"],
  ["وارفارين", "إيبوبروفين", "severe", "NSAID يثبط الصفائح ويقرح المعدة ويرفع الوارفارين", "ممنوع الجمع — استخدم باراسيتامول كمسكن بديل"],
  ["وارفارين", "ديكلوفيناك", "severe", "ارتفاع خطر النزيف مع تأثر وظائف الكلى", "ممنوع الجمع — راجع خطة تسكين الألم"],
  ["وارفارين", "أميودارون", "severe", "أميودارون يثبط استقلاب الوارفارين فيرتفع INR", "خفض جرعة الوارفارين 30–50٪ ومراقبة INR أسبوعيًا"],
  ["أميودارون", "ديغوكسين", "severe", "أميودارون يرفع مستوى الديغوكسين حتى الضعف", "خفض جرعة الديغوكسين للنصف وقياس مستواه خلال أسبوع"],
  ["أميودارون", "سيبروفلوكساسين", "severe", "إطالة مشتركة لفترة QT — خطر اضطراب نظم", "ممنوع الجمع — اختر مضادًا حيويًا آخر"],
  ["أميودارون", "أزيتروميسين", "severe", "إطالة فترة QT تزداد بالتزامن", "تجنب الجمع؛ تخطيط قلب ومراقبة عند الضرورة القصوى"],
  ["سيرترالين", "ترامادول", "severe", "تراكم سيروتونيني — خطر متلازمة السيروتونين", "ممنوع الجمع — استبدل المسكن أو مضاد الاكتئاب"],
  ["إنالابريل", "سبيرونولاكتون", "severe", "احتباس بوتاسيوم مزدوج — فرط بوتاسيوم", "تجنب الجمع أو جرعات منخفضة مع مراقبة البوتاسيوم"],
  ["كلاريثروميسين", "ديغوكسين", "severe", "تثبيط P-glycoprotein يرفع الديغوكسين لمستويات سامة", "تجنب الجمع أو قياس مستوى الديغوكسين وخفض جرعته"],
  ["كلوبيدوغريل", "أوميبرازول", "moderate", "أوميبرازول يثبط CYP2C19 فيقل فعالية كلوبيدوغريل", "استبدل بمثبط مضخة آخر (بانتوبرازول) خاصة بعد الدعامات"],
  ["أسبرين", "إيبوبروفين", "moderate", "إيبوبروفين يزاحم الأسبرين على الصفائح", "فارق ساعتين بين الجرعتين (الأسبرين أولًا) أو استبدل المسكن"],
  ["غليكلازيد", "أسبرين", "moderate", "الأسبرين يزاحم ارتباط السلفونيل يوريا — هبوط سكر", "راقب سكر الدم ونبّه المريض لأعراض الهبوط"],
  ["كلاريثروميسين", "أتورفاستاتين", "moderate", "تثبيط CYP3A4 يرفع الستاتين — خطر انحلال عضلي", "أوقف الستاتين مؤقتًا خلال كورس المضاد أو استخدم أزيتروميسين"],
  ["سبيرونولاكتون", "لوسارتان", "moderate", "حاصر الأنجيوتنسين مع مدر حافظ للبوتاسيوم", "قياس البوتاسيوم ووظائف الكلى خلال أسبوع من البدء"],
  ["لوسارتان", "ديكلوفيناك", "moderate", "NSAID يقلل تأثير خافض الضغط ويؤذي الكلى", "راقب الضغط والكلى؛ استخدم باراسيتامول عند الإمكان"],
  ["فوروسيميد", "ديغوكسين", "moderate", "نقص البوتاسيوم يضاعف سمية الديغوكسين", "مكمل بوتاسيوم وقياس مستواه مع مراقبة علامات السمية"],
  ["ميتوبرولول", "أميودارون", "moderate", "تثبيط مشترك للعقدة الجيبية — بطء قلب", "تخطيط قلب عند البدء وضبط الجرعتين"],
  ["غابابنتين", "ترامادول", "moderate", "تثبيط عصبي مركزي مشترك — نعاس واكتئاب تنفسي", "ابدأ بأقل جرعة وحذّر من القيادة"],
  ["باراسيتامول", "وارفارين", "mild", "استخدام منتظم يرفع INR بشكل طفيف", "آمن للاستخدام القصير؛ راقب INR عند الاستخدام اليومي المتواصل"],
  ["ليفوثيروكسين", "أوميبرازول", "mild", "خفض حموضة المعدة يقلل امتصاص الهرمون", "فارق 4 ساعات بين الجرعتين وقياس TSH بعد 6 أسابيع"],
  ["سالبوتامول", "ميتوبرولول", "moderate", "حاصر بيتا يعاكس موسّع القصبات", "فضّل حاصر بيتا انتقائيًا (بيسوبرولول) عند مرضى الربو"],
];

const ALLERGY_MAP: Record<string, string> = {
  "بنسلين": "بنسلين", "البنسلين": "بنسلين", "أسبرين": "أسبرين", "الأسبرين": "أسبرين",
  "مسكنات": "أسبرين", "مضادات الالتهاب غير الستيرويدية": "أسبرين",
};

const norm = (s: string) => s.trim().replace(/[\u064B-\u0652]/g, "");
const matchDrug = (input: string) => {
  const n = norm(input);
  if (n.length < 3) return null;
  return DRUG_DB.find((d) => norm(d.name).includes(n) || n.includes(norm(d.name))) ?? null;
};
const pairHit = (a: string, b: string) =>
  PAIRS.find(
    ([x, y]) =>
      ((x.includes(a) || a.includes(x)) && (y.includes(b) || b.includes(y))) ||
      ((x.includes(b) || b.includes(x)) && (y.includes(a) || a.includes(y)))
  );

export function evaluateInteractions(drugNames: string[], allergies: string[] = []): InteractionResult {
  const hits: InteractionHit[] = [];
  const allergyHits: InteractionHit[] = [];
  const drugs = drugNames.map((d) => norm(d)).filter(Boolean);
  for (let i = 0; i < drugs.length; i++) {
    const di = matchDrug(drugs[i]);
    if (di?.allergyClass) {
      for (const al of allergies) {
        const cls = ALLERGY_MAP[norm(al)];
        if (cls && cls === di.allergyClass) {
          allergyHits.push({
            kind: "allergy", drugA: di.name, drugB: `حساسية ${al}`, severity: "severe",
            mechanism: `المريض لديه حساسية مسجلة من «${al}» والدواء من عائلة ${di.allergyClass}`,
            recommendation: "ممنوع الصرف — اختر بديلًا من عائلة أخرى ووثّق التنبيه",
          });
        }
      }
    }
    for (let j = i + 1; j < drugs.length; j++) {
      const dj = matchDrug(drugs[j]);
      if (!di || !dj) continue;
      const p = pairHit(di.name, dj.name);
      if (p) hits.push({ kind: "pair", drugA: di.name, drugB: dj.name, severity: p[2], mechanism: p[3], recommendation: p[4] });
    }
  }
  return { hits, allergyHits, drugsChecked: drugs, checkedAt: new Date().toISOString() };
}

/* ================= minimal domain shapes ================= */

export interface IPatient {
  name: string; birthDate: string; city: string; bloodType: string; insurance: string;
  chronic: string[]; allergies: string[];
}
export interface IRecord { date: string; diagnosis: string; doctorId: string }
export interface IPrescription { status: string; items: { name: string }[] }
export interface IVital { bpSys?: number | null; bpDia?: number | null; hr?: number | null; weight?: number | null; glucose?: number | null; recordedAt: string }
export interface IHealth { status: string; label: string }
export interface IAppt { status: string; date: string }
export interface IBranch { name: string; city: string }

export interface RiskItem { level: "high" | "medium" | "low"; text: string }
export interface TrendItem { label: string; direction: "up" | "down" | "flat"; delta: string; good: boolean }
export interface PatientInsight {
  oneLiner: string; paragraphs: string[]; risks: RiskItem[]; trends: TrendItem[];
  careScore: number; generatedAt: string;
}

/* ================= patient analysis ================= */

export function analyzePatient(
  patient: IPatient, records: IRecord[], rxs: IPrescription[], vitals: IVital[],
  health: IHealth[], appts: IAppt[], doctorName: (id: string) => string
): PatientInsight {
  const risks: RiskItem[] = [];
  const trends: TrendItem[] = [];
  const paragraphs: string[] = [];

  const activeRx = rxs.filter((r) => r.status === "active");
  const meds = activeRx.flatMap((r) => r.items.map((i) => i.name));
  const latestHealth = health[0];
  const recs = [...records].sort((a, b) => b.date.localeCompare(a.date));
  const vts = [...vitals].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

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

  const bp = vts.filter((v) => v.bpSys != null).slice(0, 4).reverse() as { bpSys: number; bpDia: number | null; hr: number | null }[];
  let bpDelta = 0;
  if (bp.length >= 2) {
    bpDelta = bp[bp.length - 1].bpSys - bp[0].bpSys;
    trends.push({
      label: "الضغط الانقباضي",
      direction: bpDelta > 3 ? "up" : bpDelta < -3 ? "down" : "flat",
      delta: `${bpDelta > 0 ? "+" : ""}${bpDelta} ملم زئبق عبر ${bp.length} قياسات`,
      good: bpDelta <= 0,
    });
    if (bpDelta > 5) risks.push({ level: "medium", text: `الضغط في صعود (+${bpDelta}) خلال القياسات الأخيرة` });
  }
  const lastSys = bp.length ? bp[bp.length - 1].bpSys : undefined;
  if (lastSys && lastSys >= 140) risks.push({ level: lastSys >= 160 ? "high" : "medium", text: `آخر قياس ضغط ${lastSys}/${bp[bp.length - 1].bpDia} فوق الهدف (<130/85)` });

  const gluc = vts.filter((v) => v.glucose != null);
  if (gluc.length) {
    const g = gluc[0].glucose ?? 0;
    if (g >= 180) risks.push({ level: g >= 250 ? "high" : "medium", text: `سكر صيامي ${g} — أعلى من الهدف (80–130)` });
    if (gluc.length >= 2) {
      const d = g - (gluc[gluc.length - 1].glucose ?? g);
      trends.push({ label: "السكر الصيامي", direction: d > 5 ? "up" : d < -5 ? "down" : "flat", delta: `${d > 0 ? "+" : ""}${d} مغ/دل`, good: d <= 0 });
    }
  }
  const wt = vts.filter((v) => v.weight != null);
  if (wt.length >= 2) {
    const d = (wt[0].weight ?? 0) - (wt[wt.length - 1].weight ?? 0);
    trends.push({ label: "الوزن", direction: d > 0.5 ? "up" : d < -0.5 ? "down" : "flat", delta: `${d > 0 ? "+" : ""}${d.toFixed(1)} كغ`, good: Math.abs(d) < 2 });
  }

  const cancelled = appts.filter((a) => a.status === "cancelled").length;
  const attended = appts.filter((a) => a.status === "completed").length;
  if (cancelled >= 2) risks.push({ level: "low", text: `${cancelled} مواعيد ملغاة — قد يؤثر على استمرارية المتابعة` });

  let score = 100;
  score -= risks.filter((r) => r.level === "high").length * 22;
  score -= risks.filter((r) => r.level === "medium").length * 10;
  score -= risks.filter((r) => r.level === "low").length * 4;
  if (vts.length === 0) { score -= 10; risks.push({ level: "low", text: "لا قياسات منزلية مسجلة — اطلب من المريض تسجيل ضغطه أسبوعيًا" }); }
  score = Math.max(8, Math.min(100, score));

  const age = ageOf(patient.birthDate.slice(0, 10));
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
      `آخر زيارة موثقة في ${fmtDate(recs[0].date.slice(0, 10))} لدى ${doctorName(recs[0].doctorId)} بتشخيص «${recs[0].diagnosis}»` +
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
  title: string; period: string;
  kpis: { label: string; value: string }[];
  paragraphs: string[]; generatedAt: string;
}

export function weeklyReport(
  branch: IBranch | null, patients: IPatient[], appts: IAppt[], health: IHealth[], casesCount: number
): WeeklyReport {
  const t = todayISO();
  const from = addDaysISO(-6);
  const week = appts.filter((a) => a.date.slice(0, 10) >= from && a.date.slice(0, 10) <= t);
  const completed = week.filter((a) => a.status === "completed").length;
  const cancelled = week.filter((a) => a.status === "cancelled").length;
  const cancelRate = week.length ? Math.round((cancelled / week.length) * 100) : 0;
  const upcoming = appts.filter((a) => a.date.slice(0, 10) > t && (a.status === "confirmed" || a.status === "pending")).length;
  const atRisk = health.filter((h) => h.status === "critical" || h.status === "deteriorating").length;
  const newPatients = patients.filter((p: any) => (p.createdAt ?? "").slice(0, 10) >= from).length;

  const byDay = new Map<string, number>();
  week.forEach((a) => byDay.set(a.date.slice(0, 10), (byDay.get(a.date.slice(0, 10)) ?? 0) + 1));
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

  return { title: `التقرير التشغيلي الأسبوعي — ${scope}`, period: `${fmtDate(from)} إلى ${fmtDate(t)}`, kpis, paragraphs, generatedAt: new Date().toISOString() };
}
