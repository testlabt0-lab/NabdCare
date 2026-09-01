import { useEffect, useMemo, useState, type FormEvent } from "react";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import { LAB_PANELS, FLAG_META, abnormalCount } from "../lib/labs";
import type { LabOrder, LabStatus, Patient } from "../lib/types";
import { cx, fmtDate, fmtDateFull } from "../lib/utils";
import { Btn, Empty, Modal, Reveal, Tag, useToast } from "./ui";
import { IcAlert, IcCheck, IcChevD, IcDrop, IcPlus, IcPrinter } from "./icons";

const STATUS_META: Record<LabStatus, { label: string; tone: "honey" | "sea" | "pine" }> = {
  ordered: { label: "بانتظار السحب", tone: "honey" },
  collected: { label: "تم سحب العينة", tone: "sea" },
  reported: { label: "النتيجة جاهزة", tone: "pine" },
};

/* ================= tiny sparkline ================= */

function MiniTrend({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 60},${16 - ((v - min) / Math.max(0.001, max - min)) * 14}`).join(" ");
  return (
    <svg viewBox="0 0 60 18" className="h-4 w-16" preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={pts.split(" ").pop()?.split(",")[0]} cy={pts.split(" ").pop()?.split(",")[1]} r="2" fill={color} />
    </svg>
  );
}

/* ================= report modal (doctor enters values) ================= */

function ReportModal({ order, onClose, onDone }: { order: LabOrder; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(order.analytes.map((a) => [a.nameEn, a.value === null ? "" : String(a.value)]))
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const payload: Record<string, number | null> = {};
    for (const a of order.analytes) {
      const raw = (vals[a.nameEn] ?? "").trim();
      if (raw === "") { setErr(`أدخل قيمة «${a.name}» أو اترك الحقل فارغًا intentionally`); }
      payload[a.nameEn] = raw === "" ? null : Number(raw);
      if (raw !== "" && Number.isNaN(Number(raw))) { setErr(`قيمة «${a.name}» يجب أن تكون رقمًا`); return; }
    }
    setBusy(true); setErr("");
    try {
      await api.reportLabOrder(order.id, payload);
      push("success", "صدرت النتيجة وأُشعر المريض");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الإصدار");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="rounded-lg bg-mist/60 px-3.5 py-2.5 text-xs text-ink/60">
        أدخل القيم المخبرية — تُحسب الأعلام (مرتفع/منخفض/حرج) تلقائيًا مقابل المرجع.
      </p>
      <div className="space-y-3">
        {order.analytes.map((a) => (
          <div key={a.nameEn} className="flex items-center gap-3 rounded-xl border border-line px-4 py-2.5 transition focus-within:border-pine-400">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink">{a.name}</p>
              <p className="num text-[10px] text-ink/40" dir="ltr">{a.nameEn} · المرجع {a.refLow ?? "—"}–{a.refHigh ?? "∞"} {a.unit}</p>
            </div>
            <input
              type="number" step="any" inputMode="decimal" dir="ltr"
              value={vals[a.nameEn]} onChange={(e) => setVals((v) => ({ ...v, [a.nameEn]: e.target.value }))}
              className="field num w-28 py-2 text-center"
              placeholder="—"
            />
            <span className="w-14 text-[10px] font-semibold text-ink/40">{a.unit}</span>
          </div>
        ))}
      </div>
      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcCheck size={15} /> إصدار النتيجة</Btn>
      </div>
    </form>
  );
}

/* ================= create order modal ================= */

function OrderModal({ patient, onClose, onDone }: { patient: Patient; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [panel, setPanel] = useState(LAB_PANELS[0].panel);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const def = LAB_PANELS.find((p) => p.panel === panel)!;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      await api.createLabOrder({ patientId: patient.id, panel, notes: notes || undefined });
      push("success", "أُرسل طلب التحاليل للمختبر");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الإرسال");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="field-label">لوحة التحاليل</label>
        <select className="field" value={panel} onChange={(e) => setPanel(e.target.value)}>
          {LAB_PANELS.map((p) => <option key={p.panel}>{p.panel}</option>)}
        </select>
      </div>
      <div className="rounded-xl border border-line bg-mist/40 p-3.5">
        <p className="text-[11px] font-bold text-ink/50">تشمل هذه اللوحة {def.analytes.length} تحليلًا:</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {def.analytes.map((a) => <Tag key={a.nameEn} tone="mist">{a.name}</Tag>)}
        </div>
      </div>
      <div>
        <label className="field-label">تعليمات للمختبر <span className="font-normal">(اختياري)</span></label>
        <textarea className="field min-h-16 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="صيام ٨ ساعات، إيقاف دواء معين…" />
      </div>
      {err && <p className="rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcPlus size={15} /> إرسال الطلب</Btn>
      </div>
    </form>
  );
}

/* ================= printable report ================= */

function PrintSheet({ order, patient, doctorName }: { order: LabOrder; patient: Patient; doctorName: (id: string) => string }) {
  return (
    <div className="print-area fixed inset-0 z-[95] overflow-y-auto bg-white p-8 text-ink">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-start justify-between border-b-2 border-ink/70 pb-4">
          <div>
            <p className="font-display text-2xl font-extrabold">نَبض — المختبر</p>
            <p className="text-xs text-ink/60">تقرير نتائج تحاليل مخبرية</p>
          </div>
          <div className="text-end text-xs text-ink/60">
            <p className="num">{fmtDateFull(order.reportedAt ?? order.orderedAt)}</p>
            <p className="num">رقم الطلب: {order.id.slice(-6).toUpperCase()}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
          <p><b>المريض:</b> {patient.name}</p>
          <p><b>اللوحة:</b> {order.panel}</p>
          <p><b>الطبيب:</b> {doctorName(order.doctorId)}</p>
          <p><b>تاريخ السحب:</b> <span className="num">{fmtDate(order.orderedAt)}</span></p>
        </div>
        <table className="mt-5 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-ink/50 text-start text-xs text-ink/60">
              <th className="py-2 text-start">التحليل</th>
              <th className="py-2 text-start">النتيجة</th>
              <th className="py-2 text-start">الوحدة</th>
              <th className="py-2 text-start">المرجع</th>
              <th className="py-2 text-start">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {order.analytes.map((a) => (
              <tr key={a.nameEn} className="border-b border-ink/15">
                <td className="py-2">{a.name} <span className="text-[10px] text-ink/45" dir="ltr">{a.nameEn}</span></td>
                <td className="num py-2 font-bold">{a.value ?? "—"}</td>
                <td className="py-2">{a.unit}</td>
                <td className="num py-2">{a.refLow ?? "—"} – {a.refHigh ?? "∞"}</td>
                <td className="py-2 font-bold">{FLAG_META[a.flag].label}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {order.notes && <p className="mt-4 text-xs text-ink/60"><b>ملاحظات:</b> {order.notes}</p>}
        <div className="mt-10 grid grid-cols-2 gap-8 text-center text-xs text-ink/50">
          <div><div className="border-t border-ink/40 pt-1">توقيع فني المختبر</div></div>
          <div><div className="border-t border-ink/40 pt-1">اعتماد الطبيب</div></div>
        </div>
      </div>
    </div>
  );
}

/* ================= main tab ================= */

export default function LabResults({ patient, doctorName, canReport, onChanged }: {
  patient: Patient;
  doctorName: (id: string) => string;
  canReport: boolean;
  onChanged: () => void;
}) {
  const { push } = useToast();
  const [orders, setOrders] = useState<LabOrder[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [reporting, setReporting] = useState<LabOrder | null>(null);
  const [printing, setPrinting] = useState<LabOrder | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const reload = () => api.listLabOrders(patient.id).then(setOrders).catch(() => setOrders([]));
  useEffect(() => {
    reload();
  }, [patient.id]);

  /* per-analyte history across same-panel reported orders (oldest → newest) */
  const historyFor = useMemo(() => {
    return (panel: string, nameEn: string) =>
      (orders ?? [])
        .filter((o) => o.panel === panel && o.status === "reported")
        .sort((a, b) => (a.reportedAt ?? "").localeCompare(b.reportedAt ?? ""))
        .map((o) => o.analytes.find((a) => a.nameEn === nameEn)?.value ?? null)
        .filter((v): v is number => v !== null);
  }, [orders]);

  const totalAbnormal = useMemo(
    () => (orders ?? []).reduce((s, o) => s + (o.status === "reported" ? abnormalCount(o.analytes) : 0), 0),
    [orders]
  );

  const collect = async (o: LabOrder) => {
    try {
      await api.collectLabOrder(o.id);
      push("success", "سُجل سحب العينة");
      reload();
      onChanged();
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر التسجيل");
    }
  };

  return (
    <div className="space-y-4">
      <Reveal>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="font-display flex items-center gap-2 text-base font-bold text-ink">
              <IcDrop size={18} className="text-sea-700" /> التحاليل المخبرية
            </h3>
            <p className="text-[11px] text-ink/45">
              {orders === null ? "جارٍ الجلب…" : <><b className="num">{orders.length}</b> طلب · <b className="num">{totalAbnormal}</b> قيمة خارج المرجع</>}
            </p>
          </div>
          {canReport && <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> طلب تحليل</Btn>}
        </div>
      </Reveal>

      {orders === null ? (
        <div className="card animate-pulse p-6"><div className="h-24 rounded-lg bg-mist" /></div>
      ) : orders.length === 0 ? (
        <div className="card">
          <Empty icon={<IcDrop size={26} />} title="لا تحاليل بعد"
            hint={canReport ? "اطلب لوحة تحاليل لتظهر نتائجها هنا" : "ستظهر نتائج تحاليلك هنا فور صدورها"}
            action={canReport ? <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> طلب تحليل</Btn> : undefined} />
        </div>
      ) : (
        <div className="space-y-3.5">
          {orders.map((o, idx) => {
            const abn = o.status === "reported" ? abnormalCount(o.analytes) : 0;
            const open = expanded === o.id || o.status !== "reported";
            const meta = STATUS_META[o.status];
            return (
              <Reveal key={o.id} delay={idx * 60}>
                <div className={cx("card overflow-hidden transition-all", abn > 0 && o.status === "reported" && "border-clay-500/25")}>
                  <button onClick={() => setExpanded(open ? null : o.id)}
                    className="flex w-full items-center gap-3.5 px-5 py-4 text-start transition hover:bg-mist/40">
                    <span className={cx("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                      o.status === "reported" ? "bg-sea-50 text-sea-700" : "bg-honey-50 text-honey-700")}>
                      <IcDrop size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">{o.panel}</p>
                      <p className="num text-[11px] text-ink/45" dir="ltr">{o.panelEn} · {fmtDate(o.orderedAt)}</p>
                    </div>
                    {abn > 0 && (
                      <span className="flex items-center gap-1 rounded-md bg-clay-50 px-2 py-1 text-[10px] font-bold text-clay-600">
                        <IcAlert size={12} /> {abn} غير طبيعي
                      </span>
                    )}
                    <Tag tone={meta.tone}>{meta.label}</Tag>
                    <IcChevD size={15} className={cx("shrink-0 text-ink/35 transition-transform", open && "rotate-180 text-pine-600")} />
                  </button>

                  {open && (
                    <div className="anim-fade border-t border-line/70">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-sm">
                          <thead>
                            <tr className="bg-mist/60 text-[11px] font-bold text-ink/45">
                              <th className="px-5 py-2 text-start">التحليل</th>
                              <th className="px-3 py-2 text-start">النتيجة</th>
                              <th className="px-3 py-2 text-start">المرجع</th>
                              <th className="px-3 py-2 text-start">الاتجاه</th>
                              <th className="px-5 py-2 text-start">الحالة</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line/60">
                            {o.analytes.map((a) => {
                              const fm = FLAG_META[a.flag];
                              const hist = o.status === "reported" ? historyFor(o.panel, a.nameEn) : [];
                              return (
                                <tr key={a.nameEn} className={cx("transition hover:bg-pine-50/30", a.flag !== "normal" && o.status === "reported" && "bg-clay-50/20")}>
                                  <td className="px-5 py-2.5">
                                    <p className="font-bold text-ink">{a.name}</p>
                                    <p className="num text-[10px] text-ink/40" dir="ltr">{a.nameEn}</p>
                                  </td>
                                  <td className="num px-3 py-2.5">
                                    {a.value === null ? <span className="text-ink/30">—</span> : (
                                      <span className={cx("font-bold", a.flag === "critical" ? "text-clay-600" : a.flag === "high" ? "text-honey-700" : a.flag === "low" ? "text-sea-700" : "text-ink")}>
                                        {a.value} <span className="text-[10px] font-normal text-ink/40">{a.unit}</span>
                                      </span>
                                    )}
                                  </td>
                                  <td className="num px-3 py-2.5 text-xs text-ink/50">{a.refLow ?? "—"} – {a.refHigh ?? "∞"}</td>
                                  <td className="px-3 py-2.5">
                                    <MiniTrend values={hist} color={a.flag === "normal" ? "#177a5b" : "#e05b45"} />
                                  </td>
                                  <td className="px-5 py-2.5">
                                    {o.status === "reported" ? <Tag tone={a.flag === "critical" ? "clay" : a.flag === "high" ? "honey" : a.flag === "low" ? "sea" : "pine"}>{fm.label}</Tag> : <span className="text-[11px] text-ink/35">قيد المعالجة</span>}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/60 bg-mist/30 px-5 py-2.5">
                        {canReport && o.status === "ordered" && (
                          <Btn variant="outline" onClick={() => void collect(o)}>تسجيل سحب العينة</Btn>
                        )}
                        {canReport && o.status !== "reported" && (
                          <Btn variant="soft" onClick={() => setReporting(o)}>إدخال النتيجة</Btn>
                        )}
                        {o.status === "reported" && (
                          <Btn variant="ghost" onClick={() => setPrinting(o)}><IcPrinter size={15} /> طباعة التقرير</Btn>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </Reveal>
            );
          })}
        </div>
      )}

      {creating && (
        <Modal title="طلب تحاليل مخبرية" subtitle={patient.name} onClose={() => setCreating(false)}>
          <OrderModal patient={patient} onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); onChanged(); }} />
        </Modal>
      )}

      {reporting && (
        <Modal title="إدخال نتيجة المختبر" subtitle={reporting.panel} onClose={() => setReporting(null)} wide>
          <ReportModal order={reporting} onClose={() => setReporting(null)} onDone={() => { setReporting(null); reload(); onChanged(); }} />
        </Modal>
      )}

      {printing && (
        <>
          <PrintSheet order={printing} patient={patient} doctorName={doctorName} />
          <div className="no-print fixed inset-x-0 bottom-5 z-[96] flex justify-center gap-2">
            <Btn variant="dark" onClick={() => window.print()}><IcPrinter size={15} /> طباعة / حفظ PDF</Btn>
            <Btn variant="ghost" onClick={() => setPrinting(null)}>إغلاق</Btn>
          </div>
        </>
      )}
    </div>
  );
}
