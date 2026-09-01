import { useMemo, useRef, useState } from "react";
import { cx } from "../lib/utils";
import { Reveal, Tag, useToast } from "../components/ui";
import { IcCheck, IcChevD, IcCpu, IcGitBranch, IcHeart, IcHeartPulse, IcRoute, IcShieldCheck, IcSmartphone, IcStetho, IcUsers } from "../components/icons";

/* ================= data ================= */

type Domain = "clinical" | "experience" | "ai" | "security" | "mobile";

const DOMAINS: Record<Domain, { label: string; color: string; bg: string }> = {
  clinical: { label: "سريري", color: "#14654c", bg: "bg-pine-50 text-pine-700 border-pine-200" },
  experience: { label: "تجربة المريض", color: "#2f7fa3", bg: "bg-sea-50 text-sea-700 border-sea-500/30" },
  ai: { label: "ذكاء وبيانات", color: "#b3652e", bg: "bg-honey-50 text-honey-700 border-honey-500/40" },
  security: { label: "أمان وامتثال", color: "#a83c2b", bg: "bg-clay-50 text-clay-600 border-clay-500/30" },
  mobile: { label: "تطبيقات الجوال", color: "#7a4fa3", bg: "bg-[#f3ecfa] text-[#7a4fa3] border-[#7a4fa3]/25" },
};

interface Feature {
  id: string; title: string; domain: Domain; release: number;
  impact: number; effort: number; weeks: number;
  summary: string; value: string; tech: string[]; deps?: string[];
}

const RELEASES = [
  { n: 1, title: "العمق السريري", quarter: "الربع الثالث 2026", tone: "من نَبض سريري إلى نَبض موثّق" },
  { n: 2, title: "تجربة المريض", quarter: "الربع الرابع 2026", tone: "المريض شريك لا زائر" },
  { n: 3, title: "الذكاء السريري", quarter: "الربع الأول 2027", tone: "بيانات اليوم قرارات الغد" },
  { n: 4, title: "أمان وتوسّع", quarter: "الربع الثاني 2027", tone: "من عيادة إلى منصة" },
];

const FEATURES: Feature[] = [
  { id: "wasfaty", title: "الوصفة الإلكترونية الموحّدة", domain: "clinical", release: 1, impact: 5, effort: 4, weeks: 6,
    summary: "ربط إصدار الوصفات بمنصة «وصفتي» الصحية مع QR للصرف من الصيدليات وتتبع حالة الصرف.",
    value: "يلغي الوصفات الورقية المفقودة، ويرفع الامتثال التنظيمي، ويعطي الطبيب رؤية اكتمال العلاج.",
    tech: ["SFDA API", "HL7 FHIR R4", "QR الديناميكي"] },
  { id: "interactions", title: "فاحص التفاعلات الدوائية", domain: "clinical", release: 0, impact: 5, effort: 3, weeks: 4,
    summary: "تحذير فوري قبل توقيع الوصفة عند تعارض دواء مع حساسية مسجلة أو دواء آخر في ملف المريض.",
    value: "يمنع أخطاء الدواء الضارة — أكثر سبب قابل للتجنب لدخول الطوارئ.",
    tech: ["قاعدة تفاعلات محلية", "تدقيق الفحوص", "حظر الصرف الشديد"] },
  { id: "vitals", title: "خط العلامات الحيوي", domain: "clinical", release: 0, impact: 4, effort: 2, weeks: 3,
    summary: "رسوم ضغط/سكر/وزن عبر الزمن مع نطاقات طبيعية ملوّنة، وإدخال ذاتي للمريض من بوابته بين الزيارات.",
    value: "قرارات مبنية على منحنى لا على قراءة يوم الزيارة فقط.",
    tech: ["TimescaleDB", "رسوم تفاعلية", "تنبيهات عتبة"] },
  { id: "labs", title: "استيراد نتائج المختبر", domain: "clinical", release: 1, impact: 4, effort: 4, weeks: 5,
    summary: "استقبال نتائج التحاليل آليًا (HL7/FHIR) من المختبرات المتعاقدة مع تظليل القيم الشاذة وربطها بالسجل.",
    value: "لا مزيد من إعادة التحاليل لأن النتيجة «ضاعت» — الملف يصبح المصدر الوحيد للحقيقة.",
    tech: ["HL7v2", "FHIR DiagnosticReport", "قواعد المرجعيات"] },

  { id: "selfbook", title: "حجز ذاتي بفترات حية", domain: "experience", release: 0, impact: 5, effort: 3, weeks: 4,
    summary: "المريض يرى فترات الطبيب المتاحة لحظيًا ويحجز ويؤجل بنفسه، مع قفل الفترات المنتهية فورًا.",
    value: "يخفض مكالمات الاستقبال ~40٪ ويملأ الجدول خارج ساعات الدوام.",
    tech: ["قفل تفاؤلي", "منطقة زمنية", "قوائم انتظار"] },
  { id: "reminders", title: "تذكيرات واتساب ورسائل", domain: "experience", release: 0, impact: 4, effort: 2, weeks: 2,
    summary: "تذكير قبل 24 ساعة وقبل ساعتين مع رابط تأكيد/إلغاء بضغطة واحدة، وتتبع نسب الحضور.",
    value: "خفض الغياب بلا عذر إلى النصف تقريبًا حسب دراسات العيادات.",
    tech: ["WhatsApp Business", "Unifonic", "ويب هوكس"] },
  { id: "telehealth", title: "زيارة فيديو آمنة", domain: "experience", release: 0, impact: 5, effort: 5, weeks: 8,
    summary: "غرفة انتظار افتراضية ومكالمة مشفرة بين الطبيب والمريض، تنتهي بوصفة وسجل زيارة مرتبطين تلقائيًا.",
    value: "يفتح سوق المتابعات عن بُعد ويخدم المرضى في المدن البعيدة.",
    tech: ["LiveKit / WebRTC", "تسجيل بسياسة حفظ", "غرف انتظار"] },
  { id: "billing", title: "فوترة وفاتورة إلكترونية", domain: "experience", release: 2, impact: 4, effort: 4, weeks: 6,
    summary: "فاتورة ضريبية متوافقة مع هيئة الزكاة (المرحلة الثانية) وربط دفع (مدى/Apple Pay) وتحصيل التأمين.",
    value: "يحوّل المنصة من تشغيل طبي إلى دورة دخل مغلقة.",
    tech: ["ZATCA Fatoora", "بوابة دفع", "مطالبات تأمين"] },

  { id: "scribe", title: "كاتب سريري صوتي عربي", domain: "ai", release: 3, impact: 5, effort: 5, weeks: 8,
    summary: "تفريغ الزيارة صوتيًا إلى ملاحظة منظمة (SOAP) وملخص ذكي لملف المريض يُعرض للطبيب قبل دخول الحالة.",
    value: "يعيد للطبيب دقائقه — توثيق أسرع وزيارة أكثر إنسانية.",
    tech: ["Whisper عربي", "RAG على ملفات العيادة", "LLM محلي"] },
  { id: "risk", title: "إنذارات المخاطر المبكرة", domain: "ai", release: 3, impact: 4, effort: 3, weeks: 4,
    summary: "نقاط خطر لكل مريض: احتمال غياب، تدهور مزمن، أو إعادة تنويم — تظهر للفريق قبل تفاقم الحالة.",
    value: "تدخل استباقي بدل إدارة الأزمات؛ يلمسه مدير العيادة في مؤشرات الجودة.",
    tech: ["نماذج تدرّجية", "سلاسل زمنية", "تفسيرية SHAP"] },
  { id: "triage", title: "فرز أعراض ذكي", domain: "ai", release: 0, impact: 4, effort: 4, weeks: 5,
    summary: "مساعد فرز يسأل المريض عن أعراضه ويوجّهه للتخصص المناسب، مع أعلام حمراء تحوّل الطوارئ فورًا للطوارئ.",
    value: "يخفف الضغط عن الاستقبال ويحمي الحالات الحرجة من الانتظار.",
    tech: ["LLM بمسارات مقيدة", "قوائم أعلام حمراء", "تدقيق بشري"] },
  { id: "kpi", title: "لوحة مؤشرات التشغيل", domain: "ai", release: 3, impact: 3, effort: 2, weeks: 3,
    summary: "نسبة استغلال الجدول، الغياب، متوسط الانتظار، وإيراد الساعة لكل طبيب — لحظيًا للإدارة.",
    value: "قرارات التوظيف والجدولة بالأرقام لا بالانطباع.",
    tech: ["Metabase / Superset", "نماذج مادية"] },

  { id: "passkeys", title: "Passkeys بدل كلمات المرور", domain: "security", release: 0, impact: 4, effort: 3, weeks: 3,
    summary: "دخول ببصمة الجهاز (WebAuthn) ومفاتيح عتادية اختيارية للأطباء — بلا كلمات مرور تُسرَّب أصلًا.",
    value: "يلغي التصيّد وكسر كلمات المرور من معادلة التهديد نهائيًا.",
    tech: ["WebAuthn / FIDO2", "مفاتيح منصة", "استرجاع آمن"] },
  { id: "compliance", title: "تقارير امتثال PDPL وNCA", domain: "security", release: 4, impact: 4, effort: 3, weeks: 4,
    summary: "تقارير جاهزة لضابط حماية البيانات وسجل اختراقات بإجراء 72 ساعة، وفحص دوري لسلسلة التدقيق.",
    value: "جاهزية تدقيق دائمة بدل سباق قبل الموعد.",
    tech: ["قوالب تقارير", "سلسلة تجزئة", "إشعارات ELDM"] },
  { id: "multitenant", title: "تعدد مستأجرين SaaS", domain: "security", release: 4, impact: 5, effort: 5, weeks: 10,
    summary: "عزل بيانات كل عيادة على مستوى صفوف PostgreSQL (RLS) مع هوية بصرية مستقلة لكل مستأجر.",
    value: "نفس الشيفرة تخدم 100 عيادة بأمان منفصل — اقتصاديات المنتج الحقيقية.",
    tech: ["PostgreSQL RLS", "سياق مستأجر", "White-label"] },
  { id: "apps", title: "تطبيقات أندرويد وiOS", domain: "mobile", release: 4, impact: 5, effort: 5, weeks: 10,
    summary: "Kotlin + Compose مع دخول ببصمة الجهاز وFCM ومزامنة خفيفة دون اتصال؛ ثم iOS بواجهة SwiftUI.",
    value: "حيث يعيش المرضى فعليًا — إشعار فوري ووصول بجلسة واحدة.",
    tech: ["Kotlin + Compose", "BiometricPrompt", "FCM", "SwiftUI"] },
];

const ENABLERS = [
  "اختبار حمل k6 قبل كل إصدار", "تتبع OpenTelemetry موحّد", "تمرين استعادة كوارث ربع سنوي",
  "اختبار اختراق قبل الإطلاق", "GitOps عبر ArgoCD", "توقيع صور SBOM بـ Cosign",
];

const DONE = [
  "دخول آمن بجلسات وأدوار", "RBAC وتدقيق متسلسل", "سجل مرضى كامل", "جدول مواعيد أسبوعي",
  "مراسلة مشفّرة لحظية", "وصفات وسجلات طبية", "وضع خصوصية فوري", "خلفية NestJS + PostgreSQL",
  "دليل API ودليل بنية", "فاحص التفاعلات الدوائية", "حجز ذاتي بفترات حية", "قياسات حيوية ذاتية ورسوم",
  "فرز أعراض إرشادي", "مؤشرات تشغيل للإدارة", "تذكيرات مواعيد حية", "غرفة استشارة فيديو",
  "دخول بمفاتيح Passkeys", "تصدير HL7 FHIR R4", "الأحوال الصحية", "قنوات فريق الرعاية",
  "لوحة الحالات السريرية", "تعدد الفروع", "ملخصات ذكاء سريري", "تقرير تشغيلي أسبوعي",
  "نتائج المختبر مع الأعلام والاتجاهات",
];

/* ================= votes ================= */

const VOTES_KEY = "nabd_votes";
const baseVotes = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return 6 + (Math.abs(h) % 19);
};

function loadMyVotes(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(VOTES_KEY) ?? "{}"); } catch { return {}; }
}

/* ================= matrix ================= */

function Matrix({ domain, onPick }: { domain: Domain | "all"; onPick: (id: string) => void }) {
  const [hover, setHover] = useState<Feature | null>(null);
  const X = (effort: number) => 88 - (effort - 1) * 19;
  const Y = (impact: number) => 85 - (impact - 1) * 17.5;
  const pts = FEATURES.filter((f) => f.release > 0 && (domain === "all" || f.domain === domain));

  return (
    <div className="card grid gap-0 overflow-hidden lg:grid-cols-[1fr_240px]">
      <div className="relative p-5">
        <svg viewBox="0 0 100 100" className="w-full" style={{ direction: "ltr" }}>
          {/* quadrants */}
          <rect x="50" y="0" width="50" height="50" fill="#177a5b" opacity="0.06" />
          <rect x="0" y="0" width="50" height="50" fill="#e05b45" opacity="0.05" />
          <rect x="50" y="50" width="50" height="50" fill="#13251e" opacity="0.03" />
          <rect x="0" y="50" width="50" height="50" fill="#dfa32f" opacity="0.05" />
          <line x1="50" y1="0" x2="50" y2="100" stroke="#d9e5dd" strokeWidth="0.5" strokeDasharray="2 2" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="#d9e5dd" strokeWidth="0.5" strokeDasharray="2 2" />
          <rect x="0" y="0" width="100" height="100" fill="none" stroke="#d9e5dd" strokeWidth="0.6" rx="2" />
          {pts.map((f) => (
            <g key={f.id} className="cursor-pointer" onClick={() => onPick(f.id)}
              onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)}>
              <circle cx={X(f.effort)} cy={Y(f.impact)} r={hover?.id === f.id ? 5 : 3.4}
                fill={DOMAINS[f.domain].color} opacity={hover && hover.id !== f.id ? 0.25 : 0.9}
                stroke="#fff" strokeWidth="0.8" style={{ transition: "all .25s" }} />
            </g>
          ))}
        </svg>
        <span className="pointer-events-none absolute start-6 top-6 text-[10px] font-bold text-clay-600/80">رهانات استراتيجية</span>
        <span className="pointer-events-none absolute end-6 top-6 text-[10px] font-bold text-pine-700">مكاسب سريعة</span>
        <span className="pointer-events-none absolute bottom-6 start-6 text-[10px] font-bold text-ink/30">أعد النظر</span>
        <span className="pointer-events-none absolute bottom-6 end-6 text-[10px] font-bold text-ink/40">مكملات صغيرة</span>
        <span className="pointer-events-none absolute bottom-2 start-1/2 -translate-x-1/2 text-[9px] text-ink/35">الجهد: أقل ← أكثر</span>
        <span className="pointer-events-none absolute start-2 top-1/2 -translate-y-1/2 text-[9px] text-ink/35" style={{ writingMode: "vertical-rl" }}>الأثر: أعلى</span>
      </div>
      <div className="border-t border-line bg-mist/50 p-5 lg:border-s lg:border-t-0">
        {hover ? (
          <div className="anim-fade space-y-2.5">
            <Tag tone="mist">{RELEASES.find((r) => r.n === hover.release)?.quarter}</Tag>
            <p className="font-display text-base font-bold leading-6 text-ink">{hover.title}</p>
            <p className="text-[11px] leading-5 text-ink/55">{hover.summary}</p>
            <div className="flex gap-1.5 pt-1">
              <span className="num rounded-md bg-pine-900 px-2 py-1 text-[10px] font-bold text-pine-200">أثر {hover.impact}/5</span>
              <span className="num rounded-md bg-honey-50 px-2 py-1 text-[10px] font-bold text-honey-700">جهد {hover.effort}/5</span>
              <span className="num rounded-md bg-mist px-2 py-1 text-[10px] font-bold text-ink/55">{hover.weeks} أسابيع</span>
            </div>
            <p className="pt-1 text-[10px] text-pine-700">انقر النقطة للقفز إلى البطاقة ↓</p>
          </div>
        ) : (
          <div className="flex h-full flex-col justify-center gap-3">
            <p className="font-display text-sm font-bold text-ink">اقرأ المصفوفة</p>
            <p className="text-[11px] leading-5 text-ink/55">مرّر فوق أي نقطة لرؤية تفاصيل الميزة. الأولوية التنفيذية تبدأ من الربع الأخضر: أثر عالٍ بجهد منخفض.</p>
            <div className="space-y-1.5 border-t border-line pt-3">
              {(Object.keys(DOMAINS) as Domain[]).map((d) => (
                <p key={d} className="flex items-center gap-2 text-[10px] font-semibold text-ink/55">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: DOMAINS[d].color }} /> {DOMAINS[d].label}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= card ================= */

function FeatureCard({ f, idx, voted, onVote, flash }: {
  f: Feature; idx: number; voted: boolean; onVote: (id: string) => void; flash: boolean;
}) {
  const [open, setOpen] = useState(false);
  const D = DOMAINS[f.domain];
  const count = baseVotes(f.id) + (voted ? 1 : 0);
  const ic = f.domain === "clinical" ? <IcStetho size={17} /> : f.domain === "experience" ? <IcUsers size={17} />
    : f.domain === "ai" ? <IcCpu size={17} /> : f.domain === "security" ? <IcShieldCheck size={17} /> : <IcSmartphone size={17} />;

  return (
    <div id={`feat-${f.id}`}
      className={cx("card overflow-hidden transition-all duration-300", flash && "ring-2 ring-pine-500 ring-offset-2 ring-offset-mist")}>
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 px-4 py-3.5 text-start">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: D.color + "14", color: D.color }}>{ic}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{f.title}</p>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-ink/45">{f.summary}</p>
        </div>
        <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
          <span className={cx("rounded-md border px-1.5 py-0.5 text-[9px] font-bold", D.bg)}>{D.label}</span>
          <span className="num text-[10px] text-ink/40">{f.weeks} أسابيع</span>
        </div>
        <IcChevD size={16} className={cx("shrink-0 text-ink/30 transition-transform duration-300", open && "rotate-180 text-pine-600")} />
      </button>

      {open && (
        <div className="anim-fade border-t border-line/70 px-4 pb-4 pt-3.5" style={{ animationDelay: `${idx * 20}ms` }}>
          <p className="text-xs leading-6 text-ink/70">{f.summary}</p>
          <div className="mt-3 rounded-lg border border-pine-200/70 bg-pine-50/60 px-3.5 py-2.5">
            <p className="text-[10px] font-bold text-pine-700">لماذا نَبنيه؟</p>
            <p className="mt-0.5 text-[11px] leading-5 text-ink/65">{f.value}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <div className="mb-1 flex justify-between text-[10px] font-bold"><span className="text-ink/45">الأثر</span><span className="num text-pine-700">{f.impact}/5</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-mist">
                <div className="anim-grow-bar h-full rounded-full bg-pine-500" style={{ width: `${f.impact * 20}%`, transformOrigin: "right" }} />
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[10px] font-bold"><span className="text-ink/45">الجهد</span><span className="num text-honey-700">{f.effort}/5</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-mist">
                <div className="anim-grow-bar h-full rounded-full bg-honey-400" style={{ width: `${f.effort * 20}%`, transformOrigin: "right" }} />
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {f.tech.map((t) => <Tag key={t} tone="mist"><span dir="ltr" className="num">{t}</span></Tag>)}
            {f.deps?.map((d) => <Tag key={d} tone="honey">يعتمد: {FEATURES.find((x) => x.id === d)?.title}</Tag>)}
          </div>
          <button onClick={() => onVote(f.id)}
            className={cx("mt-3.5 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-bold transition-all duration-200 active:scale-95",
              voted ? "border-clay-500/40 bg-clay-50 text-clay-600" : "border-line bg-white text-ink/55 hover:border-clay-500/40 hover:text-clay-600")}>
            <IcHeart size={15} className={cx(voted && "scale-110")} style={{ fill: voted ? "currentColor" : "none", transition: "all .2s" }} />
            {voted ? "صوتّ لهذه الميزة" : "أولوية عندي"}
            <span className="num rounded-full bg-white px-1.5 py-0.5 text-[10px] ring-1 ring-current/20">{count}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* ================= page ================= */

export default function Roadmap() {
  const { push } = useToast();
  const [domain, setDomain] = useState<Domain | "all">("all");
  const [myVotes, setMyVotes] = useState<Record<string, boolean>>(loadMyVotes);
  const [flashId, setFlashId] = useState<string | null>(null);
  const flashTimer = useRef<number | null>(null);

  const totalWeeks = useMemo(() => FEATURES.filter((f) => f.release > 0).reduce((s, f) => s + f.weeks, 0), []);
  const quickWins = FEATURES.filter((f) => f.release > 0 && f.impact >= 4 && f.effort <= 2).length;

  const vote = (id: string) => {
    setMyVotes((v) => {
      const next = { ...v, [id]: !v[id] };
      localStorage.setItem(VOTES_KEY, JSON.stringify(next));
      return next;
    });
    if (!myVotes[id]) push("success", "سُجّل صوتك — تُرتَّب الأولويات بمجموع أصوات الفريق");
  };

  const pick = (id: string) => {
    document.getElementById(`feat-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlashId(id);
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashId(null), 1800);
  };

  return (
    <div className="space-y-6">
      {/* opening: release train */}
      <Reveal>
        <div className="card pattern-cross relative overflow-hidden">
          <div className="absolute inset-y-0 start-0 w-1.5 bg-gradient-to-b from-pine-500 via-pine-600 to-pine-900" />
          <div className="grid gap-6 p-6 lg:grid-cols-[1.4fr_1fr] lg:p-8">
            <div>
              <p className="flex items-center gap-2 text-[11px] font-bold text-pine-700">
                <IcRoute size={15} /> خارطة المنتج — ١٦ ميزة مقترحة عبر ٤ إصدارات
              </p>
              <h2 className="font-display mt-2 text-3xl font-bold leading-[1.25] text-ink lg:text-4xl">
                من منصة عيادة…<br />إلى <span className="text-pine-600">منظومة رعاية</span> متكاملة
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-7 text-ink/60">
                الأساس الصلب جاهز: أمان، تدقيق، مراسلة، وسجل سريري موثوق. ما يلي يبني فوقه طبقة القيمة —
                سريريًا أعمق، تجربة أسلس، ذكاء يقرأ البيانات، وأمان يتوسّع بلا حدود.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="num rounded-lg bg-pine-900 px-3.5 py-2 text-xs font-bold text-pine-200">≈ {totalWeeks} أسبوع عمل إجمالًا</span>
                <span className="num rounded-lg border border-pine-300 bg-pine-50 px-3.5 py-2 text-xs font-bold text-pine-700">{quickWins} مكسب سريع قابل للشحن هذا الربع</span>
              </div>
            </div>
            <div className="flex flex-col justify-center">
              <div className="relative ms-2">
                <span className="absolute bottom-4 start-[9px] top-4 w-0.5 bg-line" />
                {RELEASES.map((r, i) => (
                  <div key={r.n} className="relative flex items-start gap-4 pb-5 last:pb-0">
                    <span className={cx("relative z-10 mt-1 flex h-5 w-5 items-center justify-center rounded-full border-2",
                      i === 0 ? "border-pine-600 bg-pine-600" : "border-line bg-white")}>
                      {i === 0 && <span className="h-2 w-2 rounded-full bg-white pulse-dot" />}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-ink">الإصدار {i + 1} — {r.title}</p>
                      <p className="num text-[10px] text-ink/40">{r.quarter} · {r.tone}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Reveal>

      {/* shipped band */}
      <Reveal delay={80}>
        <div className="card flex flex-wrap items-center gap-2 border-pine-200/70 bg-pine-50/40 px-5 py-4">
          <span className="flex items-center gap-2 text-xs font-bold text-pine-800">
            <IcHeartPulse size={17} /> شُحن فعلًا في النسخة الحالية:
          </span>
          {DONE.map((d) => (
            <span key={d} className="flex items-center gap-1.5 rounded-full border border-pine-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-ink/65 transition hover:-translate-y-0.5 hover:border-pine-400">
              <IcCheck size={12} className="text-pine-600" /> {d}
            </span>
          ))}
        </div>
      </Reveal>

      {/* matrix */}
      <Reveal delay={120}>
        <div className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold text-ink">أين نبدأ؟ مصفوفة الأثر والجهد</h3>
              <p className="text-xs text-ink/45">كل نقطة ميزة مقترحة — لُوّنت حسب نطاقها</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => setDomain("all")}
                className={cx("rounded-full border px-3 py-1.5 text-[11px] font-bold transition", domain === "all" ? "border-ink bg-ink text-white" : "border-line bg-white text-ink/50 hover:text-ink")}>
                الكل
              </button>
              {(Object.keys(DOMAINS) as Domain[]).map((d) => (
                <button key={d} onClick={() => setDomain(d)}
                  className={cx("rounded-full border px-3 py-1.5 text-[11px] font-bold transition", domain === d ? "text-white" : "bg-white text-ink/55 hover:text-ink")}
                  style={domain === d ? { background: DOMAINS[d].color, borderColor: DOMAINS[d].color } : { borderColor: "#d9e5dd" }}>
                  {DOMAINS[d].label}
                </button>
              ))}
            </div>
          </div>
          <Matrix domain={domain} onPick={pick} />
        </div>
      </Reveal>

      {/* releases board */}
      {RELEASES.map((r, ri) => {
        const items = FEATURES.filter((f) => f.release === r.n && (domain === "all" || f.domain === domain))
          .sort((a, b) => b.impact - a.impact);
        if (items.length === 0) return null;
        const weeks = items.reduce((s, f) => s + f.weeks, 0);
        return (
          <Reveal key={r.n} delay={ri * 60}>
            <section className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="num flex h-9 w-9 items-center justify-center rounded-lg bg-pine-900 font-display text-sm font-bold text-pine-200">{r.n}</span>
                <div>
                  <h3 className="font-display text-lg font-bold text-ink">{r.title}</h3>
                  <p className="num text-[11px] text-ink/40">{r.quarter} · «{r.tone}» · ≈ {weeks} أسبوعًا</p>
                </div>
                <span className="ms-auto h-px flex-1 min-w-10 bg-line" />
                <span className="num rounded-full bg-mist px-2.5 py-1 text-[10px] font-bold text-ink/45">{items.length} ميزات</span>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {items.map((f, i) => (
                  <FeatureCard key={f.id} f={f} idx={i} voted={!!myVotes[f.id]} onVote={vote} flash={flashId === f.id} />
                ))}
              </div>
            </section>
          </Reveal>
        );
      })}

      {/* enablers */}
      <Reveal delay={120}>
        <div className="card p-5">
          <h3 className="font-display flex items-center gap-2 text-base font-bold text-ink">
            <IcGitBranch size={17} className="text-pine-600" /> ممكّنات تسري مع كل إصدار (هندسة المنصة)
          </h3>
          <p className="mt-1 text-xs text-ink/45">لا تظهر للمريض لكنها تحسم جودة المنتج وقابليته للتدقيق</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ENABLERS.map((e, i) => (
              <div key={e} className="flex items-center gap-2.5 rounded-lg border border-line bg-mist/40 px-3.5 py-2.5 text-xs font-semibold text-ink/65 transition hover:border-pine-300 hover:bg-pine-50/50"
                style={{ animationDelay: `${i * 40}ms` }}>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pine-500" /> {e}
              </div>
            ))}
          </div>
        </div>
      </Reveal>

      {/* closing strip */}
      <Reveal delay={160}>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-pine-400/60 bg-pine-50/50 px-6 py-5">
          <div>
            <p className="font-display text-lg font-bold text-ink">ما الذي نبنيه التالي في النسخة التجريبية؟</p>
            <p className="mt-0.5 text-xs leading-6 text-ink/55">
              تصويتي محفوظ في متصفحك ({Object.values(myVotes).filter(Boolean).length} صوتًا حتى الآن) — أخبرني بأعلى الميزات صوتًا وسأنفّذها في الواجهة فورًا.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {FEATURES.filter((f) => myVotes[f.id]).slice(0, 3).map((f) => (
              <span key={f.id} className="anim-scale rounded-lg bg-pine-900 px-3 py-2 text-[11px] font-bold text-pine-200">{f.title}</span>
            ))}
            {Object.values(myVotes).filter(Boolean).length === 0 && (
              <span className="text-xs text-ink/40">لم تصوّت بعد — اضغط «أولوية عندي» في أي بطاقة</span>
            )}
          </div>
        </div>
      </Reveal>

    </div>
  );
}
