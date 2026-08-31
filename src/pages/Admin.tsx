import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import type { Appointment, AuditEntry, Branch, Patient, Settings, User } from "../lib/types";
import type { WeeklyReport } from "../lib/api";
import { cx, download, timeAgo, todayISO, addDaysISO, fmtDateShort } from "../lib/utils";
import { useActiveBranch } from "../lib/branch";
import { Avatar, Btn, Empty, Modal, Reveal, SkeletonRows, Tag, Toggle, useToast } from "../components/ui";
import VitalsChart from "../components/VitalsChart";
import { IcAlert, IcBranch, IcCalendar, IcCheckCircle, IcDb, IcDownload, IcInfo, IcPhone, IcPlus, IcPrinter, IcRefresh, IcSearch, IcShield, IcShieldCheck, IcSparkle, IcTrend, IcUsers } from "../components/icons";

/* ================= audit page ================= */

export function AuditPage() {
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [sev, setSev] = useState<"all" | AuditEntry["severity"]>("all");
  const [q, setQ] = useState("");

  useEffect(() => { api.listAudit().then(setAudit).catch(() => setAudit([])); }, []);

  const list = useMemo(() => {
    if (!audit) return null;
    const s = q.trim();
    return audit.filter((e) => (sev === "all" || e.severity === sev) && (!s || e.action.includes(s) || e.details.includes(s) || e.userName.includes(s)));
  }, [audit, sev, q]);

  const Sev = ({ s }: { s: AuditEntry["severity"] }) =>
    s === "critical" ? <Tag tone="clay">حرج</Tag> : s === "warning" ? <Tag tone="honey">تنبيه</Tag> : <Tag tone="pine">معلومة</Tag>;

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1">
            <IcSearch size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field ps-10" placeholder="ابحث في الأحداث…" />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-white p-1">
            {([["all", "الكل"], ["info", "معلومات"], ["warning", "تنبيهات"], ["critical", "حرجة"]] as const).map(([v, l]) => (
              <button key={v} onClick={() => setSev(v)}
                className={cx("rounded-md px-3 py-1.5 text-xs font-bold transition", sev === v ? "bg-pine-900 text-white" : "text-ink/50 hover:text-ink")}>{l}</button>
            ))}
          </div>
        </div>
      </Reveal>

      <Reveal delay={80}>
        <div className="card overflow-hidden">
          {list === null ? <SkeletonRows n={7} /> : list.length === 0 ? (
            <Empty icon={<IcShield size={26} />} title="لا أحداث مطابقة" hint="عدّل المرشحات لعرض المزيد" />
          ) : (
            <div className="divide-y divide-line/70">
              {list.slice(0, 40).map((e, i) => (
                <div key={e.id} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-mist/50" style={{ animationDelay: `${i * 25}ms` }}>
                  <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                    e.severity === "critical" ? "bg-clay-50 text-clay-600" : e.severity === "warning" ? "bg-honey-50 text-honey-700" : "bg-pine-50 text-pine-600")}>
                    {e.severity === "critical" ? <IcAlert size={16} /> : e.severity === "warning" ? <IcInfo size={16} /> : <IcCheckCircle size={16} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink">{e.action}</p>
                    <p className="truncate text-xs text-ink/50">{e.details} — <b>{e.userName}</b></p>
                  </div>
                  <Sev s={e.severity} />
                  <span className="w-24 shrink-0 text-end text-[11px] text-ink/40 num">{timeAgo(e.at)}</span>
                </div>
              ))}
            </div>
          )}
          {list && list.length > 0 && (
            <div className="border-t border-line bg-mist/50 px-5 py-2.5 text-[11px] text-ink/45">
              عرض <b className="num">{Math.min(40, list.length)}</b> من <b className="num">{list.length}</b> حدثًا — تُحتفظ السجلات لمدة ١٢ شهرًا
            </div>
          )}
        </div>
      </Reveal>
    </div>
  );
}

/* ================= operational insights ================= */

function InsightsTab({ appts, patients }: { appts: Appointment[]; patients: Patient[] }) {
  const activeBranch = useActiveBranch();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const t = todayISO();

  useEffect(() => { api.listBranches().then(setBranches).catch(() => {}); }, []);

  const genReport = async () => {
    setReportBusy(true);
    try {
      const r = await api.generateBranchReport(activeBranch);
      setReport(r);
    } catch {
      /* surfaced by the engine */
    } finally {
      setReportBusy(false);
    }
  };
  const live = appts.filter((a) => a.status !== "cancelled");
  const completed = appts.filter((a) => a.status === "completed");
  const cancelled = appts.filter((a) => a.status === "cancelled");
  const cancelRate = appts.length ? Math.round((cancelled.length / appts.length) * 100) : 0;
  const newPatients = patients.filter((p) => p.createdAt.slice(0, 10) >= addDaysISO(-30)).length;
  const thisWeek = live.filter((a) => a.date >= addDaysISO(-6) && a.date <= t).length;

  /* completed visits per week — last 8 weeks */
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const start = addDaysISO(-(7 * (8 - i)));
    const end = addDaysISO(-(7 * (8 - i)) + 6);
    return {
      label: fmtDateShort(start),
      value: completed.filter((a) => a.date >= start && a.date <= end).length,
    };
  });

  /* busiest hours (08→19) */
  const hours = Array.from({ length: 12 }, (_, i) => {
    const h = String(8 + i).padStart(2, "0");
    return { h, n: live.filter((a) => a.time.startsWith(h)).length };
  });
  const maxHour = Math.max(1, ...hours.map((x) => x.n));

  /* status mix donut */
  const mix = ([
    ["completed", "مكتملة", "#9db8ab"],
    ["confirmed", "مؤكدة", "#177a5b"],
    ["in-progress", "قيد الكشف", "#2f7fa3"],
    ["pending", "بانتظار التأكيد", "#dfa32f"],
    ["cancelled", "ملغاة", "#e05b45"],
  ] as const).map(([s, l, c]) => ({ s, l, c, n: appts.filter((a) => a.status === s).length }));
  const totalMix = Math.max(1, mix.reduce((x, m) => x + m.n, 0));
  let acc = 0;
  const grad = mix
    .filter((m) => m.n > 0)
    .map((m) => {
      const from = (acc / totalMix) * 100;
      acc += m.n;
      const to = (acc / totalMix) * 100;
      return `${m.c} ${from}% ${to}%`;
    })
    .join(", ");

  const KPI = ({ icon, l, v, sub, tone }: { icon: React.ReactNode; l: string; v: number; sub: string; tone?: string }) => (
    <div className="card group p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between">
        <span className={cx("flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-110", tone ?? "bg-pine-100 text-pine-700")}>{icon}</span>
        <span className="num font-display text-3xl font-bold text-ink">{v}</span>
      </div>
      <p className="mt-3 text-sm font-bold text-ink">{l}</p>
      <p className="text-[11px] text-ink/45">{sub}</p>
    </div>
  );

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KPI icon={<IcCalendar size={19} />} l="زيارات هذا الأسبوع" v={thisWeek} sub="مؤكدة وقيد الكشف ومكتملة" />
          <KPI icon={<IcCheckCircle size={19} />} l="زيارات مكتملة" v={completed.length} sub="منذ بدء التشغيل" tone="bg-sea-50 text-sea-700" />
          <KPI icon={<IcAlert size={19} />} l="نسبة الإلغاء" v={cancelRate} sub={`${cancelled.length} موعدًا ملغيًا`} tone="bg-clay-50 text-clay-600" />
          <KPI icon={<IcUsers size={19} />} l="مرضى جدد (30 يومًا)" v={newPatients} sub="نمو قاعدة الملفات" tone="bg-honey-50 text-honey-700" />
        </div>
      </Reveal>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Reveal delay={80}>
          <div className="card p-5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-display flex items-center gap-2 text-base font-bold"><IcTrend size={18} className="text-pine-600" /> الزيارات المكتملة أسبوعيًا</h3>
              <Tag tone="pine">آخر ٨ أسابيع</Tag>
            </div>
            <VitalsChart
              labels={weekly.map((w) => w.label)}
              unit="زيارة"
              series={[{ key: "v", label: "زيارات", color: "#177a5b", values: weekly.map((w) => w.value) }]}
              height={210}
            />
          </div>
        </Reveal>

        <Reveal delay={140}>
          <div className="card p-5">
            <h3 className="font-display mb-4 text-base font-bold">توزيع حالات المواعيد</h3>
            <div className="flex items-center gap-6">
              <div className="relative h-36 w-36 shrink-0 rounded-full transition-transform duration-300 hover:scale-105" style={{ background: `conic-gradient(${grad})` }}>
                <div className="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-white">
                  <span className="num font-display text-2xl font-bold text-ink">{appts.length}</span>
                  <span className="text-[10px] font-bold text-ink/45">موعدًا</span>
                </div>
              </div>
              <div className="flex-1 space-y-2">
                {mix.map((m) => (
                  <div key={m.s} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: m.c }} />
                    <span className="flex-1 font-semibold text-ink/65">{m.l}</span>
                    <span className="num font-bold text-ink">{m.n}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>

      <Reveal delay={200}>
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-base font-bold">أكثر ساعات اليوم ازدحامًا</h3>
            <p className="text-[11px] text-ink/45">عدد المواعيد غير الملغاة لكل ساعة</p>
          </div>
          <div className="flex h-32 items-end gap-2">
            {hours.map((x, i) => (
              <div key={x.h} className="group flex flex-1 flex-col items-center gap-1.5">
                <span className="num text-[10px] font-bold text-ink/0 transition group-hover:text-pine-700">{x.n}</span>
                <div
                  className={cx("anim-grow-bar w-full rounded-t-md transition-colors", x.n === maxHour && x.n > 0 ? "bg-clay-500" : "bg-pine-500/80 group-hover:bg-pine-600")}
                  style={{ height: `${Math.max(6, (x.n / maxHour) * 100)}%`, animationDelay: `${i * 40}ms` }}
                />
                <span className="num text-[10px] font-bold text-ink/40" dir="ltr">{x.h}</span>
              </div>
            ))}
          </div>
        </div>
      </Reveal>

      <Reveal delay={260}>
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line bg-gradient-to-l from-pine-50/70 to-white px-5 py-4">
            <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-pine-900 text-pine-300">
              <IcSparkle size={19} />
              <span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-honey-400 pulse-dot" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-base font-bold">التقرير التشغيلي الأسبوعي</h3>
              <p className="text-[11px] text-ink/45">
                يولّده محرك التحليل من بيانات {activeBranch ? branches.find((b) => b.id === activeBranch)?.name ?? "الفرع النشط" : "كامل الفروع"} — جاهز للطباعة أو PDF
              </p>
            </div>
            <Btn variant="dark" loading={reportBusy} onClick={() => void genReport()}><IcSparkle size={15} /> توليد التقرير</Btn>
            {report && <Btn variant="outline" onClick={() => window.print()}><IcPrinter size={15} /> طباعة</Btn>}
          </div>
          {report && (
            <div className="print-area anim-fade space-y-4 p-6">
              <div className="flex items-end justify-between border-b-2 border-pine-900 pb-3">
                <div>
                  <p className="font-display text-xl font-extrabold text-pine-900">{report.title}</p>
                  <p className="num mt-0.5 text-xs text-ink/50">{report.period}</p>
                </div>
                <span className="font-display text-2xl font-extrabold text-pine-200">نَبض</span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {report.kpis.map((k) => (
                  <div key={k.label} className="rounded-lg border border-line bg-mist/40 px-2 py-2.5 text-center">
                    <p className="num font-display text-lg font-bold text-pine-800">{k.value}</p>
                    <p className="text-[9px] font-bold text-ink/45">{k.label}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-2.5">
                {report.paragraphs.map((p, i) => <p key={i} className="text-xs leading-6 text-ink/75">{p}</p>)}
              </div>
              <p className="num border-t border-line pt-3 text-[10px] text-ink/35">وُلّد آليًا {timeAgo(report.generatedAt)} — وثيقة تشغيلية داخلية</p>
            </div>
          )}
        </div>
      </Reveal>
    </div>
  );
}

/* ================= branches tab ================= */

function BranchesTab({ branches, stats, onAdd }: {
  branches: Branch[];
  stats: { branchId: string; patients: number; doctors: number; todayAppts: number }[];
  onAdd: () => void;
}) {
  const activeBranch = useActiveBranch();
  const st = (id: string) => stats.find((s) => s.branchId === id);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink/45">إحصاءات شاملة لكل فرع — غيّر نطاق العرض من الشريط العلوي لتصفية المنصة كاملة</p>
        <Btn onClick={onAdd}><IcPlus size={16} /> فرع جديد</Btn>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {branches.map((b, i) => {
          const s = st(b.id);
          return (
            <Reveal key={b.id} delay={i * 60}>
              <div className="card group overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
                <div className="h-1.5 transition-all duration-300 group-hover:h-2.5" style={{ background: b.color }} />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm transition-transform group-hover:scale-110" style={{ background: b.color }}>
                      <IcBranch size={21} />
                    </span>
                    <Tag tone={b.active ? "pine" : "mist"}>{b.active ? "نشط" : "موقوف"}</Tag>
                  </div>
                  <h3 className="font-display mt-3 text-base font-bold text-ink">{b.name}</h3>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink/45">
                    <span className="flex items-center gap-1"><IcUsers size={12} /> {b.manager}</span>
                    <span className="num flex items-center gap-1" dir="ltr"><IcPhone size={11} /> {b.phone}</span>
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
                    {([["مرضى", s?.patients ?? 0], ["أطباء", s?.doctors ?? 0], ["مواعيد اليوم", s?.todayAppts ?? 0]] as const).map(([l, v]) => (
                      <div key={l}>
                        <p className="num font-display text-xl font-bold" style={{ color: b.color }}>{v}</p>
                        <p className="text-[10px] font-bold text-ink/40">{l}</p>
                      </div>
                    ))}
                  </div>
                  {activeBranch === b.id && (
                    <p className="anim-fade mt-3 rounded-lg bg-pine-50 px-3 py-1.5 text-center text-[10px] font-bold text-pine-700">هذا هو النطاق المعروض الآن</p>
                  )}
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}

function BranchForm({ onCancel, onDone }: { onCancel: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [f, setF] = useState({ name: "", city: "الرياض", manager: "", phone: "", color: "#14654c" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const COLORS = ["#14654c", "#2f7fa3", "#b3652e", "#7a4fa3", "#a83c5b", "#3d7a8c"];

  const submit = async () => {
    if (!f.name.trim() || !f.manager.trim()) { setErr("اسم الفرع ومديره حقلان إلزاميان"); return; }
    setBusy(true); setErr("");
    try {
      await api.createBranch(f);
      push("success", "افتُتح الفرع وأضيف إلى النطاقات");
      onDone();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "تعذّر الإنشاء");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="field-label">اسم الفرع *</label>
          <input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="مثال: مكة — فرع العزيزية" />
        </div>
        <div>
          <label className="field-label">المدينة</label>
          <input className="field" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
        </div>
        <div>
          <label className="field-label">مدير الفرع *</label>
          <input className="field" value={f.manager} onChange={(e) => setF({ ...f, manager: e.target.value })} />
        </div>
        <div>
          <label className="field-label">هاتف الفرع</label>
          <input className="field num" dir="ltr" style={{ textAlign: "left" }} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01xxxxxxxx" />
        </div>
        <div>
          <label className="field-label">اللون المميز</label>
          <div className="flex gap-2 pt-1.5">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setF({ ...f, color: c })}
                className={cx("h-8 w-8 rounded-full transition-transform hover:scale-110", f.color === c && "ring-2 ring-ink ring-offset-2")}
                style={{ background: c }} aria-label={c} />
            ))}
          </div>
        </div>
      </div>
      {err && <p className="rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn variant="ghost" onClick={onCancel}>إلغاء</Btn>
        <Btn loading={busy} onClick={() => void submit()}><IcBranch size={15} /> افتتاح الفرع</Btn>
      </div>
    </div>
  );
}

/* ================= admin page ================= */

export default function Admin() {
  const { user } = useAuth();
  const { push } = useToast();
  const [tab, setTab] = useState<"staff" | "security" | "data" | "insights" | "branches">("staff");
  const [users, setUsers] = useState<User[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stats, setStats] = useState<{ table: string; count: number }[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [bstats, setBstats] = useState<{ branchId: string; patients: number; doctors: number; todayAppts: number }[]>([]);
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [busyToggle, setBusyToggle] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    api.listUsers().then(setUsers).catch(() => setUsers([]));
    api.getSettings().then(setSettings).catch(() => {});
    api.tableStats().then(setStats).catch(() => {});
    api.listAppointments().then(setAppts).catch(() => {});
    api.listPatients().then(setPatients).catch(() => {});
    void reloadBranches();
  }, []);

  const reloadBranches = () => {
    api.listBranches().then(setBranches).catch(() => {});
    api.branchStats().then(setBstats).catch(() => {});
  };

  const toggleActive = async (u: User, v: boolean) => {
    setBusyToggle(u.id);
    try {
      await api.setUserActive(u.id, v);
      push("success", v ? `فُعّل حساب ${u.name}` : `أُوقف حساب ${u.name}`);
      api.listUsers().then(setUsers).catch(() => {});
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر التعديل");
    } finally {
      setBusyToggle(null);
    }
  };

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await api.saveSettings(settings);
      push("success", "حُفظت إعدادات الأمان");
    } finally {
      setSaving(false);
    }
  };

  const doExport = async () => {
    setExporting(true);
    try {
      const json = await api.exportData();
      download(`nabd-backup-${new Date().toISOString().slice(0, 10)}.json`, json);
      push("success", "نُزّلت النسخة الاحتياطية وسُجّلت في التدقيق");
    } finally {
      setExporting(false);
    }
  };

  const doReset = async () => {
    setResetting(true);
    try {
      await api.resetData();
      push("success", "أُعيد تهيئة قاعدة البيانات التجريبية");
      setConfirmReset(false);
      window.setTimeout(() => window.location.reload(), 900);
    } catch (e) {
      push("error", e instanceof Error ? e.message : "تعذّرت إعادة التهيئة");
    } finally {
      setResetting(false);
    }
  };

  const maxCount = Math.max(1, ...stats.map((s) => s.count));

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="flex gap-1.5 rounded-xl border border-line bg-white p-1.5">
          {([["staff", "الطاقم والحسابات", <IcUsers key="i" size={16} />], ["security", "سياسات الأمان", <IcShield key="i" size={16} />], ["data", "قاعدة البيانات", <IcDb key="i" size={16} />], ["insights", "مؤشرات التشغيل", <IcTrend key="i" size={16} />], ["branches", "الفروع", <IcBranch key="i" size={16} />]] as const).map(([k, l, ic]) => (
            <button key={k} onClick={() => setTab(k)}
              className={cx("flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition-all",
                tab === k ? "bg-pine-900 text-white shadow" : "text-ink/50 hover:bg-mist hover:text-ink")}>
              {ic}<span className="hidden sm:inline">{l}</span>
            </button>
          ))}
        </div>
      </Reveal>

      {tab === "staff" && (
        <Reveal delay={80}>
          <div className="card overflow-hidden">
            <div className="hidden grid-cols-[2fr_1fr_1fr_0.8fr_0.7fr] items-center gap-3 border-b border-line bg-mist/60 px-5 py-2.5 text-[11px] font-bold text-ink/45 md:grid">
              <span>الحساب</span><span>الدور</span><span>آخر دخول</span><span>التحقق الثنائي</span><span className="text-end">الحالة</span>
            </div>
            {users === null ? <SkeletonRows n={5} /> : (
              <div className="divide-y divide-line/70">
                {users.map((u) => (
                  <div key={u.id} className={cx("grid grid-cols-1 items-center gap-3 px-5 py-3.5 md:grid-cols-[2fr_1fr_1fr_0.8fr_0.7fr]", !u.active && "opacity-55")}>
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} color={u.color} size={40} />
                      <div>
                        <p className="text-sm font-bold text-ink">{u.name} {u.id === user!.id && <Tag tone="mist">أنت</Tag>}</p>
                        <p className="text-[11px] text-ink/45 num" dir="ltr">@{u.username}</p>
                      </div>
                    </div>
                    <div>
                      {u.role === "doctor" ? <Tag tone="pine">{u.specialty ?? "طبيب"}</Tag> : u.role === "admin" ? <Tag tone="sea">إدارة</Tag> : <Tag tone="honey">مريض</Tag>}
                    </div>
                    <span className="text-xs text-ink/50 num">{u.lastLogin ? timeAgo(u.lastLogin) : "لم يسجل دخولًا"}</span>
                    <span className={cx("flex w-fit items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-bold", u.twoFA ? "bg-pine-50 text-pine-700" : "bg-mist text-ink/40")}>
                      {u.twoFA ? <IcShieldCheck size={12} /> : <IcShield size={12} />}
                      {u.twoFA ? "مفعّل" : "معطّل"}
                    </span>
                    <div className="flex items-center justify-start gap-2 md:justify-end">
                      <span className="text-[11px] font-bold text-ink/45">{u.active ? "نشط" : "موقوف"}</span>
                      {u.id === user!.id ? (
                        <span className="text-[10px] text-ink/30">—</span>
                      ) : (
                        <Toggle on={u.active} label={`حالة ${u.name}`}
                          onChange={(v) => void toggleActive(u, v)} />
                      )}
                      {busyToggle === u.id && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-pine-300 border-t-pine-600" />}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Reveal>
      )}

      {tab === "security" && settings && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Reveal delay={80}>
            <div className="card p-6">
              <h3 className="font-display flex items-center gap-2 text-base font-bold"><IcShield size={18} className="text-pine-600" /> سياسات الجلسة والدخول</h3>
              <div className="mt-5 space-y-5">
                <div>
                  <label className="field-label">مهلة انتهاء الجلسة (بالدقائق)</label>
                  <select className="field" value={settings.sessionTimeoutMin} onChange={(e) => setSettings({ ...settings, sessionTimeoutMin: Number(e.target.value) })}>
                    {[15, 30, 60, 120].map((m) => <option key={m} value={m}>{m} دقيقة</option>)}
                  </select>
                </div>
                {([
                  ["strongPassword", "فرض كلمات مرور قوية", "٨ رموز على الأقل مع أرقام وحروف"],
                  ["require2FA", "طلب التحقق الثنائي للأطباء", "رمز مؤقت عند كل دخول جديد"],
                  ["autoLock", "قفل تلقائي عند الخمول", "يُطلب رمز PIN عند العودة"],
                ] as const).map(([k, title, sub]) => (
                  <div key={k} className="flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3.5 transition hover:border-pine-200">
                    <div>
                      <p className="text-sm font-bold text-ink">{title}</p>
                      <p className="text-[11px] text-ink/45">{sub}</p>
                    </div>
                    <Toggle on={settings[k]} label={title} onChange={(v) => setSettings({ ...settings, [k]: v })} />
                  </div>
                ))}
                <div className="flex justify-end border-t border-line pt-4">
                  <Btn loading={saving} onClick={() => void save()}>حفظ السياسات</Btn>
                </div>
              </div>
            </div>
          </Reveal>
          <Reveal delay={140}>
            <div className="card p-6">
              <h3 className="font-display flex items-center gap-2 text-base font-bold"><IcShieldCheck size={18} className="text-pine-600" /> حالة الامتثال</h3>
              <div className="mt-4 space-y-2.5">
                {[
                  ["تشفير القناة (TLS 1.3)", true],
                  ["تجزئة كلمات المرور (Salted Hash)", true],
                  ["سجل تدقيق غير قابل للتعديل", true],
                  ["نسخ احتياطي تلقائي يومي", true],
                  ["التحقق الثنائي للطاقم", settings.require2FA],
                ].map(([l, ok]) => (
                  <div key={l as string} className={cx("flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-semibold", (ok as boolean) ? "bg-pine-50 text-pine-700" : "bg-honey-50 text-honey-700")}>
                    {ok ? <IcCheckCircle size={16} /> : <IcAlert size={16} />}
                    {l as string}
                    <span className="ms-auto text-[10px]">{ok ? "مستوفى" : "يحتاج إجراء"}</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-[11px] leading-5 text-ink/40">
                هذه بيئة عرض تجريبية: تُخزَّن البيانات في متصفحك وتحاكي الواجهة خدمة خلفية وقاعدة بيانات علائقية كاملة.
              </p>
            </div>
          </Reveal>
        </div>
      )}

      {tab === "data" && (
        <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
          <Reveal delay={80}>
            <div className="card p-6">
              <h3 className="font-display flex items-center gap-2 text-base font-bold"><IcDb size={18} className="text-pine-600" /> حجم الجداول</h3>
              <div className="mt-5 space-y-3.5">
                {stats.map((s, i) => (
                  <div key={s.table}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-bold text-ink/70">{s.table}</span>
                      <span className="num font-bold text-pine-700">{s.count} سجل</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-mist">
                      <div className="anim-grow-bar h-full rounded-full bg-gradient-to-l from-pine-400 to-pine-600"
                        style={{ width: `${(s.count / maxCount) * 100}%`, transformOrigin: "right", animationDelay: `${i * 80}ms` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
          <Reveal delay={140}>
            <div className="card p-6">
              <h3 className="font-display text-base font-bold">النسخ الاحتياطي والصيانة</h3>
              <div className="mt-4 space-y-3">
                <button onClick={() => void doExport()} disabled={exporting}
                  className="flex w-full items-center gap-3 rounded-xl border border-line px-4 py-3.5 text-start transition hover:border-pine-300 hover:bg-pine-50 disabled:opacity-50">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-pine-100 text-pine-600">
                    {exporting ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-pine-300 border-t-pine-600" /> : <IcDownload size={18} />}
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-ink">تنزيل نسخة كاملة (JSON)</span>
                    <span className="block text-[11px] text-ink/45">جميع الجداول مع سجل التدقيق</span>
                  </span>
                </button>
                <button onClick={() => setConfirmReset(true)}
                  className="flex w-full items-center gap-3 rounded-xl border border-clay-500/30 px-4 py-3.5 text-start transition hover:bg-clay-50">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-clay-50 text-clay-600"><IcRefresh size={18} /></span>
                  <span>
                    <span className="block text-sm font-bold text-clay-700">إعادة تهيئة البيانات التجريبية</span>
                    <span className="block text-[11px] text-ink/45">يمحو التعديلات ويعيد البذور الأصلية</span>
                  </span>
                </button>
              </div>
            </div>
          </Reveal>
        </div>
      )}

      {tab === "insights" && (
        <InsightsTab appts={appts} patients={patients} />
      )}

      {tab === "branches" && (
        <BranchesTab branches={branches} stats={bstats} onAdd={() => setCreatingBranch(true)} />
      )}

      {creatingBranch && (
        <Modal title="افتتاح فرع جديد" subtitle="يُضاف الفرع فورًا ويظهر في مبدّل النطاق أعلى الشاشة" onClose={() => setCreatingBranch(false)}>
          <BranchForm onCancel={() => setCreatingBranch(false)} onDone={() => { setCreatingBranch(false); reloadBranches(); }} />
        </Modal>
      )}

      {confirmReset && (
        <Modal title="إعادة تهيئة القاعدة" onClose={() => !resetting && setConfirmReset(false)}>
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-clay-500/30 bg-clay-50 p-4">
              <IcAlert size={22} className="mt-0.5 shrink-0 text-clay-600" />
              <p className="text-sm leading-6 text-clay-700">سيُعاد بناء جميع الجداول (المرضى، المواعيد، الرسائل…) إلى حالتها الأولى. ننصح بتنزيل نسخة احتياطية أولًا.</p>
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmReset(false)} disabled={resetting}>تراجع</Btn>
              <Btn variant="danger" loading={resetting} onClick={() => void doReset()}><IcRefresh size={15} /> إعادة التهيئة</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
