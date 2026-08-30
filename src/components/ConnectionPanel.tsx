import { useEffect, useState } from "react";
import {
  activeModeSync, getApiBase, getModePref, onModeChange, ping, resolveMode,
  setApiBase, setModePref, type ActiveMode, type ModePref,
} from "../lib/mode";
import { cx } from "../lib/utils";
import { Btn, Modal, useToast } from "./ui";
import { IcCheck, IcDb, IcServer, IcX } from "./icons";

const MODES: { key: ModePref; title: string; sub: string }[] = [
  { key: "auto", title: "تلقائي", sub: "يفحص الخادم عند البدء — متصل؟ حي : محاكاة" },
  { key: "live", title: "خادم حي", sub: "طلبات حقيقية إلى NestJS + PostgreSQL دائمًا" },
  { key: "demo", title: "محاكاة محلية", sub: "قاعدة البيانات داخل المتصفح — يعمل دون خادم" },
];

export default function ConnectionPanel() {
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ActiveMode | null>(activeModeSync());
  const [pref, setPref] = useState<ModePref>(getModePref());
  const [base, setBase] = useState(getApiBase());
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<null | boolean>(null);

  useEffect(() => {
    void resolveMode().then(setActive);
    return onModeChange(setActive);
  }, []);

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    const ok = await ping(base.trim().replace(/\/+$/, ""));
    setTestResult(ok);
    setTesting(false);
  };

  const save = () => {
    setModePref(pref);
    setApiBase(base);
    push("success", pref === "demo" ? "فُعّلت المحاكاة المحلية" : "حُفظت الإعدادات — يُعاد تشغيل الواجهة");
    setOpen(false);
    window.setTimeout(() => window.location.reload(), 700);
  };

  const live = active === "live";

  return (
    <>
      <button
        onClick={() => { setPref(getModePref()); setBase(getApiBase()); setTestResult(null); setOpen(true); }}
        title="إعدادات الاتصال بالخلفية"
        className={cx(
          "flex items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-bold transition-all",
          live
            ? "border-pine-500/40 bg-pine-50 text-pine-700"
            : "border-honey-500/40 bg-honey-50 text-honey-700"
        )}
      >
        {live ? <IcServer size={14} /> : <IcDb size={14} />}
        <span className="hidden xl:inline">{live ? "الخادم: متصل" : active === null ? "جارٍ الفحص…" : "محاكاة محلية"}</span>
        <span className={cx("h-1.5 w-1.5 rounded-full", live ? "bg-pine-500 pulse-dot" : "bg-honey-500")} />
      </button>

      {open && (
        <Modal title="الاتصال بالخلفية" subtitle="NestJS + PostgreSQL عبر /api/v1" onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <div className="space-y-2">
              {MODES.map((m) => (
                <button key={m.key} onClick={() => setPref(m.key)}
                  className={cx("flex w-full items-center gap-3 rounded-xl border p-3.5 text-start transition-all",
                    pref === m.key ? "border-pine-500 bg-pine-50 ring-2 ring-pine-500/15" : "border-line bg-white hover:border-pine-200")}>
                  <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                    pref === m.key ? "bg-pine-600 text-white" : "bg-mist text-ink/45")}>
                    {m.key === "live" ? <IcServer size={17} /> : m.key === "demo" ? <IcDb size={17} /> : <IcCheck size={17} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">{m.title}</span>
                    <span className="block text-[11px] text-ink/50">{m.sub}</span>
                  </span>
                  <span className={cx("flex h-5 w-5 items-center justify-center rounded-full border-2",
                    pref === m.key ? "border-pine-600 bg-pine-600 text-white" : "border-line")}>
                    {pref === m.key && <IcCheck size={11} />}
                  </span>
                </button>
              ))}
            </div>

            <div>
              <label className="field-label">عنوان الـ API</label>
              <div className="flex gap-2">
                <input dir="ltr" className="field num text-xs" value={base} onChange={(e) => { setBase(e.target.value); setTestResult(null); }} />
                <button onClick={() => void test()} disabled={testing}
                  className="shrink-0 rounded-lg border border-pine-300 bg-pine-50 px-3.5 text-xs font-bold text-pine-700 transition hover:bg-pine-100 disabled:opacity-50">
                  {testing ? "يفحص…" : "اختبار"}
                </button>
              </div>
              {testResult !== null && (
                <p className={cx("anim-scale mt-2 flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-bold",
                  testResult ? "bg-pine-50 text-pine-700" : "bg-clay-50 text-clay-700")}>
                  {testResult ? <IcCheck size={13} /> : <IcX size={13} />}
                  {testResult
                    ? "الخادم يستجيب — /health سليم وقاعدة البيانات متصلة"
                    : "تعذّر الوصول — شغّل: cd backend && docker compose up -d && npm run start:dev"}
                </p>
              )}
            </div>

            <p className="rounded-lg bg-mist/70 px-3.5 py-2.5 text-[11px] leading-5 text-ink/55">
              في الوضع الحي استخدم حسابات البذور: <b dir="ltr" className="num">doctor · patient · reception</b> وكلمة المرور <b dir="ltr" className="num">123456</b> — والرسائل تصل لحظيًا عبر Socket.IO.
            </p>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Btn variant="ghost" onClick={() => setOpen(false)}>إلغاء</Btn>
              <Btn onClick={save}>حفظ وإعادة التشغيل</Btn>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
