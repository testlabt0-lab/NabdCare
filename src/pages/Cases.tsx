import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError, type StaffInfo } from "../lib/api";
import type { MedicalCase, Patient, CaseStatus } from "../lib/types";
import { cx, timeAgo } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, Reveal, Tag, useToast } from "../components/ui";
import { IcAlert, IcCheck, IcCheckCircle, IcChevE, IcClock, IcFile, IcPlus, IcSearch, IcStetho } from "../components/icons";
import type { Route } from "../components/Layout";

const STATUS_META: Record<CaseStatus, { label: string; tone: "clay" | "sea" | "pine"; ring: string; next?: { status: CaseStatus; label: string } }> = {
  open: { label: "مفتوحة", tone: "clay", ring: "border-t-clay-500", next: { status: "in-progress", label: "بدء المتابعة" } },
  "in-progress": { label: "قيد المتابعة", tone: "sea", ring: "border-t-sea-500", next: { status: "resolved", label: "إغلاق الحالة" } },
  resolved: { label: "مغلقة", tone: "pine", ring: "border-t-pine-500" },
};

const PRIORITY_META: Record<MedicalCase["priority"], { label: string; cls: string; dot: string; pulse?: boolean }> = {
  critical: { label: "حرجة", cls: "bg-clay-50 text-clay-600 border-clay-500/30", dot: "bg-clay-500", pulse: true },
  urgent: { label: "عاجلة", cls: "bg-honey-50 text-honey-700 border-honey-500/40", dot: "bg-honey-500", pulse: true },
  routine: { label: "روتينية", cls: "bg-mist text-ink/55 border-line", dot: "bg-pine-500" },
};

/* ================= create modal ================= */

function CaseModal({ patients, doctors, onClose, onDone }: {
  patients: Patient[]; doctors: StaffInfo[]; onClose: () => void; onDone: () => void;
}) {
  const { user } = useAuth();
  const { push } = useToast();
  const [f, setF] = useState({
    patientId: patients[0]?.id ?? "",
    title: "", summary: "",
    priority: "urgent" as MedicalCase["priority"],
    doctorId: user!.role === "doctor" ? user!.id : doctors[0]?.id ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.title.trim() || !f.summary.trim()) { setErr("العنوان والملخص حقلان إلزاميان"); return; }
    setBusy(true); setErr("");
    try {
      await api.createCase(f);
      push("success", "فُتحت الحالة السريرية وكُلّف الطبيب");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر فتح الحالة");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label">المريض</label>
          <select className="field" value={f.patientId} onChange={(e) => setF({ ...f, patientId: e.target.value })}>
            {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">الطبيب المكلّف</label>
          <select className="field" value={f.doctorId} onChange={(e) => setF({ ...f, doctorId: e.target.value })}>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} — {d.specialty}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">عنوان الحالة *</label>
          <input className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="مثال: ضبط ضغط الدم" />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">الملخص السريري *</label>
          <textarea className="field min-h-20 resize-y" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} placeholder="الخطة، الأهداف، وما تم اتخاذه…" />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">الأولوية</label>
          <div className="grid grid-cols-3 gap-2">
            {(["routine", "urgent", "critical"] as const).map((p) => (
              <button type="button" key={p} onClick={() => setF({ ...f, priority: p })}
                className={cx("flex items-center justify-center gap-2 rounded-lg border py-2.5 text-xs font-bold transition-all",
                  f.priority === p ? "border-pine-500 bg-pine-50 text-pine-700 shadow-sm" : "border-line bg-white text-ink/50 hover:border-pine-200")}>
                <span className={cx("h-2 w-2 rounded-full", PRIORITY_META[p].dot, f.priority === p && PRIORITY_META[p].pulse && "pulse-dot")} />
                {PRIORITY_META[p].label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcPlus size={15} /> فتح الحالة</Btn>
      </div>
    </form>
  );
}

/* ================= board ================= */

export default function Cases({ nav }: { nav: (r: Route) => void }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [cases, setCases] = useState<MedicalCase[] | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [staff, setStaff] = useState<StaffInfo[]>([]);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");
  const [prio, setPrio] = useState<"all" | MedicalCase["priority"]>("all");

  useEffect(() => {
    Promise.all([api.listCases(), api.listPatients(), api.listStaff()])
      .then(([c, p, s]) => { setCases(c); setPatients(p); setStaff(s); })
      .catch(() => setCases([]));
  }, []);

  const reload = () => api.listCases().then(setCases).catch(() => {});
  const pOf = (id: string) => patients.find((p) => p.id === id);
  const doctors = staff.filter((s) => s.role === "doctor" && s.active);

  const list = useMemo(() => {
    if (!cases) return null;
    const s = q.trim();
    return cases.filter((c) =>
      (prio === "all" || c.priority === prio) &&
      (!s || c.title.includes(s) || c.summary.includes(s) || (pOf(c.patientId)?.name.includes(s) ?? false))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cases, q, prio, patients]);

  const advance = async (c: MedicalCase, status: CaseStatus) => {
    await api.setCaseStatus(c.id, status);
    push("success", status === "resolved" ? "أُغلقت الحالة وسُجّل الإغلاق" : "بدأت متابعة الحالة");
    void reload();
  };

  const reassign = async (c: MedicalCase, doctorId: string) => {
    await api.assignCase(c.id, doctorId);
    push("success", "حُدّث التكليف وأُشعر الطبيب");
    void reload();
  };

  const cols: CaseStatus[] = ["open", "in-progress", "resolved"];

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1">
            <IcSearch size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field ps-10" placeholder="ابحث بعنوان الحالة أو اسم المريض…" />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-white p-1">
            {([["all", "الكل"], ["critical", "حرجة"], ["urgent", "عاجلة"], ["routine", "روتينية"]] as const).map(([v, l]) => (
              <button key={v} onClick={() => setPrio(v)}
                className={cx("rounded-md px-3 py-1.5 text-xs font-bold transition", prio === v ? "bg-pine-900 text-white" : "text-ink/50 hover:text-ink")}>{l}</button>
            ))}
          </div>
          {user!.role !== "patient" && <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> حالة جديدة</Btn>}
        </div>
      </Reveal>

      {/* live summary strip */}
      <Reveal delay={60}>
        <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-line bg-white">
          {cols.map((s, i) => {
            const n = (list ?? []).filter((c) => c.status === s).length;
            const meta = STATUS_META[s];
            return (
              <div key={s} className={cx("px-5 py-3.5 text-center", i > 0 && "border-s border-line")}>
                <p className={cx("num font-display text-2xl font-extrabold", meta.tone === "clay" ? "text-clay-600" : meta.tone === "sea" ? "text-sea-700" : "text-pine-700")}>{n}</p>
                <p className="text-[10px] font-bold text-ink/45">{meta.label}</p>
              </div>
            );
          })}
        </div>
      </Reveal>

      {/* board */}
      <Reveal delay={110}>
        {list === null ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="card h-72 animate-pulse" style={{ animationDelay: `${i * 120}ms` }} />)}
          </div>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-3">
            {cols.map((s, ci) => {
              const meta = STATUS_META[s];
              const items = list.filter((c) => c.status === s);
              return (
                <div key={s} className={cx("rounded-xl border border-t-4 border-line bg-mist/60", meta.ring)}>
                  <div className="flex items-center gap-2.5 px-4 py-3">
                    <span className={cx("flex h-7 w-7 items-center justify-center rounded-lg bg-white shadow-sm",
                      meta.tone === "clay" ? "text-clay-600" : meta.tone === "sea" ? "text-sea-700" : "text-pine-700")}>
                      {s === "open" ? <IcAlert size={15} /> : s === "in-progress" ? <IcClock size={15} /> : <IcCheckCircle size={15} />}
                    </span>
                    <h3 className="font-display text-sm font-bold text-ink">{meta.label}</h3>
                    <span className="num ms-auto rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-ink/50 shadow-sm ring-1 ring-line">{items.length}</span>
                  </div>
                  <div className="space-y-3 p-3">
                    {items.length === 0 && (
                      <div className="rounded-xl border border-dashed border-line bg-white/50 py-10 text-center">
                        <p className="text-[11px] font-bold text-ink/30">لا حالات {meta.label === "مفتوحة" ? "تنتظر الفتح" : meta.label}</p>
                      </div>
                    )}
                    {items.map((c, i) => {
                      const pt = pOf(c.patientId);
                      const pm = PRIORITY_META[c.priority];
                      const doc = staff.find((d) => d.id === c.doctorId);
                      return (
                        <div key={c.id} className="anim-fade group rounded-xl border border-line bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
                          style={{ animationDelay: `${ci * 80 + i * 50}ms` }}>
                          <div className="flex items-center gap-2">
                            <span className={cx("flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold", pm.cls)}>
                              <span className={cx("h-1.5 w-1.5 rounded-full", pm.dot, pm.pulse && "pulse-dot")} /> {pm.label}
                            </span>
                            <span className="num ms-auto text-[10px] text-ink/35">{timeAgo(c.updatedAt)}</span>
                          </div>
                          <h4 className="mt-2.5 text-sm font-bold leading-5 text-ink">{c.title}</h4>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-ink/55">{c.summary}</p>

                          <button onClick={() => nav({ page: "patient", param: c.patientId })}
                            className="mt-3 flex w-full items-center gap-2.5 rounded-lg bg-mist/70 px-2.5 py-2 text-start transition hover:bg-pine-50">
                            <Avatar name={pt?.name ?? "م"} color="#14654c" size={30} />
                            <span className="min-w-0 flex-1">
                              <PName name={pt?.name ?? "مريض"} className="block truncate text-xs font-bold text-ink" />
                              <span className="block text-[10px] text-ink/40">فتح الملف الكامل</span>
                            </span>
                            <IcChevE size={14} className="shrink-0 text-ink/25 transition group-hover:translate-x-0.5 group-hover:text-pine-600" />
                          </button>

                          <div className="mt-3 flex items-center gap-2 border-t border-line/70 pt-3">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white" style={{ background: doc?.color ?? "#14654c" }}>
                              <IcStetho size={12} />
                            </span>
                            {user!.role === "patient" ? (
                              <span className="truncate text-[11px] font-bold text-ink/60">{doc?.name}</span>
                            ) : (
                              <select value={c.doctorId ?? ""} onChange={(e) => e.target.value && void reassign(c, e.target.value)}
                                className="min-w-0 flex-1 rounded-md border border-line bg-white px-1.5 py-1 text-[11px] font-bold text-ink/70 outline-none transition focus:border-pine-400">
                                <option value="" disabled>تكليف طبيب…</option>
                                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                              </select>
                            )}
                            {meta.next && user!.role !== "patient" && (
                              <button onClick={() => void advance(c, meta.next!.status)}
                                className={cx("shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-bold transition-all hover:scale-105",
                                  meta.next.status === "resolved" ? "bg-pine-600 text-white hover:bg-pine-700" : "bg-sea-50 text-sea-700 hover:bg-sea-500 hover:text-white")}>
                                {meta.next.status === "resolved" ? <IcCheck size={12} className="inline" /> : null} {meta.next.label}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Reveal>

      {list && list.length === 0 && (
        <div className="card">
          <Empty icon={<IcFile size={26} />} title="لا حالات مطابقة" hint="افتح حالة سريرية جديدة لبدء المتابعة"
            action={user!.role !== "patient" ? <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> حالة جديدة</Btn> : undefined} />
        </div>
      )}

      {creating && (
        <Modal title="فتح حالة سريرية" subtitle="تُدوَّن في سجل التدقيق ويُشعَر الطبيب المكلّف فورًا" onClose={() => setCreating(false)} wide>
          <CaseModal patients={patients} doctors={doctors} onClose={() => setCreating(false)} onDone={() => { setCreating(false); void reload(); }} />
        </Modal>
      )}
    </div>
  );
}


