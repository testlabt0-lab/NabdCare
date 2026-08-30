import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError, DRUG_DB, SEVERITY_META, type InteractionResult, type StaffInfo } from "../lib/api";
import type { MedItem, Patient, Prescription } from "../lib/types";
import { cx, fmtDate, fmtClock } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, Reveal, SkeletonRows, Tag, useToast } from "../components/ui";
import { IcAlert, IcCheck, IcCopy, IcInfo, IcPill, IcPlus, IcSearch, IcShieldCheck, IcTrash } from "../components/icons";

/* ================= safety panel (drug interactions) ================= */

function SafetyPanel({ safety, checking }: { safety: InteractionResult | null; checking: boolean }) {
  if (checking) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-line bg-mist/50 px-4 py-3.5">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-pine-300 border-t-pine-600" />
        <p className="text-xs font-bold text-ink/55">جارٍ فحص التفاعلات الدوائية والحساسية…</p>
      </div>
    );
  }
  if (!safety || safety.drugsChecked.length < 1) return null;
  const severe = safety.allergyHits.length > 0 || safety.hits.some((h) => h.severity === "severe");
  const moderate = safety.hits.filter((h) => h.severity === "moderate");
  const mild = safety.hits.filter((h) => h.severity === "mild");
  const all = [...safety.allergyHits, ...safety.hits];

  if (all.length === 0) {
    return (
      <div className="anim-scale flex items-center gap-3 rounded-xl border border-pine-200 bg-pine-50 px-4 py-3.5">
        <IcShieldCheck size={20} className="shrink-0 text-pine-600" />
        <div className="flex-1">
          <p className="text-xs font-bold text-pine-700">فحص السلامة الدوائية: لا تفاعلات معروفة</p>
          <p className="mt-0.5 text-[10px] text-ink/45 num">فُحصت {safety.drugsChecked.length} مادة ضد قاعدة {DRUG_DB.length} دواء — {fmtClock(safety.checkedAt)}</p>
        </div>
        <Tag tone="pine">آمن</Tag>
      </div>
    );
  }

  return (
    <div className={cx("anim-scale overflow-hidden rounded-xl border", severe ? "border-clay-500/40" : "border-honey-500/40")}>
      <div className={cx("flex items-center gap-3 px-4 py-3", severe ? "bg-clay-50" : "bg-honey-50")}>
        <IcAlert size={20} className={cx("shrink-0", severe ? "text-clay-600" : "text-honey-700")} />
        <div className="flex-1">
          <p className={cx("text-xs font-bold", severe ? "text-clay-700" : "text-honey-700")}>
            {safety.allergyHits.length > 0
              ? `تنبيه حساسية حرج + ${safety.hits.length} تفاعل دوائي`
              : `${safety.hits.length} تفاعل دوائي مكتشف`}
          </p>
          <p className="mt-0.5 text-[10px] text-ink/45 num">فُحصت {safety.drugsChecked.length} مادة — {fmtClock(safety.checkedAt)} · سُجّل الفحص في التدقيق</p>
        </div>
        {severe && <Tag tone="clay">مانع صرف</Tag>}
      </div>
      <div className="max-h-56 divide-y divide-line/70 overflow-y-auto bg-white">
        {all.map((h, i) => {
          const meta = SEVERITY_META[h.severity];
          return (
            <div key={i} className="flex items-start gap-3 px-4 py-3">
              <Tag tone={meta.tone}>{meta.label}</Tag>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-ink">
                  {h.kind === "allergy" ? `${h.drugA} ⟵ ${h.drugB}` : `${h.drugA} ↔ ${h.drugB}`}
                </p>
                <p className="mt-0.5 text-[11px] leading-5 text-ink/60">{h.mechanism}</p>
                <p className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-pine-700">
                  <IcInfo size={12} className="mt-0.5 shrink-0" /> {h.recommendation}
                </p>
              </div>
            </div>
          );
        })}
        {moderate.length === 0 && mild.length === 0 && null}
      </div>
    </div>
  );
}

/* ================= create modal ================= */

function RxModal({ patients, rxs, onClose, onDone }: { patients: Patient[]; rxs: Prescription[]; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [patientId, setPatientId] = useState(patients[0]?.id ?? "");
  const [diagnosis, setDiagnosis] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<MedItem[]>([{ name: "", dose: "", frequency: "", duration: "7 أيام" }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [safety, setSafety] = useState<InteractionResult | null>(null);
  const [checking, setChecking] = useState(false);

  const patient = patients.find((p) => p.id === patientId);
  /* current active meds of this patient (context for the checker) */
  const activeMeds = useMemo(
    () => rxs.filter((r) => r.patientId === patientId && r.status === "active").flatMap((r) => r.items.map((i) => i.name)),
    [rxs, patientId]
  );

  const setItem = (i: number, patch: Partial<MedItem>) =>
    setItems((arr) => arr.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  /* live safety check — debounced, evaluates new items + patient's active meds + allergies */
  const namesKey = items.map((i) => i.name.trim()).join("|");
  useEffect(() => {
    const newNames = items.map((i) => i.name.trim()).filter(Boolean);
    const all = [...newNames, ...activeMeds];
    if (all.length === 0) { setSafety(null); return; }
    setChecking(true);
    const t = window.setTimeout(() => {
      api.checkInteractions(all, patient?.allergies ?? [])
        .then(setSafety)
        .catch(() => {})
        .finally(() => setChecking(false));
    }, 450);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [namesKey, patientId, rxs]);

  const blocked = !!safety && (safety.allergyHits.length > 0 || safety.hits.some((h) => h.severity === "severe"));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = items.filter((it) => it.name.trim() && it.dose.trim());
    if (!diagnosis.trim()) { setErr("أدخل التشخيص"); return; }
    if (clean.length === 0) { setErr("أضف مستحضرًا واحدًا على الأقل باسم وجرعة"); return; }
    if (checking) { setErr("انتظر اكتمال فحص السلامة الدوائية"); return; }
    if (blocked) { setErr("يوجد مانع صرف شديد (حساسية أو تفاعل خطير) — عالج تنبيهات السلامة أولًا"); return; }
    setBusy(true); setErr("");
    try {
      await api.createPrescription({ patientId, diagnosis, items: clean, notes: notes || undefined });
      push("success", "صدرت الوصفة وأُشعر المريض فورًا");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الإصدار");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label">المريض</label>
          <select className="field" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
            {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">التشخيص *</label>
          <input className="field" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="مثال: التهاب قصبات حاد" />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="field-label mb-0">المستحضرات</label>
          <button type="button" onClick={() => setItems((a) => [...a, { name: "", dose: "", frequency: "", duration: "7 أيام" }])}
            className="flex items-center gap-1 rounded-lg bg-pine-50 px-2.5 py-1.5 text-[11px] font-bold text-pine-700 transition hover:bg-pine-100">
            <IcPlus size={13} /> إضافة سطر
          </button>
        </div>
        <div className="space-y-2">
          <datalist id="nabd-drugs">
            {DRUG_DB.map((d) => <option key={d.name} value={d.name}>{d.nameEn}</option>)}
          </datalist>
          {items.map((it, i) => (
            <div key={i} className="anim-fade grid grid-cols-[1.4fr_0.8fr_1fr_0.8fr_auto] items-center gap-2">
              <input list="nabd-drugs" className="field py-2 text-xs" placeholder="اسم الدواء — اكتب للتفعيل الفاحص" value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} />
              <input className="field py-2 text-xs" placeholder="الجرعة" value={it.dose} onChange={(e) => setItem(i, { dose: e.target.value })} />
              <input className="field py-2 text-xs" placeholder="التكرار" value={it.frequency} onChange={(e) => setItem(i, { frequency: e.target.value })} />
              <input className="field py-2 text-xs" placeholder="المدة" value={it.duration} onChange={(e) => setItem(i, { duration: e.target.value })} />
              <button type="button" disabled={items.length === 1} onClick={() => setItems((a) => a.filter((_, j) => j !== i))}
                className="rounded-lg border border-line p-2 text-ink/40 transition hover:border-clay-500/40 hover:text-clay-600 disabled:opacity-30">
                <IcTrash size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <SafetyPanel safety={safety} checking={checking} />
      {activeMeds.length > 0 && !checking && (
        <p className="flex items-center gap-1.5 text-[10px] text-ink/40">
          <IcPill size={11} className="text-pine-600" />
          يشمل الفحص {activeMeds.length} مستحضرًا نشطًا في وصفات المريض الحالية + {patient?.allergies.length ?? 0} حساسية مسجلة
        </p>
      )}

      <div>
        <label className="field-label">تعليمات للمريض</label>
        <textarea className="field min-h-16 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="تحذيرات، تفاعلات، تعليمات الاستخدام…" />
      </div>

      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy} disabled={blocked || checking}>
          {blocked ? <IcAlert size={15} /> : <IcPill size={15} />} {blocked ? "الصرف ممنوع — راجع التنبيهات" : "إصدار الوصفة"}
        </Btn>
      </div>
    </form>
  );
}

/* ================= page ================= */

export default function Prescriptions() {
  const { user } = useAuth();
  const { push } = useToast();
  const [rxs, setRxs] = useState<Prescription[] | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [staff, setStaff] = useState<StaffInfo[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<Prescription | null>(null);

  const role = user!.role;

  const reload = () => {
    Promise.all([api.listPrescriptions(), api.listPatients(), api.listStaff()])
      .then(([r, p, s]) => { setRxs(r); setPatients(p); setStaff(s); })
      .catch(() => setRxs([]));
  };
  useEffect(() => { void reload(); }, []);

  const pOf = (id: string) => patients.find((p) => p.id === id);
  const dOf = (id: string) => staff.find((s) => s.id === id)?.name ?? "طبيب";

  const list = useMemo(() => {
    if (!rxs) return null;
    const self = patients.find((p) => p.userId === user!.id)?.id;
    const s = q.trim();
    return rxs.filter((r) => {
      if (role === "patient" && r.patientId !== self) return false;
      if (filter !== "all" && r.status !== filter) return false;
      if (s && !(pOf(r.patientId)?.name.includes(s) || r.diagnosis.includes(s) || r.items.some((it) => it.name.includes(s)))) return false;
      return true;
    });
  }, [rxs, q, filter, patients, role, user]);

  const copyRx = async (r: Prescription) => {
    const pt = pOf(r.patientId);
    const text = [
      `وصفة طبية — نَبض`,
      `المريض: ${pt?.name ?? ""}`,
      `الطبيب: ${dOf(r.doctorId)}`,
      `التاريخ: ${fmtDate(r.createdAt)}`,
      `التشخيص: ${r.diagnosis}`,
      ...r.items.map((it, i) => `${i + 1}. ${it.name} ${it.dose} — ${it.frequency} لمدة ${it.duration}`),
      r.notes ? `تعليمات: ${r.notes}` : "",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      push("success", "نُسخت الوصفة إلى الحافظة");
    } catch {
      push("error", "تعذّر النسخ في هذا المتصفح");
    }
  };

  const complete = async (r: Prescription) => {
    await api.setPrescriptionStatus(r.id, "completed");
    push("success", "حُوّلت الوصفة إلى مكتملة");
    setDetail(null);
    void reload();
  };

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1">
            <IcSearch size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field ps-10" placeholder="ابحث بمريض أو تشخيص أو دواء…" />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-white p-1">
            {([["all", "الكل"], ["active", "سارية"], ["completed", "مكتملة"]] as const).map(([v, l]) => (
              <button key={v} onClick={() => setFilter(v)}
                className={cx("rounded-md px-3 py-1.5 text-xs font-bold transition", filter === v ? "bg-pine-600 text-white" : "text-ink/50 hover:text-ink")}>{l}</button>
            ))}
          </div>
          {role === "doctor" && <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> وصفة جديدة</Btn>}
        </div>
      </Reveal>

      <Reveal delay={80}>
        {list === null ? (
          <div className="card"><SkeletonRows n={5} /></div>
        ) : list.length === 0 ? (
          <div className="card">
            <Empty icon={<IcPill size={26} />} title="لا وصفات مطابقة"
              hint={role === "doctor" ? "أصدر وصفة جديدة بعد الكشف" : "تظهر هنا وصفاتك الصادرة من الأطباء"} />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((r, i) => {
              const pt = pOf(r.patientId);
              return (
                <Reveal key={r.id} delay={i * 60}>
                  <button onClick={() => setDetail(r)}
                    className="card group w-full p-5 text-start transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-honey-50 text-honey-700 transition group-hover:bg-honey-500 group-hover:text-white">
                        <IcPill size={20} />
                      </span>
                      <Tag tone={r.status === "active" ? "pine" : "mist"}>{r.status === "active" ? "سارية" : "مكتملة"}</Tag>
                    </div>
                    <p className="mt-3 truncate text-sm font-bold text-ink">{r.diagnosis}</p>
                    <p className="mt-0.5 text-[11px] text-ink/45">
                      {role === "patient" ? dOf(r.doctorId) : <PName name={pt?.name ?? "مريض"} />} · {fmtDate(r.createdAt)}
                    </p>
                    <div className="mt-3 space-y-1.5 border-t border-line/70 pt-3">
                      {r.items.slice(0, 2).map((it, j) => (
                        <p key={j} className="truncate text-xs text-ink/60">• <b>{it.name}</b> {it.dose} — {it.frequency}</p>
                      ))}
                      {r.items.length > 2 && <p className="text-[11px] font-semibold text-pine-600">+ {r.items.length - 2} مستحضرات أخرى</p>}
                    </div>
                  </button>
                </Reveal>
              );
            })}
          </div>
        )}
      </Reveal>

      {detail && (
        <Modal title="وصفة طبية" subtitle={`صدرت في ${fmtDate(detail.createdAt)}`} onClose={() => setDetail(null)} wide>
          <div className="overflow-hidden rounded-xl border border-line">
            <div className="pattern-cross flex items-center justify-between bg-pine-950 px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-pine-800 text-pine-300"><IcPill size={19} /></span>
                <div>
                  <p className="font-display text-base font-bold">نَبض — وصفة إلكترونية</p>
                  <p className="text-[11px] text-pine-300">{dOf(detail.doctorId)}</p>
                </div>
              </div>
              <span className="font-display text-3xl font-extrabold text-pine-400">Rx</span>
            </div>
            <div className="space-y-4 p-5">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={pOf(detail.patientId)?.name ?? "م"} color="#14654c" size={40} />
                <div className="flex-1">
                  <p className="text-sm font-bold text-ink"><PName name={pOf(detail.patientId)?.name ?? "مريض"} /></p>
                  <p className="text-[11px] text-ink/45">التشخيص: {detail.diagnosis}</p>
                </div>
                <Tag tone={detail.status === "active" ? "pine" : "mist"}>{detail.status === "active" ? "سارية" : "مكتملة"}</Tag>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line text-start text-[10px] text-ink/45">
                    <th className="pb-2 text-start font-bold">المستحضر</th>
                    <th className="pb-2 text-start font-bold">الجرعة</th>
                    <th className="pb-2 text-start font-bold">التكرار</th>
                    <th className="pb-2 text-start font-bold">المدة</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((it, i) => (
                    <tr key={i} className="border-b border-line/60">
                      <td className="py-2.5 font-bold text-ink">{it.name}</td>
                      <td className="py-2.5 text-ink/65">{it.dose}</td>
                      <td className="py-2.5 text-ink/65">{it.frequency}</td>
                      <td className="py-2.5 text-ink/65">{it.duration}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {detail.notes && (
                <div className="rounded-lg border border-honey-500/30 bg-honey-50 px-3.5 py-2.5 text-xs leading-5 text-honey-700">
                  <b>تعليمات:</b> {detail.notes}
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                <Btn variant="outline" onClick={() => copyRx(detail)}><IcCopy size={15} /> نسخ</Btn>
                {role === "doctor" && detail.status === "active" && (
                  <Btn variant="soft" onClick={() => complete(detail)}><IcCheck size={15} /> إنهاء الوصفة</Btn>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {creating && (
        <Modal title="إصدار وصفة جديدة" subtitle="تُرسل إشعارات فورية للمريض وتُسجَّل في التدقيق" onClose={() => setCreating(false)} wide>
          <RxModal patients={patients} rxs={rxs ?? []} onClose={() => setCreating(false)} onDone={() => { setCreating(false); void reload(); }} />
        </Modal>
      )}
    </div>
  );
}
