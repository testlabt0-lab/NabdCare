import { useEffect, useRef, useState } from "react";
import { cx, download } from "../lib/utils";
import { Btn, Reveal, Tag } from "../components/ui";
import {
  IcCheck, IcChevD, IcCpu, IcDb, IcDownload, IcGitBranch, IcGlobe, IcLayers, IcLock,
  IcBell, IcRoute, IcServer, IcShieldCheck, IcSmartphone, IcStetho, IcX, IcPulse, IcAlert,
} from "../components/icons";

/* ================= data ================= */

interface Layer { id: string; title: string; sub: string; chips: string[]; note: string; icon: "smart" | "globe" | "server" | "cpu" | "db" | "layers" }

const LAYERS: Layer[] = [
  { id: "clients", title: "التطبيقات والعملاء", sub: "Android + Web + PWA", icon: "smart",
    chips: ["Kotlin + Jetpack Compose", "Retrofit / OkHttp + Certificate Pinning", "BiometricPrompt + Android Keystore", "React 18 + TypeScript (الواجهة الحالية)", "EncryptedSharedPreferences"],
    note: "تطبيق أندرويد أصلي بأعلى تكامل أمني متاح: مفاتيح الجهاز في Keystore، مصادقة حيوية محلية، وتثبيت الشهادات لمنع اعتراض TLS." },
  { id: "edge", title: "الحافة الأمنية", sub: "CDN + WAF", icon: "globe",
    chips: ["Cloudflare WAF + Bot Management", "حماية DDoS وحجب جغرافي", "Rate Limiting ‏(100 طلب/دقيقة)", "TLS 1.3 + HSTS + CSP"],
    note: "كل طلب يمر عبر جدار تطبيقات الويب قبل أن يصل لأي خدمة داخلية — الطبقة الأولى ضد OWASP Top 10." },
  { id: "gateway", title: "بوابة الـ API", sub: "Kong / Nginx", icon: "server",
    chips: ["إنهاء TLS وفحص JWT", "توجيه الطلبات وإصدارات v1/v2", "عقود OpenAPI مولّدة آليًا", "خنق لكل عميل (Throttling)"],
    note: "نقطة دخول وحيدة موحّدة للأندرويد والويب؛ ترفض أي طلب بلا رمز صالح قبل لمس الخدمات." },
  { id: "services", title: "خدمات الأعمال — NestJS", sub: "Node.js + TypeScript", icon: "cpu",
    chips: ["وحدة المصادقة: OIDC + PKCE + Argon2id", "وحدة المرضى والسجلات (RLS)", "المواعيد مع كشف التعارض", "المراسلة الفورية عبر WebSocket", "إشعارات: FCM + بريد + SMS", "سجل تدقيق بسلسلة تجزئة"],
    note: "TypeScript موحّد مع الواجهة، حقن اعتماديات ونمط Modules، وGuards للصلاحيات — الأقرب لفريق يعمل أصلاً بهذه الواجهة." },
  { id: "data", title: "طبقة البيانات", sub: "PostgreSQL + Redis", icon: "db",
    chips: ["PostgreSQL 16 + أمان مستوى الصف RLS", "TimescaleDB لسلاسل العلامات الحيوية", "Redis: جلسات وتخزين مؤقت وحد للمعدل", "Minio لتشفير صور DICOM والمستندات", "Typesense للبحث العربي"],
    note: "قاعدة علائقية ACID للبيانات الصحية الحساسة — تكامل مرجعي، تشفير حقول PHI، وعزل صفوف لكل عيادة." },
  { id: "platform", title: "المنصة والتشغيل", sub: "K8s + DevSecOps", icon: "layers",
    chips: ["Kubernetes + Terraform (IaC)", "HashiCorp Vault للأسرار", "Prometheus + Grafana", "Wazuh SIEM + Sentry", "نسخ احتياطي مُختبَر الاستعادة"],
    note: "البنية كلها كود: قابلة للتدقيق، قابلة لإعادة البناء، وأسرارها لا تلمس مستودع الكود إطلاقًا." },
];

interface Cmp { name: string; score: number; verdict?: string; pros: string; cons: string }
const BACKEND_CMP: Cmp[] = [
  { name: "NestJS — TypeScript", score: 92, verdict: "الموصى به", pros: "لغة موحدة مع الواجهة الحالية، Guards وInterceptors للصلاحيات والتدقيق، WebSocket أصلي للمراسلة", cons: "العمليات الحسابية الثقيلة تحتاج عمالًا منفصلين" },
  { name: "Spring Boot — Kotlin", score: 88, pros: "نضج أمني عالٍ (Spring Security)، مشاركة كود DTO مع أندرويد Kotlin", cons: "منحنى تعلّم أثقل ودورة نشر أبطأ" },
  { name: "Go — Gin/Echo", score: 80, pros: "أداء عالٍ واستهلاك موارد منخفض", cons: "نظام بيئي أصغر للامتثال الطبي في المنطقة" },
  { name: "Laravel — PHP", score: 64, pros: "سريع للأنظمة الإدارية البسيطة", cons: "أقل ملاءمة للوقت الحقيقي ومتطلبات الامتثال الدقيقة" },
];
const DB_CMP: Cmp[] = [
  { name: "PostgreSQL 16", score: 95, verdict: "الموصى به", pros: "ACID + JSONB للمرونة + RLS للعزل + pgcrypto + امتداد TimescaleDB للقياسات الزمنية", cons: "يحتاج ضبطًا متخصصًا عند التوسع" },
  { name: "MySQL 8", score: 78, pros: "شائع وسهل التشغيل", cons: "امتدادات أقل للتشفير والسلاسل الزمنية" },
  { name: "MongoDB", score: 62, pros: "مرونة تامة للسجلات والسجلات اللوغية", cons: "غير مثالي للتكامل المرجعي في الملفات الطبية" },
  { name: "DynamoDB", score: 58, pros: "توسع غير محدود بدون إدارة", cons: "استعلامات معقدة وتكلفة أعلى" },
];
const ANDROID_CMP: Cmp[] = [
  { name: "Kotlin + Jetpack Compose", score: 93, verdict: "الموصى به", pros: "أفضل تكامل أمني: Play Integrity، Keystore، BiometricPrompt، ودعم FCM الرسمي", cons: "أندرويد فقط (iOS لاحقًا via KMP)" },
  { name: "Flutter", score: 84, pros: "قاعدة كود واحدة مع iOS لاحقًا", cons: "إضافات الأمان الأصلية أقل نضجًا" },
  { name: "KMP مشترك", score: 72, pros: "مشاركة منطق الأعمال بين المنصات", cons: "Compose Multiplatform لم ينضج بعد للإنتاج الطبي" },
];

interface Stage { name: string; phase: string; tools: string[]; gate: string }
const PIPELINE: Stage[] = [
  { name: "التخطيط", phase: "Plan", tools: ["نمذجة التهديدات STRIDE", "متطلبات OWASP ASVS L2", "سيناريوهات إساءة الاستخدام"], gate: "اعتماد نموذج التهديد قبل أي كود" },
  { name: "البرمجة", phase: "Code", tools: ["GitHub/GitLab + توقيع commits", "gitleaks في pre-commit", "SonarLint في المحرر"], gate: "مراجعة أقران إلزامية + CI أخضر" },
  { name: "البناء", phase: "Build", tools: ["Docker متعدد المراحل", "OWASP Dependency-Check", "توليد SBOM عبر Syft"], gate: "صفر تبعيات بثغرات حرجة" },
  { name: "الاختبار", phase: "Test", tools: ["SAST: Semgrep + CodeQL", "اختبارات وحدة Jest ‏(>80٪ تغطية)", "DAST: OWASP ZAP Baseline"], gate: "صفر نتائج عالية الخطورة" },
  { name: "الإصدار", phase: "Release", tools: ["فحص حاويات Trivy", "توقيع الصور Cosign", "إصدار دلالي + سجل تغييرات"], gate: "توقيع أمني قبل الدمج للنشر" },
  { name: "النشر", phase: "Deploy", tools: ["Terraform + سياسات OPA", "حقن الأسرار من Vault", "نشر Canary تدريجي"], gate: "فحص سياسات آلي + خطة تراجع" },
  { name: "التشغيل", phase: "Operate", tools: ["WAF + mTLS بين الخدمات", "RLS وعزل البيانات", "تناوب مفاتيح كل 90 يومًا"], gate: "RTO ‏15 دقيقة / RPO ‏5 دقائق" },
  { name: "المراقبة", phase: "Monitor", tools: ["Prometheus + Grafana", "Wazuh SIEM + تنبيهات فورية", "Sentry لتتبع الأخطاء"], gate: "استجابة للحوادث خلال 30 دقيقة" },
];

interface SecGroup { title: string; icon: "lock" | "shield" | "db" | "globe" | "pulse"; items: { t: string; d: string }[] }
const SECURITY: SecGroup[] = [
  { title: "تأمين صفحة الدخول", icon: "lock", items: [
    { t: "تجزئة Argon2id", d: "لكلمات المرور مع Salt فريد — مقاومة لهجمات GPU" },
    { t: "قفل تصاعدي", d: "تأخير متزايد بعد 3 محاولات + CAPTCHA ثم قفل مؤقت" },
    { t: "فحص التسريبات", d: "مطابقة كلمة المرور مع قواعد HIBP بنمط k-anonymity" },
    { t: "تحقق ثنائي", d: "TOTP كحد أدنى، وPasskeys/WebAuthn كخيار موصى به" }] },
  { title: "إدارة الجلسات", icon: "shield", items: [
    { t: "OAuth 2.0 + PKCE", d: "لأندرويد والويب معًا — بلا أسرار مضمّنة في التطبيقات" },
    { t: "رموز قصيرة العمر", d: "JWT ‏15 دقيقة + Refresh Rotation مع كشف إعادة الاستخدام" },
    { t: "ربط الجهاز", d: "جلسة الأندرويد مقترنة ببصمة الجهاز عبر Play Integrity" },
    { t: "إنهاء شامل", d: "تسجيل خروج عن بُعد لكل الأجهزة من صفحة الأمان" }] },
  { title: "خصوصية بيانات المريض", icon: "db", items: [
    { t: "تشفير حقول PHI", d: "AES-256-GCM لكل حقل حساس + مفاتيح في KMS/Vault" },
    { t: "أقنعة في السجلات", d: "لا تظهر الأسماء أو الهويات في logs أو الأخطاء" },
    { t: "إدارة الموافقات", d: "سجل موافقة المريض وقابل للسحب في أي وقت" },
    { t: "PDPL / HIPAA", d: "حق الاطلاع والنقل والنسيان مضمّن في الـ API" }] },
  { title: "أمان الشبكة", icon: "globe", items: [
    { t: "TLS 1.3 إجباري", d: "مع HSTS وCSP ورفض أي إصدار أقدم" },
    { t: "Certificate Pinning", d: "في تطبيق الأندرويد ضد هجمات الاعتراض" },
    { t: "mTLS داخلي", d: "بين الخدمات داخل العنقود فقط — بلا ثقة ضمنية" },
    { t: "تقسيم الشبكات", d: "قاعدة البيانات في شبكة معزولة بلا وصول عام" }] },
  { title: "سلامة التدقيق", icon: "pulse", items: [
    { t: "سلسلة تجزئة", d: "كل حدث تدقيق يرتبط بتجزئة سابقه — يكشف أي تلاعب" },
    { t: "تخزين WORM", d: "كتابة مرة وقراءة دائمًا لسجلات التدقيق" },
    { t: "اختبار استعادة", d: "تجربة استعادة النسخ الاحتياطي ربع سنويًا" }] },
];

const FLOW = [
  { t: "الحدث في الخدمة", d: "موعد جديد، وصفة، رسالة" },
  { t: "خدمة الإشعارات NestJS", d: "تقرر القناة والجمهور والصيغة" },
  { t: "FCM — أندرويد", d: "Data Message صامتة + إشعار مرئي" },
  { t: "WebSocket — الويب", d: "تحديث فوري وصندوق تنبيهات" },
  { t: "SMS / بريد احتياطي", d: "للمواعيد الحرجة فقط وبموافقة" },
];

interface PermRow { f: string; admin: 2 | 1 | 0; doctor: 2 | 1 | 0; patient: 2 | 1 | 0 }
const PERMS: PermRow[] = [
  { f: "عرض جميع ملفات المرضى", admin: 2, doctor: 2, patient: 0 },
  { f: "تعديل بيانات مريض", admin: 2, doctor: 2, patient: 0 },
  { f: "إصدار وصفة / سجل طبي", admin: 0, doctor: 2, patient: 0 },
  { f: "عرض وصفاته وسجلاته", admin: 1, doctor: 1, patient: 2 },
  { f: "تأكيد وإلغاء المواعيد", admin: 2, doctor: 2, patient: 1 },
  { f: "المراسلة السريرية الآمنة", admin: 0, doctor: 2, patient: 2 },
  { f: "قراءة سجل التدقيق", admin: 2, doctor: 1, patient: 0 },
  { f: "إدارة الطاقم والسياسات", admin: 2, doctor: 0, patient: 0 },
  { f: "تصدير نسخ احتياطية", admin: 2, doctor: 0, patient: 0 },
];

const ROADMAP = [
  { w: "٨ أسابيع", t: "المرحلة ١ — الخلفية الإنتاجية", d: "بناء NestJS + PostgreSQL مع ترحيل عقود الـ API الحالية واحدًا لواحد", items: ["المصادقة OIDC/PKCE + Argon2id", "وحدات المرضى والمواعيد والوصفات", "سجل تدقيق بسلسلة التجزئة", "بيئة CI أولى مع SAST وSCA"] },
  { w: "٦ أسابيع", t: "المرحلة ٢ — أندرويد ألفا", d: "تطبيق Kotlin/Compose يستهلك الـ API مباشرة بإشعارات FCM", items: ["شاشات المرضى والمواعيد والرسائل", "تسجيل دخول حيوي + Keystore", "إشعارات دفع ورسائل صامتة", "اختبارات Espresso أساسية"] },
  { w: "٤ أسابيع", t: "المرحلة ٣ — التحصين الأمني", d: "اختبار اختراق خارجي وإغلاق النتائج قبل أي إطلاق", items: ["DAST كامل + فحص ZAP", "نقل الأسرار إلى Vault", "اختبار اختراق خارجي (Pen-Test)", "خطة استجابة حوادث مكتوبة"] },
  { w: "مستمر", t: "المرحلة ٤ — الامتثال والتشغيل", d: "تدقيق PDPL وSLA تشغيلي بمراقبة على مدار الساعة", items: ["تدقيق امتثال PDPL", "SLOs: توفر 99.9٪ وزمن <200ms", "مراجعة أربعية للنسخ الاحتياطي", "تدريب دوري على التهديدات"] },
];

const SECTIONS = [
  ["stack", "المكدس"], ["compare", "لماذا هذا الاختيار"], ["pipeline", "خط DevSecOps"],
  ["security", "الأمان والخصوصية"], ["notify", "معمارية الإشعارات"], ["perms", "مصفوفة الصلاحيات"], ["roadmap", "خارطة الطريق"],
] as const;

/* ================= small pieces ================= */

function ScoreBar({ value, delay }: { value: number; delay: number }) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setW(value), 120 + delay);
    return () => window.clearTimeout(t);
  }, [value, delay]);
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-ink/[0.07]">
      <div className={cx("h-full rounded-full transition-[width] duration-700 ease-out", value >= 90 ? "bg-pine-600" : value >= 75 ? "bg-sea-500" : value >= 65 ? "bg-honey-500" : "bg-clay-500")}
        style={{ width: `${w}%` }} />
    </div>
  );
}

function LayerIcon({ k, size = 20 }: { k: Layer["icon"]; size?: number }) {
  if (k === "smart") return <IcSmartphone size={size} />;
  if (k === "globe") return <IcGlobe size={size} />;
  if (k === "server") return <IcServer size={size} />;
  if (k === "cpu") return <IcCpu size={size} />;
  if (k === "db") return <IcDb size={size} />;
  return <IcLayers size={size} />;
}

function CmpTable({ title, rows, icon }: { title: string; rows: Cmp[]; icon: React.ReactNode }) {
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-line px-5 py-3.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pine-100 text-pine-700">{icon}</span>
        <h4 className="font-display text-sm font-bold">{title}</h4>
      </div>
      <div className="divide-y divide-line/70">
        {rows.map((r, i) => (
          <div key={r.name} className={cx("px-5 py-4 transition hover:bg-mist/40", r.verdict && "bg-pine-50/45")}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-ink">{r.name}</p>
              {r.verdict && <Tag tone="pine">★ {r.verdict}</Tag>}
              <span className="num ms-auto font-display text-base font-bold text-pine-700">{r.score}</span>
            </div>
            <div className="mt-2"><ScoreBar value={r.score} delay={i * 90} /></div>
            <div className="mt-2.5 grid gap-1 text-[11px] leading-5 sm:grid-cols-2">
              <p className="text-ink/60"><b className="text-pine-700">+</b> {r.pros}</p>
              <p className="text-ink/45"><b className="text-clay-600">−</b> {r.cons}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PermCell({ v }: { v: 0 | 1 | 2 }) {
  if (v === 2) return <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-pine-100 text-pine-700"><IcCheck size={13} /></span>;
  if (v === 1) return <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-honey-50 text-honey-700"><IcCheck size={13} /></span>;
  return <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-mist text-ink/30"><IcX size={12} /></span>;
}

/* ================= page ================= */

export default function Architecture() {
  const [layer, setLayer] = useState(0);
  const [stage, setStage] = useState(0);
  const [menu, setMenu] = useState<string>("stack");
  const mainRef = useRef<HTMLDivElement>(null);

  const go = (id: string) => {
    setMenu(id);
    document.getElementById("arch-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const blueprint = () => {
    download("nabd-blueprint.json", JSON.stringify({
      project: "نَبض — منصة طبية آمنة", stack: LAYERS, comparisons: { backend: BACKEND_CMP, database: DB_CMP, android: ANDROID_CMP },
      devsecops: PIPELINE, security: SECURITY, permissions: PERMS, roadmap: ROADMAP,
    }, null, 2));
  };

  return (
    <div ref={mainRef} className="space-y-10 pb-8">
      {/* ===== opening: blueprint ===== */}
      <Reveal>
        <div className="grid gap-6 xl:grid-cols-[1fr_1.15fr]">
          <div className="flex flex-col justify-center">
            <p className="flex items-center gap-2 text-[11px] font-bold tracking-wide text-pine-600">
              <IcRoute size={15} /> المخطط التقني للإنتاج
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold leading-[1.25] text-ink lg:text-[2.6rem]">
              من النموذج الأولي إلى منصة إنتاجية
              <span className="block text-pine-600">آمنة بمنهجية DevSecOps</span>
            </h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-ink/60">
              هذه الصفحة هي مرجع الفريق: المكدس الموصى به لبناء الخلفية وقاعدة البيانات وتطبيق الأندرويد،
              مع خط أمان مستمر يرافق كل commit حتى المراقبة في الإنتاج.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Tag tone="pine">NestJS + TypeScript</Tag>
              <Tag tone="sea">PostgreSQL 16 + Redis</Tag>
              <Tag tone="honey">Kotlin + Compose</Tag>
              <Tag tone="mist">OWASP ASVS L2</Tag>
              <Tag tone="mist">PDPL Ready</Tag>
            </div>
            <div className="mt-7 grid grid-cols-3 gap-3">
              {[["99.9٪", "توفر مستهدف"], ["<200ms", "زمن استجابة P95"], ["30 دقيقة", "استجابة حوادث"]].map(([v, l]) => (
                <div key={l} className="rounded-xl border border-line bg-white px-4 py-3.5 transition hover:border-pine-300">
                  <p className="num font-display text-xl font-bold text-pine-700">{v}</p>
                  <p className="mt-0.5 text-[10px] font-semibold text-ink/45">{l}</p>
                </div>
              ))}
            </div>
            <div className="mt-6">
              <Btn variant="dark" onClick={blueprint}><IcDownload size={16} /> تنزيل المخطط كاملًا (JSON)</Btn>
            </div>
          </div>

          {/* interactive stack */}
          <div className="pattern-cross relative overflow-hidden rounded-2xl bg-pine-950 p-5 text-pine-100 lg:p-7">
            <div className="absolute -start-16 -top-16 h-48 w-48 rounded-full bg-pine-700/25 blur-3xl" />
            <p className="font-display relative mb-4 flex items-center gap-2 text-sm font-bold text-pine-300">
              <IcLayers size={17} /> الطبقات — مرّر أو اضغط لاستكشاف كل طبقة
            </p>
            <div className="relative space-y-2">
              {LAYERS.map((l, i) => (
                <button key={l.id}
                  onMouseEnter={() => setLayer(i)} onClick={() => setLayer(i)}
                  className={cx("flex w-full items-center gap-3.5 rounded-xl border px-4 py-3 text-start transition-all duration-300",
                    layer === i ? "translate-x-[-6px] border-pine-500 bg-pine-800/90 shadow-lg shadow-pine-950" : "border-pine-800 bg-pine-900/50 hover:border-pine-700 hover:bg-pine-900")}>
                  <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors", layer === i ? "bg-pine-600 text-white" : "bg-pine-800 text-pine-300")}>
                    <LayerIcon k={l.icon} size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-white">{l.title}</span>
                    <span className="block text-[10px] text-pine-300/80 num">{l.sub}</span>
                  </span>
                  <span className={cx("h-1.5 rounded-full transition-all duration-300", layer === i ? "w-6 bg-pine-400" : "w-1.5 bg-pine-700")} />
                </button>
              ))}
            </div>
            <div key={layer} className="anim-fade relative mt-4 rounded-xl border border-pine-700 bg-pine-900/80 p-4">
              <p className="text-xs leading-6 text-pine-100/90">{LAYERS[layer].note}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {LAYERS[layer].chips.map((c) => (
                  <span key={c} className="rounded-md border border-pine-700 bg-pine-950/70 px-2 py-1 text-[10px] font-semibold text-pine-200 num">{c}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Reveal>

      {/* sticky section nav */}
      <div className="sticky top-0 z-30 -mx-4 border-y border-line bg-mist/90 px-4 py-2.5 backdrop-blur lg:-mx-7 lg:px-7">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {SECTIONS.map(([id, label]) => (
            <button key={id} onClick={() => go(id)}
              className={cx("whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold transition-all",
                menu === id ? "bg-pine-900 text-white shadow" : "bg-white text-ink/50 ring-1 ring-line hover:text-ink")}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ===== why ===== */}
      <section id="arch-stack" className="scroll-mt-24" />
      <section id="arch-compare" className="scroll-mt-24 space-y-5">
        <Reveal>
          <div className="flex items-end justify-between gap-4">
            <div>
              <h3 className="font-display text-2xl font-bold text-ink">لماذا هذا الاختيار؟</h3>
              <p className="mt-1 text-sm text-ink/50">مقارنة محكومة بأربعة معايير: أمان طبي، توافق مع الفريق الحالي، الوقت الحقيقي، والتكلفة التشغيلية</p>
            </div>
            <Tag tone="sea">٣ مقارنات</Tag>
          </div>
        </Reveal>
        <div className="grid gap-5 xl:grid-cols-3">
          <Reveal delay={60}><CmpTable title="إطار الخلفية" rows={BACKEND_CMP} icon={<IcServer size={16} />} /></Reveal>
          <Reveal delay={120}><CmpTable title="قاعدة البيانات" rows={DB_CMP} icon={<IcDb size={16} />} /></Reveal>
          <Reveal delay={180}><CmpTable title="تطبيق الأندرويد" rows={ANDROID_CMP} icon={<IcSmartphone size={16} />} /></Reveal>
        </div>
        <Reveal delay={220}>
          <div className="card flex flex-wrap items-center gap-4 px-5 py-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sea-50 text-sea-700"><IcDb size={19} /></span>
            <p className="min-w-0 flex-1 text-sm leading-6 text-ink/70">
              <b className="text-ink">الخلاصة:</b> NestJS يستهلك نفس TypeScript الذي بُنيت به هذه الواجهة — فتنتقل عقود الأنواع والـ DTOs مباشرة.
              وPostgreSQL وحده يجمع ACID للسجلات الطبية + JSONB للمرونة + أمان مستوى الصف للعزل بين العيادات + TimescaleDB لقياسات الضغط والنبض الزمنية.
            </p>
          </div>
        </Reveal>
      </section>

      {/* ===== devsecops pipeline ===== */}
      <section id="arch-pipeline" className="scroll-mt-24 space-y-5">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-2xl font-bold text-ink">خط الإنتاج الأمني المستمر</h3>
              <p className="mt-1 text-sm text-ink/50">الأمان ليس مرحلة أخيرة — بل بوابة في كل خطوة، من الفكرة إلى المراقبة (Shift-Left)</p>
            </div>
            <span className="flex items-center gap-2 rounded-full bg-pine-900 px-4 py-2 text-[11px] font-bold text-pine-100">
              <IcGitBranch size={14} /> من commit إلى إنتاج في <span className="num">~25</span> دقيقة
            </span>
          </div>
        </Reveal>

        <Reveal delay={80}>
          <div className="card overflow-hidden p-5">
            <div className="no-scrollbar overflow-x-auto pb-2">
              <div className="flex min-w-[760px] items-start">
                {PIPELINE.map((s, i) => (
                  <div key={s.name} className="flex flex-1 flex-col items-center">
                    <div className="flex w-full items-center">
                      <div className={cx("h-[3px] flex-1", i === 0 ? "opacity-0" : "")}>
                        {i > 0 && <div className={cx(stage >= i ? "flow-line" : "h-[3px] rounded bg-line")} />}
                      </div>
                      <button onClick={() => setStage(i)}
                        className={cx("relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 font-display text-sm font-bold transition-all duration-300",
                          stage === i ? "scale-110 border-pine-600 bg-pine-600 text-white shadow-lg shadow-pine-600/25"
                            : i < stage ? "border-pine-500 bg-pine-100 text-pine-700" : "border-line bg-white text-ink/40 hover:border-pine-300")}>
                        {i < stage ? <IcCheck size={16} /> : <span className="num">{i + 1}</span>}
                        {stage === i && <span className="absolute inset-0 rounded-full border-2 border-pine-400 pulse-dot" />}
                      </button>
                      <div className="h-[3px] flex-1">{i < PIPELINE.length - 1 && <div className={cx(stage > i ? "flow-line" : "h-[3px] rounded bg-line")} />}</div>
                    </div>
                    <button onClick={() => setStage(i)} className={cx("mt-2.5 text-center transition", stage === i ? "text-pine-700" : "text-ink/45 hover:text-ink")}>
                      <span className="block text-xs font-bold">{s.name}</span>
                      <span className="num block text-[9px] tracking-wide opacity-70">{s.phase}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div key={stage} className="anim-scale mt-5 grid gap-4 rounded-xl border border-pine-200 bg-pine-50/50 p-5 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <p className="flex items-center gap-2 text-[11px] font-bold text-pine-600 num">المرحلة {stage + 1} من 8 — {PIPELINE[stage].phase}</p>
                <h4 className="font-display mt-1 text-lg font-bold text-ink">{PIPELINE[stage].name}</h4>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {PIPELINE[stage].tools.map((t) => (
                    <span key={t} className="rounded-lg border border-pine-300/60 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-ink/70 transition hover:border-pine-500 hover:text-pine-700">{t}</span>
                  ))}
                </div>
              </div>
              <div className="flex flex-col justify-center rounded-xl bg-pine-900 p-4 text-pine-100">
                <p className="flex items-center gap-2 text-[10px] font-bold text-pine-300"><IcShieldCheck size={14} /> بوابة الجودة الأمنية</p>
                <p className="mt-1.5 text-sm font-bold leading-6">{PIPELINE[stage].gate}</p>
                <p className="mt-1 text-[10px] text-pine-300/70">فشل البوابة = إيقاف النشر تلقائيًا</p>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ===== security ===== */}
      <section id="arch-security" className="scroll-mt-24 space-y-5">
        <Reveal>
          <div>
            <h3 className="font-display text-2xl font-bold text-ink">الأمان والخصوصية — ضوابط تنفيذية</h3>
            <p className="mt-1 text-sm text-ink/50">كل ضابط هنا قابل للقياس في مراجعة أمنية: أداة محددة، سلوك محدد، ومعيار مرجعي</p>
          </div>
        </Reveal>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {SECURITY.map((g, gi) => (
            <Reveal key={g.title} delay={gi * 70}>
              <div className="card group h-full p-5 transition-all duration-300 hover:-translate-y-1 hover:border-pine-300 hover:shadow-lg">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pine-900 text-pine-300 transition-colors group-hover:bg-pine-600 group-hover:text-white">
                    {g.icon === "lock" ? <IcLock size={18} /> : g.icon === "shield" ? <IcShieldCheck size={18} /> : g.icon === "db" ? <IcDb size={18} /> : g.icon === "globe" ? <IcGlobe size={18} /> : <IcPulse size={18} />}
                  </span>
                  <h4 className="font-display text-sm font-bold text-ink">{g.title}</h4>
                </div>
                <div className="mt-4 space-y-3">
                  {g.items.map((it) => (
                    <div key={it.t} className="border-s-2 border-pine-200 ps-3 transition hover:border-pine-500">
                      <p className="text-xs font-bold text-ink">{it.t}</p>
                      <p className="mt-0.5 text-[11px] leading-5 text-ink/50">{it.d}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          ))}
          <Reveal delay={360}>
            <div className="pattern-cross flex h-full flex-col justify-between rounded-xl border border-pine-800 bg-pine-950 p-5 text-pine-100">
              <div>
                <p className="font-display flex items-center gap-2 text-sm font-bold text-pine-300"><IcAlert size={17} /> ما لا تفاوض عليه المنصة</p>
                <ul className="mt-4 space-y-3 text-xs leading-6 text-pine-100/85">
                  <li className="flex gap-2.5"><IcX size={14} className="mt-1 shrink-0 text-clay-500" /> لا أسرار في مستودع الكود — Vault أو لا شيء</li>
                  <li className="flex gap-2.5"><IcX size={14} className="mt-1 shrink-0 text-clay-500" /> لا بيانات صحية في logs أو تحليلات طرف ثالث</li>
                  <li className="flex gap-2.5"><IcX size={14} className="mt-1 shrink-0 text-clay-500" /> لا نشر يتجاوز بوابة أمنية حمراء</li>
                  <li className="flex gap-2.5"><IcCheck size={14} className="mt-1 shrink-0 text-pine-400" /> الوصول صفر-ثقة: كل طلب يُتحقق منه دائمًا</li>
                </ul>
              </div>
              <p className="mt-5 text-[10px] text-pine-300/70 num">مرجعية: OWASP ASVS L2 · NIST 800-63 · PDPL</p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===== notifications ===== */}
      <section id="arch-notify" className="scroll-mt-24 space-y-5">
        <Reveal>
          <div>
            <h3 className="font-display text-2xl font-bold text-ink">معمارية الإشعارات</h3>
            <p className="mt-1 text-sm text-ink/50">قناة موحدة تختار الوسيط المناسب حسب حساسية الحدث وتفضيل المريض</p>
          </div>
        </Reveal>
        <Reveal delay={80}>
          <div className="card p-5 lg:p-7">
            <div className="no-scrollbar overflow-x-auto">
              <div className="flex min-w-[820px] items-stretch gap-0">
                {FLOW.map((f, i) => (
                  <div key={f.t} className="flex flex-1 items-center">
                    <div className="group w-full rounded-xl border border-line bg-mist/50 p-4 text-center transition-all duration-300 hover:-translate-y-1 hover:border-sea-500/50 hover:bg-sea-50/60 hover:shadow-md">
                      <span className={cx("mx-auto flex h-10 w-10 items-center justify-center rounded-full text-white", i === 2 ? "bg-honey-500" : i === 3 ? "bg-pine-600" : i === 4 ? "bg-clay-500/85" : "bg-sea-500")}>
                        {i === 0 ? <IcStetho size={18} /> : i === 1 ? <IcServer size={18} /> : i === 2 ? <IcSmartphone size={18} /> : i === 3 ? <IcGlobe size={18} /> : <IcBell size={18} />}
                      </span>
                      <p className="mt-2.5 text-xs font-bold text-ink">{f.t}</p>
                      <p className="mt-1 text-[10px] leading-4 text-ink/50">{f.d}</p>
                    </div>
                    {i < FLOW.length - 1 && (
                      <div className="flex w-8 shrink-0 items-center px-1"><div className="flow-line w-full" /></div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-1.5 border-t border-line pt-4">
              {["تسجيل توكن FCM عند الدخول", "رسائل صامتة لتحديث الصندوق", "قوائم مواضيع (مواعيد/وصفات/تنبيهات)", "طابور إعادة محاولة بأس أسي", "إسكات ليلي باحترام تفضيل المريض"].map((c) => (
                <span key={c} className="rounded-lg bg-mist px-2.5 py-1.5 text-[10px] font-semibold text-ink/60">{c}</span>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* ===== permissions ===== */}
      <section id="arch-perms" className="scroll-mt-24 space-y-5">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-2xl font-bold text-ink">مصفوفة الصلاحيات RBAC</h3>
              <p className="mt-1 text-sm text-ink/50">أقل امتياز ممكن، مع ABAC إضافي: الطبيب يرى مرضاه أو من فُوّض له بموافقة موثقة</p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-bold text-ink/50">
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-pine-100 ring-1 ring-pine-300" /> كامل</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-honey-50 ring-1 ring-honey-400" /> مقيد</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-mist ring-1 ring-line" /> مرفوض</span>
            </div>
          </div>
        </Reveal>
        <Reveal delay={80}>
          <div className="card overflow-hidden">
            <div className="grid grid-cols-[2fr_repeat(3,0.8fr)] items-center gap-2 border-b border-line bg-pine-950 px-5 py-3.5 text-center">
              <span className="text-start text-xs font-bold text-pine-200">الصلاحية</span>
              {["الإدارة", "الطبيب", "المريض"].map((r) => (
                <span key={r} className="text-xs font-bold text-white">{r}</span>
              ))}
            </div>
            <div className="divide-y divide-line/70">
              {PERMS.map((p, i) => (
                <div key={p.f} className={cx("grid grid-cols-[2fr_repeat(3,0.8fr)] items-center gap-2 px-5 py-3 transition hover:bg-pine-50/40", i % 2 === 1 && "bg-mist/40")}>
                  <span className="text-xs font-semibold text-ink/80">{p.f}</span>
                  <PermCell v={p.admin} /><PermCell v={p.doctor} /><PermCell v={p.patient} />
                </div>
              ))}
            </div>
            <div className="border-t border-line bg-mist/50 px-5 py-3 text-[11px] leading-5 text-ink/50">
              «مقيد» = قراءة فقط أو ضمن نطاق الموافقة. كل قرار وصول يُسجَّل في سلسلة التدقيق: من، متى، على أي سجل، ولماذا.
            </div>
          </div>
        </Reveal>
      </section>

      {/* ===== roadmap ===== */}
      <section id="arch-roadmap" className="scroll-mt-24 space-y-5">
        <Reveal>
          <div>
            <h3 className="font-display text-2xl font-bold text-ink">خارطة الطريق — ~١٨ أسبوعًا للإطلاق الآمن</h3>
            <p className="mt-1 text-sm text-ink/50">كل مرحلة تنتهي ببوابة جودة قبل فتح التالية</p>
          </div>
        </Reveal>
        <div className="relative space-y-4 before:absolute before:inset-y-2 before:start-[19px] before:w-0.5 before:rounded before:bg-line">
          {ROADMAP.map((ph, i) => (
            <Reveal key={ph.t} delay={i * 90}>
              <div className="relative flex gap-5 ps-0">
                <span className={cx("relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 font-display text-sm font-bold",
                  i === 0 ? "border-pine-600 bg-pine-600 text-white" : "border-line bg-white text-ink/45")}>
                  {i + 1}
                </span>
                <div className="card group min-w-0 flex-1 p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-pine-300 hover:shadow-md">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h4 className="font-display text-base font-bold text-ink">{ph.t}</h4>
                    <Tag tone={i === 0 ? "pine" : "mist"}>{ph.w}</Tag>
                    {i === 2 && <Tag tone="clay">بوابة Pen-Test</Tag>}
                  </div>
                  <p className="mt-1.5 text-xs leading-6 text-ink/55">{ph.d}</p>
                  <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                    {ph.items.map((it) => (
                      <p key={it} className="flex items-center gap-2 text-[11px] font-semibold text-ink/65">
                        <IcCheck size={13} className="shrink-0 text-pine-600" /> {it}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
}
