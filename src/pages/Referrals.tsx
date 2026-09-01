import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError, type StaffInfo } from "../lib/api";
import type { Referral, Patient, Branch } from "../lib/types";
import { REFERRAL_STATUS_META } from "../lib/types";
import { cx, fmtDateShort, timeAgo } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, Reveal, Tag, useToast } from "../components/ui";
import { IcAlert, IcCheck, IcChevE, IcClock, IcPlus, IcTransfer, IcX, IcSearch, IcStetho } from "../components/icons";
import type { Route } from "../components/Layout";

/* ================= create referral modal ================= */

function CreateReferral({ patients, doctors, branches, onClose, onDone }: {
  patients: Patient[]; doctors: StaffInfo[]; branches: Branch[]; onClose: () => void; onDone: () => void;
}) {
  const { user } = useAuth();
  const { push } = useToast();
  const [patientId, setPatientId] = useState(patients[0]?.id ?? "");
  const [toDoctorId, setToDoctorId] = useState(doctors.find((d) => d.id !== user!.id)?.id ?? "");
  const [toBranchId, setToBranchId] = useState("");
  const [reason, setReason] = useState("");
  const [urgency, setUrgency] = useState<"routine" | "urgent">("routine");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const targets = doctors.filter((d) => d.id !== user!.id);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) { setErr("اذكر سبب التحويل"); return; }
    if (!toDoctorId) { setErr("اختر الطبيب المُحوَّل إليه"); return; }
    setBusy(true); setErr("");
    try {
      await api.createReferral({ patientId, toDoctorId, toBranchId: toBranchId || undefined, reason, urgency, notes: notes || undefined });
      push("success", "أُرسل التحويل وأُشعر الطبيب المستلم");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الإرسال");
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
          <label className="field-label">إلى الطبيب</label>
          <select className="field" value={toDoctorId} onChange={(e) => setToDoctorId(e.target.value)}>
            {targets.map((d) => <option key={d.id} value={d.id}>{d.name} — {d.specialty}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">الفرع المستلم <span className="font-normal">(اختياري)</span></label>
          <select className="field" value={toBranchId} onChange={(e) => setToBranchId(e.target.value)}>
            <option value="">نفس الفرع</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">درجة الإلحاح</label>
          <div className="grid grid-cols-2 gap-2">
            {([["routine", "روتيني"], ["urgent", "عاجل"]] as const).map(([v, l]) => (
              <button type="button" key={v} onClick={() => setUrgency(v)}
                className={cx("rounded-lg border py-2.5 text-sm font-semibold transition",
                  urgency === v ? (v === "urgent" ? "border-clay-500 bg-clay-50 text-clay-600" : "border-pine-500 bg-pine-50 text-pine-700") : "border-line bg-white text-ink/55 hover:border-pine-200")}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">سبب التحويل *</label>
          <input className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: تقييم قلبي لمريض سكري وضغط" />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">ملاحظات سريرية</label>
          <textarea className="field min-h-16 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="أدوية حالية، حساسيات، نتائج ذات صلة…" />
        </div>
      </div>
      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcTransfer size={15} /> إرسال التحويل</Btn>
      </div>
    </form>
  );
}

/* ================= page ================= */

export default function Referrals({ nav }: { nav: (r: Route) => void }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [refs, setRefs] = useState<Referral[] | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [staff, setStaff] = useState<StaffInfo[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [tab, setTab] = useState<"all" | "incoming" | "outgoing">("all");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = () => api.listReferrals().then(setRefs).catch(() => setRefs([]));
  useEffect(() => {
    reload();
    api.listPatients().then(setPatients).catch(() => {});
    api.listStaff().then(setStaff).catch(() => {});
    api.listBranches().then(setBranches).catch(() => {});
  }, []);

  const me = user!.id;
  const isDoctor = user!.role === "doctor";
  const pName = (id: string) => patients.find((p) => p.id === id)?.name ?? "مريض";
  const docName = (id: string) => staff.find((s) => s.id === id)?.name ?? "طبيب";
  const branchName = (id?: string) => branches.find((b) => b.id === id)?.name;

  const stats = useMemo(() => {
    const l = refs ?? [];
    return {
      pending: l.filter((r) => r.status === "pending").length,
      urgent: l.filter((r) => r.status === "pending" && r.urgency === "urgent").length,
      accepted: l.filter((r) => r.status === "accepted").length,
      completed: l.filter((r) => r.status === "completed").length,
    };
  }, [refs]);

  const list = useMemo(() => {
    if (!refs) return null;
    const s = q.trim();
    return refs.filter((r) => {
      if (tab === "incoming" && r.toDoctorId !== me) return false;
      if (tab === "outgoing" && r.fromDoctorId !== me) return false;
      return !s || pName(r.patientId).includes(s) || r.reason.includes(s);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refs, tab, q, patients, me]);

  const act = async (id: string, status: Referral["status"]) => {
    setBusyId(id);
    try {
      await api.setReferralStatus(id, status);
      push("success", status === "accepted" ? "قبلت التحويل" : status === "completed" ? "أُكمل التحويل" : "رُفض التحويل");
      reload();
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر التحديث");
    } finally {
      setBusyId(null);
    }
  };

  const KPI = ({ l, v, cls }: { l: string; v: number; cls: string }) => (
    <div className="card p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <p className={cx("num font-display text-3xl font-extrabold", cls)}>{v}</p>
      <p className="mt-0.5 text-[11px] font-semibold text-ink/45">{l}</p>
    </div>
  );

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KPI l="بانتظار القبول" v={stats.pending} cls="text-honey-700" />
          <KPI l="عاجلة معلقة" v={stats.urgent} cls="text-clay-600" />
          <KPI l="مقبولة قيد المتابعة" v={stats.accepted} cls="text-sea-700" />
          <KPI l="مكتملة" v={stats.completed} cls="text-pine-700" />
        </div>
      </Reveal>

      <Reveal delay={70}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-52 flex-1">
            <IcSearch size={15} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field ps-9 py-2 text-xs" placeholder="ابحث باسم المريض أو سبب التحويل…" />
          </div>
          {isDoctor && (
            <div className="flex items-center gap-1 rounded-lg border border-line bg-white p-1">
              {([["all", "الكل"], ["incoming", "واردة لي"], ["outgoing", "صادرة مني"]] as const).map(([v, l]) => (
                <button key={v} onClick={() => setTab(v)}
                  className={cx("rounded-md px-3 py-1.5 text-xs font-bold transition", tab === v ? "bg-pine-900 text-white" : "text-ink/50 hover:text-ink")}>{l}</button>
              ))}
            </div>
          )}
          {isDoctor && <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> تحويل جديد</Btn>}
        </div>
      </Reveal>

      <Reveal delay={120}>
        <div className="space-y-3">
          {!list ? (
            [...Array(3)].map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-mist" />)
          ) : list.length === 0 ? (
            <div className="card">
              <Empty icon={<IcTransfer size={26} />} title="لا تحويلات" hint={isDoctor ? "حوّل مريضًا إلى زميل أو فرع آخر" : "ستظهر تحويلاتك هنا"} />
            </div>
          ) : list.map((r, i) => {
            const meta = REFERRAL_STATUS_META[r.status];
            const incoming = r.toDoctorId === me;
            const canAct = isDoctor && incoming && (r.status === "pending" || r.status === "accepted");
            return (
              <div key={r.id}
                className={cx("card group relative overflow-hidden p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
                  r.urgency === "urgent" && r.status === "pending" && "border-clay-500/40")}
                style={{ animationDelay: `${i * 50}ms` }}>
                {r.urgency === "urgent" && <span className="absolute inset-y-0 start-0 w-1.5 bg-gradient-to-b from-clay-500 to-clay-600" />}
                <div className="flex flex-wrap items-start gap-4">
                  <Avatar name={pName(r.patientId)} color={r.urgency === "urgent" ? "#c74a36" : "#14654c"} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button onClick={() => nav({ page: "patient", param: r.patientId })}
                        className="text-sm font-bold text-ink transition hover:text-pine-700">
                        <PName name={pName(r.patientId)} />
                      </button>
                      {r.urgency === "urgent" && <Tag tone="clay">عاجل</Tag>}
                      <Tag tone={meta.tone}>{meta.label}</Tag>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-ink/80">{r.reason}</p>
                    {r.notes && <p className="mt-0.5 text-xs text-ink/50">{r.notes}</p>}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink/50">
                      <span className="flex items-center gap-1.5"><IcStetho size={13} className="text-pine-600" /> من: <b className="text-ink/75">{docName(r.fromDoctorId)}</b></span>
                      <span className="flex items-center gap-1 text-pine-600"><IcChevE size={13} /></span>
                      <span className="flex items-center gap-1.5"><IcStetho size={13} className="text-sea-700" /> إلى: <b className="text-ink/75">{docName(r.toDoctorId)}</b></span>
                      {branchName(r.toBranchId) && <span>· {branchName(r.toBranchId)}</span>}
                      <span className="flex items-center gap-1 num"><IcClock size={12} /> {timeAgo(r.createdAt)}</span>
                    </div>
                  </div>
                  {canAct && (
                    <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                      {r.status === "pending" && (
                        <>
                          <Btn className="px-3 py-1.5 text-xs" loading={busyId === r.id + "a"} onClick={() => void act(r.id, "accepted")}><IcCheck size={14} /> قبول</Btn>
                          <Btn variant="ghost" className="px-3 py-1.5 text-xs text-clay-600" loading={busyId === r.id + "d"} onClick={() => void act(r.id, "declined")}><IcX size={14} /> رفض</Btn>
                        </>
                      )}
                      {r.status === "accepted" && (
                        <Btn variant="soft" className="px-3 py-1.5 text-xs" loading={busyId === r.id + "c"} onClick={() => void act(r.id, "completed")}><IcCheck size={14} /> إكمال</Btn>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Reveal>

      {creating && (
        <Modal title="تحويل طبي" subtitle="يصل إشعار فوري للطبيب المستلم ويُتابع في سجل التدقيق" onClose={() => setCreating(false)} wide>
          <CreateReferral patients={patients} doctors={staff.filter((s) => s.role === "doctor" && s.active)} branches={branches}
            onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); }} />
        </Modal>
      )}
    </div>
  );
}
