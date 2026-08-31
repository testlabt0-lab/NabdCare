import { useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast, Btn, Modal } from "../components/ui";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import { cx } from "../lib/utils";
import { IcEye, IcEyeOff, IcFingerprint, IcLock, IcPulse, IcShieldCheck, IcUser, IcDb, IcStetho, IcChat } from "../components/icons";

const DEMO = [
  { label: "طبيب", sub: "د. أحمد المصري", u: "doctor", icon: <IcStetho size={17} /> },
  { label: "مريضة", sub: "مريم السالم", u: "patient", icon: <IcUser size={17} /> },
  { label: "إدارة", sub: "ليلى الحسن", u: "reception", icon: <IcDb size={17} /> },
];

const FEATURES = [
  { icon: <IcShieldCheck size={16} />, t: "تشفير كامل للقناة", s: "الرسائل السريرية محمية طرفًا إلى طرف" },
  { icon: <IcDb size={16} />, t: "سجل تدقيق شامل", s: "كل قراءة وتعديل موثّق بطابع زمني" },
  { icon: <IcChat size={16} />, t: "تواصل فوري مع المرضى", s: "متابعة الأعراض بين المواعيد" },
];

export default function Login() {
  const { login, loginWithPasskey } = useAuth();
  const { push } = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const [pkSetup, setPkSetup] = useState(false);
  const [pkU, setPkU] = useState("");
  const [pkP, setPkP] = useState("");
  const [pkBusy, setPkBusy] = useState(false);
  const [pkErr, setPkErr] = useState("");

  const doPasskeyLogin = async () => {
    setBusy("pk");
    setError("");
    try {
      const user = await loginWithPasskey();
      push("success", `مرحبًا ${user.name} — دخول موثّق بمستشعر الجهاز`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر التحقق من المفتاح");
      setShake((s) => s + 1);
    } finally {
      setBusy(null);
    }
  };

  const doPkSetup = async (e: FormEvent) => {
    e.preventDefault();
    setPkBusy(true);
    setPkErr("");
    try {
      const r = await api.passkeySetup(pkU.trim(), pkP);
      push("success", `سُجّل مفتاح الأمان لحساب ${r.name} — يمكنك الآن الدخول بلمسة`);
      setPkSetup(false);
      setPkU("");
      setPkP("");
    } catch (ex) {
      setPkErr(ex instanceof ApiError ? ex.message : "تعذّر تسجيل المفتاح");
    } finally {
      setPkBusy(false);
    }
  };

  const doLogin = async (u: string, p: string, key: string) => {
    setBusy(key);
    setError("");
    try {
      const user = await login(u, p);
      push("success", `مرحبًا ${user.name} — تم تأمين الجلسة`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر الاتصال بالخادم");
      setShake((s) => s + 1);
    } finally {
      setBusy(null);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("أدخل اسم المستخدم وكلمة المرور");
      setShake((s) => s + 1);
      return;
    }
    doLogin(username, password, "form");
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.15fr]">
      {/* ---------- form side ---------- */}
      <div className="pattern-dots flex flex-col justify-center px-6 py-10 sm:px-14 lg:px-20">
        <div className="w-full max-w-md">
          <div className="reveal flex items-center gap-3">
            <span className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-pine-900 text-pine-300">
              <IcPulse size={26} />
              <span className="absolute -bottom-1 -end-1 h-3.5 w-3.5 rounded-full border-2 border-mist bg-pine-500 pulse-dot" />
            </span>
            <div>
              <p className="font-display text-3xl font-bold leading-8 text-ink">نَبض</p>
              <p className="text-[11px] font-medium text-ink/45">منصة العيادة الآمنة · v2.4</p>
            </div>
          </div>

          <h1 className="font-display reveal mt-9 text-3xl font-bold leading-snug text-ink" style={{ animationDelay: "80ms" }}>
            تسجيل الدخول إلى المنصة
          </h1>
          <p className="reveal mt-2 text-sm leading-6 text-ink/55" style={{ animationDelay: "140ms" }}>
            وصولك مسجّل في سجل التدقيق. استخدم حسابك المؤسسي للمتابعة.
          </p>

          <form key={shake} onSubmit={onSubmit} className={cx("reveal mt-7 space-y-4", shake > 0 && "anim-shake")} style={{ animationDelay: "200ms" }}>
            <div>
              <label className="field-label">اسم المستخدم</label>
              <div className="relative">
                <IcUser size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/30" />
                <input value={username} onChange={(e) => setUsername(e.target.value)} className="field ps-10" placeholder="doctor" dir="ltr" style={{ textAlign: "left" }} autoComplete="username" />
              </div>
            </div>
            <div>
              <label className="field-label">كلمة المرور</label>
              <div className="relative">
                <IcLock size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/30" />
                <input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field ps-10 pe-11"
                  placeholder="••••••"
                  dir="ltr"
                  style={{ textAlign: "left" }}
                  autoComplete="current-password"
                />
                <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute end-3 top-1/2 -translate-y-1/2 text-ink/35 transition hover:text-pine-600" aria-label="إظهار كلمة المرور">
                  {showPw ? <IcEyeOff size={17} /> : <IcEye size={17} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="anim-scale flex items-center gap-2 rounded-lg border border-clay-500/30 bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-clay-500" />
                {error}
              </div>
            )}

            <Btn type="submit" loading={busy === "form"} className="w-full py-3 text-base">
              دخول آمن
              <IcShieldCheck size={17} />
            </Btn>
          </form>

          {/* passkeys (WebAuthn) */}
          <div className="reveal mt-4 grid grid-cols-2 gap-2.5" style={{ animationDelay: "250ms" }}>
            <button
              onClick={() => void doPasskeyLogin()}
              disabled={busy !== null}
              className="flex items-center justify-center gap-2 rounded-xl border border-pine-200 bg-pine-50 px-3 py-3 text-xs font-bold text-pine-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-pine-400 hover:shadow-md disabled:opacity-50"
              title="دخول بدون كلمة مرور عبر مستشعر الجهاز"
            >
              {busy === "pk" ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <IcFingerprint size={18} />
              )}
              الدخول بمفتاح الأمان
            </button>
            <button
              onClick={() => setPkSetup(true)}
              className="flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-3 py-3 text-xs font-bold text-ink/60 transition-all duration-200 hover:-translate-y-0.5 hover:border-pine-300 hover:text-pine-700 hover:shadow-md"
            >
              <IcFingerprint size={18} />
              إعداد مفتاح جديد
            </button>
          </div>

          <div className="reveal mt-8" style={{ animationDelay: "280ms" }}>
            <div className="mb-3 flex items-center gap-3">
              <span className="h-px flex-1 bg-line" />
              <span className="text-[11px] font-semibold text-ink/40">حسابات العرض التجريبي</span>
              <span className="h-px flex-1 bg-line" />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {DEMO.map((d) => (
                <button
                  key={d.u}
                  disabled={busy !== null}
                  onClick={() => doLogin(d.u, "123456", d.u)}
                  className="group rounded-xl border border-line bg-white p-3 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-pine-300 hover:shadow-md disabled:opacity-50"
                >
                  <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-pine-50 text-pine-600 transition group-hover:bg-pine-600 group-hover:text-white">
                    {busy === d.u ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : d.icon}
                  </span>
                  <span className="mt-2 block text-xs font-bold text-ink">{d.label}</span>
                  <span className="block text-[10px] text-ink/40">{d.sub}</span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-center text-[11px] text-ink/35">
              كلمة المرور لجميع الحسابات: <b className="num" dir="ltr">123456</b> — البيانات تُحفظ محليًا في متصفحك
            </p>
          </div>
        </div>
      </div>

      {/* passkey setup */}
      {pkSetup && (
        <Modal title="إعداد مفتاح أمان" subtitle="تحقق من حسابك ثم وافق من مستشعر الجهاز (بصمة / وجه / PIN)" onClose={() => !pkBusy && setPkSetup(false)}>
          <form onSubmit={(e) => void doPkSetup(e)} className="space-y-4">
            <div>
              <label className="field-label">اسم المستخدم</label>
              <input className="field" dir="ltr" style={{ textAlign: "left" }} value={pkU} onChange={(e) => setPkU(e.target.value)} placeholder="doctor" autoComplete="username" />
            </div>
            <div>
              <label className="field-label">كلمة المرور</label>
              <input type="password" className="field" dir="ltr" style={{ textAlign: "left" }} value={pkP} onChange={(e) => setPkP(e.target.value)} autoComplete="current-password" />
            </div>
            {pkErr && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{pkErr}</p>}
            <p className="flex items-start gap-2 rounded-lg bg-pine-50 px-3.5 py-2.5 text-[11px] leading-5 text-pine-700">
              <IcFingerprint size={15} className="mt-0.5 shrink-0" />
              يُنفَّذ التسجيل عبر WebAuthn الحقيقي في متصفحك — يتطلب اتصالًا آمنًا (HTTPS أو localhost) ومستشعرًا متاحًا.
            </p>
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Btn type="button" variant="ghost" onClick={() => setPkSetup(false)} disabled={pkBusy}>إلغاء</Btn>
              <Btn type="submit" loading={pkBusy}><IcFingerprint size={15} /> تسجيل المفتاح</Btn>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------- visual side ---------- */}
      <div className="pattern-cross relative hidden overflow-hidden bg-pine-950 lg:block">
        <div className="absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-pine-800/40 to-transparent" />
        <div className="relative flex h-full flex-col justify-between p-14">
          <div className="reveal" style={{ animationDelay: "120ms" }}>
            <p className="font-display text-7xl font-extrabold leading-none text-white">نَبض<span className="text-pine-400">.</span></p>
            <p className="mt-3 max-w-sm font-display text-xl font-medium leading-8 text-pine-200">
              منظومة واحدة لإدارة المرضى، المواعيد، والتواصل السريري الآمن.
            </p>
          </div>

          <div className="reveal" style={{ animationDelay: "240ms" }}>
            <svg viewBox="0 0 640 120" className="w-full" preserveAspectRatio="none" style={{ height: 110 }}>
              <defs>
                <linearGradient id="ecgFade" x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0" stopColor="#2e9b77" stopOpacity="0" />
                  <stop offset="0.2" stopColor="#2e9b77" />
                  <stop offset="1" stopColor="#7cc4a6" />
                </linearGradient>
              </defs>
              <path
                className="ecg-path"
                d="M0 70 H90 L110 70 L122 34 L134 96 L146 20 L158 70 H240 L255 70 L264 48 L274 88 L284 30 L296 70 H400 L420 70 L432 40 L444 100 L456 24 L468 70 H560 L575 70 L585 52 L595 84 L605 44 L615 70 H640"
                fill="none"
                stroke="url(#ecgFade)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M0 70 H90 L110 70 L122 34 L134 96 L146 20 L158 70 H240 L255 70 L264 48 L274 88 L284 30 L296 70 H400 L420 70 L432 40 L444 100 L456 24 L468 70 H560 L575 70 L585 52 L595 84 L605 44 L615 70 H640"
                fill="none"
                stroke="#14523f"
                strokeWidth="1.5"
                opacity="0.6"
              />
            </svg>
            <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-pine-300/80">
              <span className="h-2 w-2 rounded-full bg-pine-400 pulse-dot" />
              مراقبة حية — النظام يعمل بكامل طاقته
            </p>
          </div>

          <div className="space-y-3">
            {FEATURES.map((f, i) => (
              <div key={f.t} className="reveal flex items-center gap-4 rounded-xl border border-pine-800/70 bg-pine-900/50 px-4 py-3.5 backdrop-blur-sm transition-colors hover:border-pine-700" style={{ animationDelay: `${320 + i * 90}ms` }}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-pine-800 text-pine-300">{f.icon}</span>
                <div>
                  <p className="text-sm font-bold text-white">{f.t}</p>
                  <p className="text-[11px] text-pine-300/75">{f.s}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
