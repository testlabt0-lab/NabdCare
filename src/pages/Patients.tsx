import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import type { Patient } from "../lib/types";
import { BLOOD_TYPES, CITIES, INSURANCES } from "../lib/types";
import { ageOf, cx, fmtDateShort } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, Reveal, SkeletonRows, Tag, useToast } from "../components/ui";
import { IcAlert, IcEdit, IcFilter, IcPlus, IcSearch, IcTrash, IcUsers, IcChevE } from "../components/icons";
import type { Route } from "../components/Layout";

/* ================= form ================= */

export interface PatientDraft {
  name: string; nationalId: string; gender: "male" | "female"; birthDate: string;
  phone: string; city: string; bloodType: string; insurance: string;
  chronic: string[]; allergies: string[]; notes?: string; userId?: string;
}

const blank: PatientDraft = {
  name: "", nationalId: "", gender: "male", birthDate: "1990-01-01", phone: "", city: CITIES[0],
  bloodType: BLOOD_TYPES[0], insurance: INSURANCES[0], chronic: [], allergies: [], notes: "",
};

export function PatientForm({ initial, onSave, onCancel, title }: {
  initial?: Patient; onSave: (d: PatientDraft) => Promise<void>; onCancel: () => void; title: string;
}) {
  const [d, setD] = useState<PatientDraft>(
    initial
      ? { name: initial.name, nationalId: initial.nationalId, gender: initial.gender, birthDate: initial.birthDate, phone: initial.phone, city: initial.city, bloodType: initial.bloodType, insurance: initial.insurance, chronic: initial.chronic, allergies: initial.allergies, notes: initial.notes, userId: initial.userId }
      : blank
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = <K extends keyof PatientDraft>(k: K, v: PatientDraft[K]) => setD((x) => ({ ...x, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!d.name.trim() || !d.phone.trim() || !d.birthDate) { setErr("الاسم والجوال وتاريخ الميلاد حقول إلزامية"); return; }
    setBusy(true); setErr("");
    try {
      await onSave(d);
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الحفظ");
      setBusy(false);
    }
  };

  const csv = (arr: string[]) => arr.join("، ");
  const fromCsv = (s: string) => s.split(/[،,]/).map((x) => x.trim()).filter(Boolean);

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="field-label">الاسم الكامل *</label>
          <input className="field" value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="مثال: سارة محمد العمري" />
        </div>
        <div>
          <label className="field-label">رقم الهوية / الإقامة</label>
          <input className="field num" dir="ltr" style={{ textAlign: "left" }} value={d.nationalId} onChange={(e) => set("nationalId", e.target.value)} placeholder="1xxxxxxxxx" />
        </div>
        <div>
          <label className="field-label">تاريخ الميلاد *</label>
          <input type="date" className="field num" value={d.birthDate} onChange={(e) => set("birthDate", e.target.value)} />
        </div>
        <div>
          <label className="field-label">الجنس</label>
          <div className="grid grid-cols-2 gap-2">
            {([["male", "ذكر"], ["female", "أنثى"]] as const).map(([v, l]) => (
              <button type="button" key={v} onClick={() => set("gender", v)}
                className={cx("rounded-lg border py-2.5 text-sm font-semibold transition", d.gender === v ? "border-pine-500 bg-pine-50 text-pine-700" : "border-line bg-white text-ink/55 hover:border-pine-200")}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="field-label">رقم الجوال *</label>
          <input className="field num" dir="ltr" style={{ textAlign: "left" }} value={d.phone} onChange={(e) => set("phone", e.target.value)} placeholder="05xxxxxxxx" />
        </div>
        <div>
          <label className="field-label">المدينة</label>
          <select className="field" value={d.city} onChange={(e) => set("city", e.target.value)}>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">فصيلة الدم</label>
          <select className="field" value={d.bloodType} onChange={(e) => set("bloodType", e.target.value)}>
            {BLOOD_TYPES.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">التأمين</label>
          <select className="field" value={d.insurance} onChange={(e) => set("insurance", e.target.value)}>
            {INSURANCES.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">أمراض مزمنة <span className="font-normal">(افصل بفاصلة)</span></label>
          <input className="field" defaultValue={csv(d.chronic)} onBlur={(e) => set("chronic", fromCsv(e.target.value))} placeholder="ضغط، سكري…" />
        </div>
        <div>
          <label className="field-label">الحساسية <span className="font-normal">(افصل بفاصلة)</span></label>
          <input className="field" defaultValue={csv(d.allergies)} onBlur={(e) => set("allergies", fromCsv(e.target.value))} placeholder="بنسلين…" />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">ملاحظات سريرية</label>
          <textarea className="field min-h-20 resize-y" value={d.notes ?? ""} onChange={(e) => set("notes", e.target.value)} placeholder="أي تنبيهات مهمة للفريق الطبي…" />
        </div>
      </div>
      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onCancel}>إلغاء</Btn>
        <Btn type="submit" loading={busy}>{initial ? "حفظ التعديلات" : "تسجيل المريض"}</Btn>
      </div>
    </form>
  );
}

/* ================= page ================= */

export default function Patients({ nav }: { nav: (r: Route) => void }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [patients, setPatients] = useState<Patient[] | null>(null);
  const [q, setQ] = useState("");
  const [gender, setGender] = useState<"all" | "male" | "female">("all");
  const [chronicOnly, setChronicOnly] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Patient | null>(null);
  const [busyDel, setBusyDel] = useState(false);

  const reload = () => api.listPatients().then(setPatients).catch(() => setPatients([]));
  useEffect(() => { void reload(); }, []);

  const list = useMemo(() => {
    if (!patients) return null;
    const s = q.trim();
    return patients.filter((p) =>
      (!s || p.name.includes(s) || p.phone.includes(s) || p.nationalId.includes(s)) &&
      (gender === "all" || p.gender === gender) &&
      (!chronicOnly || p.chronic.length > 0)
    );
  }, [patients, q, gender, chronicOnly]);

  const onSave = async (d: PatientDraft) => {
    await api.savePatient(d, editing?.id);
    push("success", editing ? "تم تحديث ملف المريض" : "تم تسجيل المريض بنجاح");
    setEditing(null); setCreating(false);
    reload();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusyDel(true);
    try {
      await api.removePatient(deleting.id);
      push("success", "تم حذف السجل وتسجيل العملية في التدقيق");
      setDeleting(null);
      reload();
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر الحذف");
    } finally {
      setBusyDel(false);
    }
  };

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1">
            <IcSearch size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field ps-10" placeholder="ابحث بالاسم أو الجوال أو رقم الهوية…" />
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-line bg-white p-1">
            {([["all", "الكل"], ["male", "ذكور"], ["female", "إناث"]] as const).map(([v, l]) => (
              <button key={v} onClick={() => setGender(v)}
                className={cx("rounded-md px-3 py-1.5 text-xs font-bold transition", gender === v ? "bg-pine-600 text-white" : "text-ink/50 hover:text-ink")}>
                {l}
              </button>
            ))}
          </div>
          <button onClick={() => setChronicOnly((v) => !v)}
            className={cx("flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-bold transition", chronicOnly ? "border-clay-500/40 bg-clay-50 text-clay-700" : "border-line bg-white text-ink/50 hover:text-ink")}>
            <IcFilter size={14} /> حالات مزمنة فقط
          </button>
          {user!.role !== "patient" && (
            <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> مريض جديد</Btn>
          )}
        </div>
      </Reveal>

      <Reveal delay={80}>
        <div className="card overflow-hidden">
          {list === null ? (
            <SkeletonRows n={6} />
          ) : list.length === 0 ? (
            <Empty icon={<IcUsers size={26} />} title={q ? "لا نتائج مطابقة" : "لا مرضى بعد"}
              hint={q ? "جرّب كلمة بحث أخرى أو أزل المرشحات" : "ابدأ بتسجيل أول مريض في العيادة"}
              action={!q ? <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> تسجيل مريض</Btn> : undefined} />
          ) : (
            <>
              <div className="hidden grid-cols-[2.2fr_1fr_1fr_1.6fr_0.7fr_0.9fr] items-center gap-3 border-b border-line bg-mist/60 px-5 py-2.5 text-[11px] font-bold text-ink/45 md:grid">
                <span>المريض</span><span>الجوال</span><span>الفصيلة</span><span>حالات مزمنة</span><span>التسجيل</span><span className="text-end">إجراءات</span>
              </div>
              <div className="divide-y divide-line/70">
                {list.map((p, i) => (
                  <div key={p.id} className="group grid cursor-pointer grid-cols-1 items-center gap-3 px-5 py-3.5 transition hover:bg-pine-50/50 md:grid-cols-[2.2fr_1fr_1fr_1.6fr_0.7fr_0.9fr]"
                    onClick={() => nav({ page: "patient", param: p.id })}
                    style={{ animationDelay: `${i * 40}ms` }}>
                    <div className="flex items-center gap-3">
                      <Avatar name={p.name} color={p.gender === "female" ? "#a83c5b" : "#14654c"} size={40} />
                      <div className="min-w-0">
                        <PName name={p.name} className="block truncate text-sm font-bold text-ink" />
                        <p className="text-[11px] text-ink/45">{ageOf(p.birthDate)} سنة · {p.gender === "female" ? "أنثى" : "ذكر"} · {p.city}</p>
                      </div>
                      {p.allergies.length > 0 && (
                        <span title={"حساسية: " + p.allergies.join("، ")} className="flex items-center gap-1 rounded-md bg-clay-50 px-2 py-0.5 text-[10px] font-bold text-clay-600">
                          <IcAlert size={11} /> حساسية
                        </span>
                      )}
                    </div>
                    <span className="num text-xs text-ink/60" dir="ltr">{p.phone}</span>
                    <span className="inline-flex w-fit items-center rounded-md bg-mist px-2 py-0.5 text-[11px] font-bold text-pine-700 num">{p.bloodType}</span>
                    <div className="flex flex-wrap gap-1">
                      {p.chronic.length === 0 ? <span className="text-[11px] text-ink/30">—</span> : p.chronic.map((c) => <Tag key={c} tone="honey">{c}</Tag>)}
                    </div>
                    <span className="num text-[11px] text-ink/40">{fmtDateShort(p.createdAt)}</span>
                    <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button title="فتح الملف" onClick={() => nav({ page: "patient", param: p.id })}
                        className="rounded-lg border border-line bg-white p-2 text-ink/50 transition hover:border-pine-300 hover:text-pine-700"><IcChevE size={15} /></button>
                      <button title="تعديل" onClick={() => setEditing(p)}
                        className="rounded-lg border border-line bg-white p-2 text-ink/50 transition hover:border-pine-300 hover:text-pine-700"><IcEdit size={15} /></button>
                      {user!.role === "admin" && (
                        <button title="حذف" onClick={() => setDeleting(p)}
                          className="rounded-lg border border-line bg-white p-2 text-ink/50 transition hover:border-clay-500/50 hover:bg-clay-50 hover:text-clay-600"><IcTrash size={15} /></button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-line bg-mist/50 px-5 py-2.5 text-[11px] text-ink/45">
                <b className="num">{list.length}</b> من أصل <b className="num">{patients?.length}</b> مريض — تُسجَّل كل عمليات العرض والتعديل في سجل التدقيق
              </div>
            </>
          )}
        </div>
      </Reveal>

      {(creating || editing) && (
        <Modal title={editing ? "تعديل ملف المريض" : "تسجيل مريض جديد"} subtitle={editing ? editing.name : "تُحفظ البيانات مشفّرة في قاعدة العيادة"}
          onClose={() => { setCreating(false); setEditing(null); }} wide>
          <PatientForm initial={editing ?? undefined} onSave={onSave} onCancel={() => { setCreating(false); setEditing(null); }}
            title={editing ? "تعديل" : "إضافة"} />
        </Modal>
      )}

      {deleting && (
        <Modal title="حذف سجل المريض" onClose={() => !busyDel && setDeleting(null)}>
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-clay-500/30 bg-clay-50 p-4">
              <IcAlert size={22} className="mt-0.5 shrink-0 text-clay-600" />
              <p className="text-sm leading-6 text-clay-700">
                سيتم حذف <PName name={deleting.name} className="font-bold" /> نهائيًا من القاعدة مع بقاء أثر العملية في سجل التدقيق. لا يمكن التراجع عن هذا الإجراء.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setDeleting(null)} disabled={busyDel}>تراجع</Btn>
              <Btn variant="danger" loading={busyDel} onClick={confirmDelete}><IcTrash size={15} /> تأكيد الحذف</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
