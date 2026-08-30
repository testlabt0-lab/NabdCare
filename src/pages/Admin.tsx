import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import type { AuditEntry, Settings, User } from "../lib/types";
import { cx, download, timeAgo } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, Reveal, SkeletonRows, Tag, Toggle, useToast } from "../components/ui";
import { IcAlert, IcCheckCircle, IcDb, IcDownload, IcInfo, IcRefresh, IcSearch, IcShield, IcShieldCheck, IcUsers } from "../components/icons";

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

/* ================= admin page ================= */

export default function Admin() {
  const { user } = useAuth();
  const { push } = useToast();
  const [tab, setTab] = useState<"staff" | "security" | "data">("staff");
  const [users, setUsers] = useState<User[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stats, setStats] = useState<{ table: string; count: number }[]>([]);
  const [busyToggle, setBusyToggle] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    api.listUsers().then(setUsers).catch(() => setUsers([]));
    api.getSettings().then(setSettings).catch(() => {});
    api.tableStats().then(setStats).catch(() => {});
  }, []);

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
          {([["staff", "الطاقم والحسابات", <IcUsers key="i" size={16} />], ["security", "سياسات الأمان", <IcShield key="i" size={16} />], ["data", "قاعدة البيانات", <IcDb key="i" size={16} />]] as const).map(([k, l, ic]) => (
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
