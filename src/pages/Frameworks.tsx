import { useEffect, useRef, useState } from "react";
import { cx } from "../lib/utils";
import { Reveal, Tag, useToast } from "../components/ui";
import { IcAlert, IcCheck, IcCopy, IcCpu, IcLayers, IcShield, IcTrend } from "../components/icons";
import type { Route } from "../components/Layout";

type Fw = "nestjs" | "fastapi" | "django" | "flask";

const FWS: Record<Fw, { name: string; lang: string; tag: string; color: string }> = {
  nestjs: { name: "NestJS", lang: "TypeScript / Node", tag: "هيكل مؤسساتي جاهز", color: "#d63a5c" },
  fastapi: { name: "FastAPI", lang: "Python", tag: "أسرع إطار بايثون", color: "#009688" },
  django: { name: "Django", lang: "Python", tag: "كل شيء من العلبة", color: "#2f8f5b" },
  flask: { name: "Flask", lang: "Python", tag: "بسيط ومرن", color: "#4b5c6b" },
};

const AXES = ["الأمان الجاهز", "سلامة الأنواع", "الزمن الفعلي", "الأداء والتوازي", "منظومة جاهزة", "سهولة البدء"];
const WEIGHTS = [0.2, 0.15, 0.2, 0.15, 0.15, 0.15];

const SCORES: Record<Fw, number[]> = {
  nestjs: [8, 9, 9, 8, 7, 6],
  fastapi: [6, 8, 7, 8, 5, 8],
  django: [9, 6, 5, 6, 10, 7],
  flask: [4, 4, 4, 5, 4, 9],
};

const total = (fw: Fw) =>
  Math.round(SCORES[fw].reduce((s, v, i) => s + v * WEIGHTS[i], 0) * 10) / 10;

const RANKING = (Object.keys(SCORES) as Fw[]).map((fw) => ({ fw, t: total(fw) })).sort((a, b) => b.t - a.t);

/* ================= helpers ================= */

function useLerped(target: number[], dur = 550): number[] {
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);
  useEffect(() => {
    const from = [...fromRef.current];
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const cur = target.map((v, i) => from[i] + (v - from[i]) * e);
      setDisplay(cur);
      fromRef.current = cur;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.join(",")]);
  return display;
}

const arNum = (n: number) => new Intl.NumberFormat("ar-u-nu-latn", { maximumFractionDigits: 1 }).format(n);

/* ================= radar ================= */

const CX = 150, CY = 142, R = 100;
const pt = (i: number, v: number) => {
  const a = ((-90 + i * 60) * Math.PI) / 180;
  return [CX + (R * v / 10) * Math.cos(a), CY + (R * v / 10) * Math.sin(a)] as const;
};

function Radar({ fw }: { fw: Fw }) {
  const vals = useLerped(SCORES[fw]);
  const color = FWS[fw].color;
  const ring = (v: number) => Array.from({ length: 6 }, (_, i) => pt(i, v).join(",")).join(" ");
  return (
    <svg viewBox="0 0 300 284" className="mx-auto w-full max-w-[340px]">
      {[2, 4, 6, 8, 10].map((v) => (
        <polygon key={v} points={ring(v)} fill="none" stroke="#13251e" strokeOpacity={v === 10 ? 0.16 : 0.07} strokeWidth={1} />
      ))}
      {AXES.map((_, i) => {
        const [x, y] = pt(i, 10);
        return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="#13251e" strokeOpacity={0.08} strokeWidth={1} />;
      })}
      <polygon
        points={vals.map((v, i) => pt(i, v).join(",")).join(" ")}
        fill={color} fillOpacity={0.16} stroke={color} strokeWidth={2.5} strokeLinejoin="round"
        style={{ transition: "fill 0.4s, stroke 0.4s" }}
      />
      {vals.map((v, i) => {
        const [x, y] = pt(i, v);
        return <circle key={i} cx={x} cy={y} r={4} fill={color} stroke="#fff" strokeWidth={1.5} style={{ transition: "fill 0.4s" }} />;
      })}
      {AXES.map((label, i) => {
        const [x, y] = pt(i, 12.6);
        return (
          <text key={label} x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#13251e" opacity={0.62}>
            {label}
          </text>
        );
      })}
    </svg>
  );
}

/* ================= decision engine ================= */

type Team = "ts" | "py" | "any";

function recommend(team: Team, realtime: boolean, admin: boolean, ai: boolean) {
  const s: Record<Fw, number> = { nestjs: 7.9, fastapi: 6.95, django: 7.15, flask: 4.9 };
  const why: Record<Fw, string[]> = { nestjs: [], fastapi: [], django: [], flask: [] };

  if (team === "ts") {
    s.nestjs += 2.2; s.fastapi += 0.3; s.django -= 0.5; s.flask -= 0.5;
    why.nestjs.push("فريقك يتقن TypeScript — نفس لغة الواجهة الحالية، فتنتقل الأنواع والعقود بين الطرفين بلا ترجمة");
  }
  if (team === "py") {
    s.fastapi += 2.3; s.django += 1.9; s.nestjs -= 1.6;
    why.fastapi.push("فريقك بايثون — FastAPI يمنحهم أداءً حديثًا وتحقق Pydantic من اليوم الأول");
    why.django.push("بايثون مع منظومة ناضجة وأمان مدمج");
  }
  if (realtime) {
    s.nestjs += 1.6; s.fastapi += 0.4; s.django -= 1.1; s.flask -= 1.4;
    why.nestjs.push("المراسلة الفورية تحتاج WebSocket أصيلًا — بوابات NestJS تدعمه مع مصادقة وغرف جاهزة");
    why.fastapi.push("Starlette يدعم WebSocket لكن الغرف والمصادقة تجميع يدوي");
  } else {
    s.django += 0.4;
  }
  if (admin) {
    s.django += 2.1; s.fastapi -= 1.0; s.flask -= 1.0;
    why.django.push("لوحة إدارة جاهزة من العلبة توفّر أسابيع من العمل الداخلي");
  }
  if (ai) {
    s.fastapi += 2.0; s.nestjs -= 0.4;
    why.fastapi.push("ميزات الذكاء الاصطناعي الطبية أسهل بكثير بمكتبات بايثون");
    why.nestjs.push("يمكن لاحقًا تشغيل نماذج ML كخدمة FastAPI منفصلة خلف بوابة NestJS نفسها");
  }

  const winner = (Object.keys(s) as Fw[]).reduce((a, b) => (s[b] > s[a] ? b : a));
  const reasons = why[winner].length ? why[winner] : [
    winner === "nestjs" ? "التوازن الأعلى بين الأمان والزمن الفعلي وسلامة الأنواع"
    : winner === "fastapi" ? "أداء بايثون الحديث مع توثيق OpenAPI تلقائي"
    : winner === "django" ? "المنظومة الأكثر اكتمالًا مع أمان افتراضي قوي"
    : "مناسب للنماذج المصغرة فقط",
  ];
  return { winner, score: s[winner], reasons };
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; l: string }[] }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-mist/60 p-1">
      {options.map((o) => (
        <button key={o.v} onClick={() => onChange(o.v)}
          className={cx("rounded-md px-2 py-2 text-xs font-bold transition-all", value === o.v ? "bg-pine-900 text-white shadow" : "text-ink/50 hover:text-ink")}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

function YesNo({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-mist/60 p-1">
      {[{ v: true, l: "نعم" }, { v: false, l: "لا" }].map((o) => (
        <button key={String(o.v)} onClick={() => onChange(o.v)}
          className={cx("rounded-md px-2 py-2 text-xs font-bold transition-all", on === o.v ? "bg-pine-900 text-white shadow" : "text-ink/50 hover:text-ink")}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

/* ================= security matrix data ================= */

type SecLevel = "built" | "official" | "manual";
const SEC_META: Record<SecLevel, { l: string; cls: string; dot: string }> = {
  built: { l: "جاهز", cls: "bg-pine-50 text-pine-700", dot: "bg-pine-500" },
  official: { l: "إضافة رسمية", cls: "bg-sea-50 text-sea-700", dot: "bg-sea-500" },
  manual: { l: "تجميع يدوي", cls: "bg-honey-50 text-honey-700", dot: "bg-honey-500" },
};
const SEC_ROWS: { f: string; v: Record<Fw, SecLevel> }[] = [
  { f: "تجزئة كلمات المرور (Argon2)", v: { nestjs: "official", fastapi: "manual", django: "built", flask: "manual" } },
  { f: "جلسات وحماية CSRF", v: { nestjs: "official", fastapi: "manual", django: "built", flask: "official" } },
  { f: "تحقق DTO / Validation", v: { nestjs: "built", fastapi: "built", django: "built", flask: "manual" } },
  { f: "حد المعدل Rate Limiting", v: { nestjs: "official", fastapi: "official", django: "official", flask: "official" } },
  { f: "حراس RBAC مركزية", v: { nestjs: "built", fastapi: "manual", django: "built", flask: "manual" } },
  { f: "اعتراضات تدقيق Audit", v: { nestjs: "built", fastapi: "manual", django: "built", flask: "manual" } },
  { f: "WebSocket مصادَق", v: { nestjs: "built", fastapi: "official", django: "official", flask: "official" } },
  { f: "توثيق OpenAPI تلقائي", v: { nestjs: "official", fastapi: "built", django: "official", flask: "official" } },
];

const STARTERS: { fw: Fw; lines: [string, string] }[] = [
  { fw: "nestjs", lines: ["npm i -g @nestjs/cli", "nest new nabd-api && cd nabd-api && npm run start:dev"] },
  { fw: "fastapi", lines: ["pip install \"fastapi[standard]\"", "fastapi dev main.py"] },
  { fw: "django", lines: ["pip install django", "django-admin startproject nabd_api && python manage.py runserver"] },
  { fw: "flask", lines: ["pip install flask", "flask --app app run"] },
];

/* ================= page ================= */

export default function Frameworks({ nav }: { nav: (r: Route) => void }) {
  const { push } = useToast();
  const [sel, setSel] = useState<Fw>("nestjs");
  const [team, setTeam] = useState<Team>("ts");
  const [realtime, setRealtime] = useState(true);
  const [adminPanel, setAdminPanel] = useState(false);
  const [ai, setAi] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const rec = recommend(team, realtime, adminPanel, ai);

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      window.setTimeout(() => setCopied(null), 1600);
      push("success", "نُسخ الأمر إلى الحافظة");
    } catch {
      push("error", "تعذّر النسخ — انسخه يدويًا");
    }
  };

  return (
    <div className="space-y-8">
      {/* ===== opening board ===== */}
      <section className="grid items-start gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Reveal>
          <div>
            <p className="flex items-center gap-2 text-xs font-bold text-pine-600">
              <IcCpu size={15} /> قرار معماري · الخلفية
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold leading-tight text-ink lg:text-[34px]">
              نزال الإطارات:
              <span className="text-pine-600"> NestJS</span> في مواجهة ثلاثي بايثون
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink/55">
              تقييم موزون لاحتياجات منصة طبية: الأمان ٢٠٪، الزمن الفعلي ٢٠٪، سلامة الأنواع والأداء والمنظومة وسهولة البدء للباقي. اضغط أي إطار لعرض بصمته على الرادار.
            </p>
          </div>

          <div className="mt-5 space-y-2.5">
            {RANKING.map(({ fw, t }, rank) => {
              const m = FWS[fw];
              const active = sel === fw;
              return (
                <button key={fw} onClick={() => setSel(fw)}
                  className={cx(
                    "group grid w-full grid-cols-[auto_1fr_auto] items-center gap-4 rounded-xl border px-4 py-3.5 text-start transition-all duration-200",
                    active ? "border-pine-500 bg-white shadow-md shadow-pine-900/5" : "border-line bg-white/70 hover:-translate-y-0.5 hover:border-pine-200 hover:bg-white"
                  )}>
                  <span className={cx("font-display w-9 text-3xl font-bold leading-none", rank === 0 ? "text-pine-600" : "text-ink/20")}>{rank + 1}</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-ink">{m.name}</span>
                      <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white num" style={{ backgroundColor: m.color }}>{m.lang}</span>
                      {rank === 0 && <Tag tone="pine"><IcCheck size={11} /> اختيار نَبض</Tag>}
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-mist">
                      <span className="anim-grow-bar block h-full rounded-full transition-all duration-700"
                        style={{ width: `${t * 10}%`, background: m.color, transformOrigin: "right" }} />
                    </span>
                    <span className="mt-1 block text-[11px] text-ink/45">{m.tag}</span>
                  </span>
                  <span className="num font-display text-2xl font-bold" style={{ color: m.color }}>{arNum(t)}</span>
                </button>
              );
            })}
          </div>
        </Reveal>

        <Reveal delay={120}>
          <div className="card sticky top-0 p-5">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(FWS) as Fw[]).map((fw) => (
                <button key={fw} onClick={() => setSel(fw)}
                  className={cx("rounded-full border px-3 py-1.5 text-xs font-bold transition-all",
                    sel === fw ? "text-white shadow" : "border-line bg-white text-ink/55 hover:border-ink/20")}
                  style={sel === fw ? { backgroundColor: FWS[fw].color, borderColor: FWS[fw].color } : undefined}>
                  {FWS[fw].name}
                </button>
              ))}
            </div>
            <Radar fw={sel} />
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-line pt-3">
              {AXES.map((a, i) => (
                <div key={a} className="flex items-center justify-between text-[11px]">
                  <span className="text-ink/55">{a}</span>
                  <span className="num font-bold" style={{ color: FWS[sel].color }}>{SCORES[sel][i]}/10</span>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* ===== decision engine ===== */}
      <section className="card overflow-hidden">
        <div className="border-b border-line bg-pine-950 px-6 py-5 pattern-cross">
          <h3 className="font-display flex items-center gap-2 text-lg font-bold text-white"><IcTrend size={19} className="text-pine-300" /> أداة القرار — عدّل سياقك وشاهد التوصية تتغير</h3>
        </div>
        <div className="grid gap-6 p-6 lg:grid-cols-[1fr_1.1fr]">
          <div className="space-y-5">
            <div>
              <label className="field-label">لغة فريقك الأقوى</label>
              <Seg value={team} onChange={setTeam} options={[{ v: "ts", l: "TypeScript" }, { v: "py", l: "Python" }, { v: "any", l: "لا يهم" }]} />
            </div>
            <div>
              <label className="field-label">هل تحتاج مراسلة وإشعارات لحظية قوية؟</label>
              <YesNo on={realtime} onChange={setRealtime} />
            </div>
            <div>
              <label className="field-label">هل تريد لوحة إدارة داخلية جاهزة؟</label>
              <YesNo on={adminPanel} onChange={setAdminPanel} />
            </div>
            <div>
              <label className="field-label">هل تخطط لميزات ذكاء اصطناعي طبي؟</label>
              <YesNo on={ai} onChange={setAi} />
            </div>
          </div>
          <div key={rec.winner} className="anim-scale flex flex-col rounded-2xl border-2 p-6" style={{ borderColor: FWS[rec.winner].color, backgroundColor: FWS[rec.winner].color + "0d" }}>
            <p className="text-[11px] font-bold text-ink/45">التوصية لسياقك الحالي</p>
            <p className="font-display mt-1 text-4xl font-bold" style={{ color: FWS[rec.winner].color }}>{FWS[rec.winner].name}</p>
            <p className="mt-1 text-xs font-semibold text-ink/50">{FWS[rec.winner].lang} · نقاط السياق: <span className="num">{arNum(rec.score)}</span></p>
            <ul className="mt-4 space-y-2.5">
              {rec.reasons.map((r) => (
                <li key={r} className="flex items-start gap-2.5 text-sm leading-6 text-ink/75">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: FWS[rec.winner].color }} />
                  {r}
                </li>
              ))}
            </ul>
            {rec.winner !== "nestjs" && (
              <p className="mt-auto flex items-start gap-2 rounded-lg bg-white/70 px-3.5 py-2.5 pt-3 text-[11px] leading-5 text-ink/55">
                <IcLayers size={14} className="mt-0.5 shrink-0 text-pine-600" />
                خيار هجين شائع: واجهة API أساسية بالإطار المختار + خدمة بايثون مستقلة لأي نماذج ML مستقبلية.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ===== dimension table ===== */}
      <section>
        <Reveal>
          <h3 className="font-display mb-4 text-xl font-bold text-ink">التفصيل بُعدًا بُعدًا</h3>
        </Reveal>
        <Reveal delay={80}>
          <div className="card overflow-hidden">
            <div className="no-scrollbar overflow-x-auto">
              <div className="min-w-[720px]">
                <div className="grid grid-cols-[1.3fr_repeat(4,1fr)] border-b border-line bg-mist/60 px-5 py-2.5 text-[11px] font-bold text-ink/45">
                  <span>البعد</span>
                  {(Object.keys(FWS) as Fw[]).map((fw) => <span key={fw}>{FWS[fw].name}</span>)}
                </div>
                {AXES.map((axis, ai) => {
                  const best = Math.max(...(Object.keys(SCORES) as Fw[]).map((fw) => SCORES[fw][ai]));
                  return (
                    <div key={axis} className={cx("grid grid-cols-[1.3fr_repeat(4,1fr)] items-center gap-3 px-5 py-3.5 transition hover:bg-pine-50/30", ai % 2 === 1 && "bg-mist/30")}>
                      <span className="text-sm font-bold text-ink/75">{axis}</span>
                      {(Object.keys(FWS) as Fw[]).map((fw) => {
                        const v = SCORES[fw][ai];
                        return (
                          <span key={fw} className="flex items-center gap-2">
                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist">
                              <span className="anim-grow-bar block h-full rounded-full" style={{ width: `${v * 10}%`, background: FWS[fw].color, transformOrigin: "right", animationDelay: `${ai * 60}ms` }} />
                            </span>
                            <span className={cx("num w-6 text-xs", v === best ? "font-bold text-ink" : "text-ink/40")}>{v}</span>
                          </span>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="border-t border-line bg-mist/50 px-5 py-2.5 text-[11px] leading-5 text-ink/45">
              <b>قراءة سريعة:</b> Django يتفوق بالأمان والمنظومة الجاهزة، NestJS بالأنواع والـ realtime، FastAPI بالأداء وسهولة البدء، وFlask لا يتقدم في أي بُعد حاسم لمنصة طبية.
            </div>
          </div>
        </Reveal>
      </section>

      {/* ===== security matrix ===== */}
      <section className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        <Reveal>
          <div className="card h-full overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
              <IcShield size={17} className="text-pine-600" />
              <h3 className="font-display text-base font-bold text-ink">معركة الأمان: ماذا يأتي جاهزًا؟</h3>
            </div>
            <div className="no-scrollbar overflow-x-auto">
              <div className="min-w-[640px]">
                <div className="grid grid-cols-[1.4fr_repeat(4,1fr)] border-b border-line bg-mist/60 px-5 py-2.5 text-[11px] font-bold text-ink/45">
                  <span>القدرة الأمنية</span>
                  {(Object.keys(FWS) as Fw[]).map((fw) => <span key={fw}>{FWS[fw].name}</span>)}
                </div>
                {SEC_ROWS.map((row, ri) => (
                  <div key={row.f} className={cx("grid grid-cols-[1.4fr_repeat(4,1fr)] items-center gap-2 px-5 py-2.5 transition hover:bg-pine-50/30", ri % 2 === 1 && "bg-mist/30")}>
                    <span className="text-xs font-bold text-ink/75">{row.f}</span>
                    {(Object.keys(FWS) as Fw[]).map((fw) => {
                      const lv = SEC_META[row.v[fw]];
                      return (
                        <span key={fw} className={cx("flex w-fit items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-bold", lv.cls)}>
                          <span className={cx("h-1.5 w-1.5 rounded-full", lv.dot)} />{lv.l}
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <div className="card h-full p-6">
            <h3 className="font-display flex items-center gap-2 text-base font-bold text-ink"><IcAlert size={17} className="text-honey-500" /> أين يقع كل إطار؟</h3>
            <div className="mt-4 space-y-3">
              {([
                ["nestjs", "اختره إذا", "كنت تبني منتجًا طويل العمر بواجهات ويب وموبايل، وتحتاج صلاحيات وتدقيقًا وrealtime منذ اليوم الأول."],
                ["fastapi", "اختره إذا", "فريقك بايثون، أو المنتج يدور حول بيانات وذكاء اصطناعي، مع استعداد لتجميع طبقة المصادقة والإدارة."],
                ["django", "اختره إذا", "أردت أسرع إطلاق لمنتج إداري ثقيل المحتوى، والـ realtime لديك ثانوي (يمكن دفعه لخدمة قنوات منفصلة)."],
                ["flask", "تجاوزه إذا", "كان المشروع أكبر من نموذج مصغر — كل ما تحتاجه طبقات تجميعها يدويًا وتوثيقها على عاتقك."],
              ] as [Fw, string, string][]).map(([fw, head, body]) => (
                <div key={fw} className="rounded-xl border border-line p-4 transition hover:border-pine-200">
                  <p className="flex items-center gap-2 text-sm font-bold text-ink">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: FWS[fw].color }} />
                    {FWS[fw].name} — {head}
                  </p>
                  <p className="mt-1.5 text-xs leading-5 text-ink/55">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* ===== starters + verdict ===== */}
      <section className="grid gap-6 xl:grid-cols-[1fr_1.15fr]">
        <Reveal>
          <div className="card h-full p-6">
            <h3 className="font-display text-base font-bold text-ink">جرّب كلًا منها في دقيقة</h3>
            <div className="mt-4 space-y-3">
              {STARTERS.map(({ fw, lines }) => (
                <div key={fw} className="overflow-hidden rounded-xl border border-line" style={{ borderInlineStartWidth: 3, borderInlineStartColor: FWS[fw].color }}>
                  <div className="flex items-center justify-between bg-mist/70 px-3.5 py-2">
                    <span className="text-xs font-bold text-ink/70">{FWS[fw].name} <span className="font-normal text-ink/40">· {FWS[fw].lang}</span></span>
                    <button onClick={() => void copy(fw, lines.join("\n"))}
                      className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-bold text-pine-700 transition hover:bg-pine-50">
                      {copied === fw ? <><IcCheck size={12} /> نُسخ</> : <><IcCopy size={12} /> نسخ</>}
                    </button>
                  </div>
                  <pre dir="ltr" className="overflow-x-auto bg-pine-950 px-4 py-3 text-start font-mono text-[11px] leading-6 text-pine-200">
                    {lines.map((l) => <span key={l} className="block"><span className="text-pine-500">$ </span>{l}</span>)}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <div className="pattern-cross flex h-full flex-col rounded-2xl border border-pine-800 bg-pine-950 p-7">
            <p className="text-[11px] font-bold text-pine-300">الحكم النهائي لمنصة نَبض</p>
            <h3 className="font-display mt-2 text-3xl font-bold leading-snug text-white lg:text-4xl">
              NestJS يبني الخلفية.
              <span className="text-pine-300"> والرقم ٧٫٩ ليس صدفة.</span>
            </h3>
            <ul className="mt-5 space-y-3 text-sm leading-6 text-pine-100/85">
              <li className="flex gap-3"><IcCheck size={17} className="mt-1 shrink-0 text-pine-400" /> WebSocket أصيل بمصادقة وغرف — المراسلة والإشعارات اللحظية بلا إضافات هشة</li>
              <li className="flex gap-3"><IcCheck size={17} className="mt-1 shrink-0 text-pine-400" /> Guards + Interceptors تعني RBAC وسجل التدقيق بنمط واحد يتكرر، لا اختراعات في كل مسار</li>
              <li className="flex gap-3"><IcCheck size={17} className="mt-1 shrink-0 text-pine-400" /> أنواع مشتركة مع هذه الواجهة React نفسها — عقد API واحد يحمي الطرفين من الانحراف</li>
              <li className="flex gap-3"><IcCheck size={17} className="mt-1 shrink-0 text-pine-400" /> إذا جاء فريق بايثون لاحقًا: FastAPI كخدمة ML منفصلة خلف نفس البوابة، دون إعادة بناء</li>
            </ul>
            <div className="mt-auto pt-6">
              <button onClick={() => nav({ page: "architecture" })}
                className="inline-flex items-center gap-2 rounded-xl bg-pine-500 px-5 py-3 text-sm font-bold text-white transition-all hover:bg-pine-400 hover:shadow-lg hover:shadow-pine-500/25">
                <IcLayers size={17} /> العودة لمخطط البنية الكامل
              </button>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
