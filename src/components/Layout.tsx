import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import type { AppNotification, Branch, Patient, Role } from "../lib/types";
import { cx, timeAgo, weekStart, isoDate } from "../lib/utils";
import { setActiveBranch, useActiveBranch } from "../lib/branch";
import {
  IcBell, IcBox, IcBranch, IcCalendar, IcCalendarPlus, IcCard, IcChat, IcCheck, IcCpu, IcDb, IcGrid, IcLayers, IcLogout, IcMap, IcPill, IcPulse, IcReceipt, IcRoute, IcSearch,
  IcShield, IcShieldCheck, IcStetho, IcTransfer, IcUser, IcUsers, IcX,
} from "./icons";
import { Avatar, PName, useToast } from "./ui";
import ConnectionPanel from "./ConnectionPanel";

export type Page = "dashboard" | "patients" | "patient" | "appointments" | "booking" | "messages" | "channels" | "cases" | "prescriptions" | "billing" | "referrals" | "inventory" | "admin" | "audit" | "profile" | "architecture" | "frameworks" | "api" | "roadmap";
export interface Route { page: Page; param?: string }

interface NavItem { key: Page; label: string; icon: (p: { size?: number }) => ReactNode; roles: Role[]; badge?: number }

const NAV: Omit<NavItem, "badge">[] = [
  { key: "dashboard", label: "لوحة التحكم", icon: (p) => <IcGrid {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "patients", label: "المرضى", icon: (p) => <IcUsers {...p} />, roles: ["doctor", "admin"] },
  { key: "appointments", label: "المواعيد", icon: (p) => <IcCalendar {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "booking", label: "احجز موعدك", icon: (p) => <IcCalendarPlus {...p} />, roles: ["patient"] },
  { key: "messages", label: "الرسائل", icon: (p) => <IcChat {...p} />, roles: ["doctor", "patient"] },
  { key: "channels", label: "القنوات", icon: (p) => <IcUsers {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "cases", label: "الحالات السريرية", icon: (p) => <IcStetho {...p} />, roles: ["doctor", "admin"] },
  { key: "prescriptions", label: "الوصفات", icon: (p) => <IcPill {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "billing", label: "الفوترة", icon: (p) => <IcReceipt {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "referrals", label: "التحويلات", icon: (p) => <IcTransfer {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "inventory", label: "مخزون الصيدلية", icon: (p) => <IcBox {...p} />, roles: ["doctor", "admin"] },
  { key: "profile", label: "ملفي الصحي", icon: (p) => <IcUser {...p} />, roles: ["patient"] },
  { key: "admin", label: "الإدارة والأمان", icon: (p) => <IcDb {...p} />, roles: ["admin"] },
  { key: "audit", label: "السجل الأمني", icon: (p) => <IcShield {...p} />, roles: ["doctor", "admin"] },
  { key: "architecture", label: "البنية والتقنية", icon: (p) => <IcLayers {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "frameworks", label: "نزال الإطارات", icon: (p) => <IcCpu {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "api", label: "دليل الـ API", icon: (p) => <IcRoute {...p} />, roles: ["doctor", "patient", "admin"] },
  { key: "roadmap", label: "خارطة المنتج", icon: (p) => <IcMap {...p} />, roles: ["doctor", "patient", "admin"] },
];

function BranchSwitcher() {
  const { user } = useAuth();
  const active = useActiveBranch();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    api.listBranches().then((b) => alive && setBranches(b)).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!user || user.role === "patient") return null;
  const allowed =
    user.role === "admin" || (user.branchIds ?? []).length === 0
      ? branches
      : branches.filter((b) => (user.branchIds ?? []).includes(b.id));
  if (allowed.length === 0) return null;
  const current = allowed.find((b) => b.id === active) ?? null;

  return (
    <div className="relative hidden sm:block">
      <button onClick={() => setOpen((v) => !v)} title="الفرع النشط — يفلتر المرضى والمواعيد"
        className={cx("flex items-center gap-2 rounded-full border px-3 py-2 text-[11px] font-bold transition-all",
          current ? "border-line bg-white text-ink/70 hover:border-pine-300 hover:text-pine-700" : "border-pine-300 bg-pine-50 text-pine-700")}>
        <span className="h-2 w-2 rounded-full" style={{ background: current?.color ?? "#177a5b" }} />
        <span className="max-w-28 truncate">{current ? current.name.split("—")[0].trim() : "كل الفروع"}</span>
        <IcBranch size={13} className="opacity-60" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="anim-scale absolute end-0 top-full z-40 mt-2 w-72 overflow-hidden rounded-xl border border-line bg-white shadow-xl">
            <p className="border-b border-line px-4 py-2.5 text-[10px] font-bold text-ink/40">نطاق العرض — يُفلتر المرضى والمواعيد فورًا</p>
            <button onClick={() => { setActiveBranch(null); setOpen(false); }}
              className={cx("flex w-full items-center gap-2.5 px-4 py-2.5 text-start text-xs font-bold transition hover:bg-pine-50", !active && "bg-pine-50 text-pine-700")}>
              <span className="h-2.5 w-2.5 rounded-full bg-pine-500" /> كل الفروع
              {!active && <IcCheck size={14} className="ms-auto text-pine-600" />}
            </button>
            {allowed.map((b) => (
              <button key={b.id} onClick={() => { setActiveBranch(b.id); setOpen(false); }}
                className={cx("flex w-full items-center gap-2.5 px-4 py-2.5 text-start text-xs font-bold transition hover:bg-pine-50",
                  active === b.id && "bg-pine-50 text-pine-700", !b.active && "opacity-50")}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                <span className="text-[9px] font-semibold text-ink/35">{b.city}</span>
                {active === b.id && <IcCheck size={14} className="text-pine-600" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function Layout({ route, nav, children }: { route: Route; nav: (r: Route) => void; children: ReactNode }) {
  const { user, logout, privacy, togglePrivacy } = useAuth();
  const { push } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Patient[]>([]);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      api.listNotifications().then((n) => alive && setNotifs(n)).catch(() => {});
      api.listConversations().then((cs) => alive && setUnreadMsgs(cs.reduce((s, c) => s + c.unread, 0))).catch(() => {});
    };
    load();
    const t = window.setInterval(load, 25000);
    return () => { alive = false; window.clearInterval(t); };
  }, [route]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setQ("");
    };
    window.addEventListener("mousedown", h);
    return () => window.removeEventListener("mousedown", h);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    let alive = true;
    const t = window.setTimeout(() => {
      api.listPatients().then((ps) => {
        if (!alive) return;
        const s = q.trim();
        setHits(ps.filter((p) => p.name.includes(s) || p.nationalId.includes(s) || p.phone.includes(s)).slice(0, 6));
      }).catch(() => {});
    }, 250);
    return () => { alive = false; window.clearTimeout(t); };
  }, [q]);

  const unreadNotifs = notifs.filter((n) => !n.read).length;
  const role = user!.role;
  const today = useMemo(() => isoDate(weekStart(new Date())), []);

  const items = NAV.filter((n) => n.roles.includes(role)).map((n) => ({
    ...n,
    badge: n.key === "messages" ? unreadMsgs : undefined,
  }));

  const pageTitle: Record<Page, string> = {
    dashboard: "لوحة التحكم", patients: "سجل المرضى", patient: "ملف المريض", appointments: role === "patient" ? "مواعيدي" : "جدول المواعيد",
    messages: "المراسلة الآمنة", prescriptions: "الوصفات الطبية", admin: "الإدارة والأمان", audit: "السجل الأمني", profile: "ملفي الصحي",
    channels: "قنوات الفريق", cases: "الحالات السريرية",
    billing: "الفوترة الإلكترونية", referrals: "التحويلات الطبية", inventory: "مخزون الصيدلية",
    booking: "احجز موعدك",
    architecture: "البنية والتقنية",
    frameworks: "نزال الإطارات",
    api: "دليل الـ API",
    roadmap: "خارطة المنتج",
  };

  const sidebar = (
    <aside className="pattern-cross flex h-full w-[248px] shrink-0 flex-col bg-pine-950 text-pine-100">
      <div className="flex items-center gap-3 px-5 pb-5 pt-6">
        <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-pine-800 text-pine-300">
          <IcPulse size={24} />
          <span className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-pine-950 bg-pine-400 pulse-dot" />
        </span>
        <div>
          <p className="font-display text-2xl font-bold leading-6 text-white">نَبض</p>
          <p className="text-[10px] font-medium text-pine-300/80">منصة العيادة الآمنة</p>
        </div>
      </div>

      <div className="mx-5 mb-4 flex items-center gap-2 rounded-lg bg-pine-900/70 px-3 py-2 text-[11px] text-pine-300">
        <IcShieldCheck size={14} className="text-pine-400" />
        <span>قناة مشفّرة · جلسة موثّقة</span>
        <span className="ms-auto h-1.5 w-1.5 rounded-full bg-pine-400 pulse-dot" />
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        <p className="px-2.5 pb-1.5 pt-2 text-[10px] font-bold tracking-wide text-pine-300/60">القوائم</p>
        {items.map((it) => {
          const active = route.page === it.key || (it.key === "patients" && route.page === "patient") || (it.key === "profile" && route.page === "patient" && role === "patient");
          return (
            <button
              key={it.key}
              onClick={() => { nav({ page: it.key }); setMobileOpen(false); }}
              className={cx(
                "group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
                active ? "bg-pine-800 text-white shadow-inner" : "text-pine-200/85 hover:bg-pine-900 hover:text-white"
              )}
            >
              <span className={cx("transition-colors", active ? "text-pine-300" : "text-pine-400/80 group-hover:text-pine-300")}>{it.icon({ size: 19 })}</span>
              {it.label}
              {it.badge ? (
                <span className="ms-auto rounded-full bg-clay-500 px-1.5 py-0.5 text-[10px] font-bold leading-3 text-white num">{it.badge}</span>
              ) : active ? (
                <span className="ms-auto h-1.5 w-1.5 rounded-full bg-pine-400" />
              ) : null}
            </button>
          );
        })}

        <div className="mx-2 mt-5 rounded-xl border border-pine-800 bg-pine-900/60 p-3.5">
          <p className="font-display text-sm font-bold text-white">مواعيد هذا الأسبوع</p>
          <p className="mt-0.5 text-[11px] leading-5 text-pine-300/80">
            تبدأ من السبت — راجع الجدول قبل بداية العيادة.
          </p>
          <button onClick={() => { nav({ page: "appointments", param: today }); setMobileOpen(false); }}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-pine-700 px-3 py-1.5 text-[11px] font-semibold text-pine-100 transition hover:bg-pine-600">
            <IcCalendar size={13} /> فتح الجدول
          </button>
        </div>
      </nav>

      <div className="border-t border-pine-800/80 p-4">
        <div className="flex items-center gap-3">
          <Avatar name={user!.name} color={user!.color} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user!.name}</p>
            <p className="truncate text-[11px] text-pine-300/80">{role === "doctor" ? user!.specialty : role === "admin" ? "إدارة العيادة" : "مريض"}</p>
          </div>
          <button onClick={() => logout()} title="تسجيل الخروج"
            className="rounded-lg p-2 text-pine-300 transition hover:bg-pine-900 hover:text-clay-500">
            <IcLogout size={18} />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-mist">
      <div className="hidden lg:block">{sidebar}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div className="anim-fade absolute inset-0 bg-pine-950/60" onClick={() => setMobileOpen(false)} />
          <div className="anim-slide-start absolute inset-y-0 start-0">{sidebar}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* topbar */}
        <header className="relative z-50 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur lg:px-7">
          <button className="rounded-lg p-2 text-ink/55 hover:bg-mist lg:hidden" onClick={() => setMobileOpen(true)} aria-label="القائمة">
            <IcGrid size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="font-display truncate text-lg font-bold leading-6 text-ink lg:text-xl">{pageTitle[route.page]}</h1>
            <p className="hidden text-[11px] text-ink/40 sm:block">{new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p>
          </div>

          <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
            {/* global search */}
            <div ref={searchRef} className="relative hidden md:block">
              <IcSearch size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink/35" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ابحث باسم المريض أو الهوية…"
                className="field w-64 rounded-full py-2 ps-9 text-[13px]"
              />
              {q.trim().length >= 2 && (
                <div className="anim-scale absolute start-0 top-full z-40 mt-2 w-72 overflow-hidden rounded-xl border border-line bg-white shadow-xl">
                  {hits.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-ink/45">لا نتائج مطابقة</p>
                  ) : hits.map((p) => (
                    <button key={p.id} onClick={() => { nav({ page: "patient", param: p.id }); setQ(""); }}
                      className="flex w-full items-center gap-3 px-3.5 py-2.5 text-start transition hover:bg-pine-50">
                      <Avatar name={p.name} color="#14654c" size={32} />
                      <span className="min-w-0">
                        <PName name={p.name} className="block truncate text-sm font-semibold text-ink" />
                        <span className="block text-[11px] text-ink/45 num">{p.phone} · {p.city}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <BranchSwitcher />
            <ConnectionPanel />

            {/* privacy mode */}
            <button
              onClick={togglePrivacy}
              title={privacy ? "إلغاء وضع الخصوصية" : "وضع الخصوصية — إخفاء أسماء المرضى"}
              className={cx(
                "relative flex items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-bold transition-all",
                privacy ? "border-honey-500/50 bg-honey-50 text-honey-700" : "border-line bg-white text-ink/50 hover:border-pine-300 hover:text-pine-700"
              )}
            >
              {privacy ? <IcShieldCheck size={15} /> : <IcShield size={15} />}
              <span className="hidden xl:inline">{privacy ? "الخصوصية مفعّلة" : "وضع الخصوصية"}</span>
            </button>

            {/* notifications */}
            <div className="relative">
              <button onClick={() => setNotifOpen((v) => !v)} aria-label="التنبيهات"
                className={cx("relative rounded-full border p-2.5 transition-all", notifOpen ? "border-pine-300 bg-pine-50 text-pine-700" : "border-line bg-white text-ink/55 hover:border-pine-300 hover:text-pine-700")}>
                <IcBell size={17} />
                {unreadNotifs > 0 && (
                  <span className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-clay-500 px-1 text-[9px] font-bold text-white num">{unreadNotifs}</span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="anim-scale absolute end-0 top-full z-40 mt-2 w-[min(88vw,340px)] overflow-hidden rounded-xl border border-line bg-white shadow-xl">
                    <div className="flex items-center justify-between border-b border-line px-4 py-3">
                      <p className="font-display text-sm font-bold">التنبيهات</p>
                      {unreadNotifs > 0 && (
                        <button onClick={() => api.markNotificationsRead().then(() => setNotifs((n) => n.map((x) => ({ ...x, read: true }))))}
                          className="text-[11px] font-semibold text-pine-600 hover:underline">تعليم الكل كمقروء</button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {notifs.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-ink/40">لا توجد تنبيهات</p>
                      ) : notifs.slice(0, 12).map((n) => (
                        <div key={n.id} className={cx("flex gap-3 border-b border-line/60 px-4 py-3 last:border-0", !n.read && "bg-pine-50/50")}>
                          <span className={cx("mt-1 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-ink/15" : n.kind === "message" ? "bg-sea-500" : n.kind === "rx" ? "bg-honey-500" : "bg-pine-500")} />
                          <div className="min-w-0 flex-1">
                            <p className={cx("text-xs leading-5", n.read ? "text-ink/55" : "font-semibold text-ink")}>{n.text}</p>
                            <p className="mt-0.5 text-[10px] text-ink/35 num">{timeAgo(n.at)}</p>
                            {n.action?.type === "appt" && (
                              <div className="mt-2 flex gap-1.5">
                                <button
                                  onClick={async () => {
                                    try {
                                      await api.setApptStatus(n.action!.appointmentId, "confirmed");
                                      setNotifs((old) => old.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
                                      push("success", "أكّدت حضور الموعد");
                                    } catch { push("error", "تعذّر التأكيد"); }
                                  }}
                                  className="flex items-center gap-1 rounded-md bg-pine-600 px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-pine-700">
                                  <IcCheck size={11} /> تأكيد الحضور
                                </button>
                                <button
                                  onClick={async () => {
                                    try {
                                      await api.setApptStatus(n.action!.appointmentId, "cancelled");
                                      setNotifs((old) => old.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
                                      push("success", "أُلغي الموعد");
                                    } catch { push("error", "تعذّر الإلغاء"); }
                                  }}
                                  className="flex items-center gap-1 rounded-md bg-clay-50 px-2.5 py-1 text-[10px] font-bold text-clay-600 transition hover:bg-clay-500 hover:text-white">
                                  <IcX size={11} /> اعتذار
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <button onClick={() => nav({ page: role === "patient" ? "profile" : "dashboard" })} className="hidden sm:block">
              <Avatar name={user!.name} color={user!.color} size={38} className="ring-2 ring-line transition hover:ring-pine-300" />
            </button>
          </div>
        </header>

        <main className="no-scrollbar flex-1 overflow-y-auto">
          <div key={route.page + (route.param ?? "")} className="anim-fade mx-auto w-full max-w-[1400px] p-4 lg:p-7">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export function LogoMark({ size = 44 }: { size?: number }) {
  return (
    <span className="relative flex items-center justify-center rounded-2xl bg-pine-800 text-pine-300" style={{ width: size, height: size }}>
      <IcStetho size={size * 0.55} />
    </span>
  );
}

export function CloseX() {
  return <IcX size={18} />;
}
