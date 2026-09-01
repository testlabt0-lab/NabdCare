import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import type { Invoice, InvoiceStatus, Patient, Branch } from "../lib/types";
import { INVOICE_STATUS_META, VAT_RATE, INSURANCES } from "../lib/types";
import { cx, fmtDateShort } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, Reveal, Tag, useToast } from "../components/ui";
import QRCode from "../components/QRCode";
import {
  IcCard, IcCheck, IcClock, IcPlus, IcPrinter, IcQr, IcReceipt, IcSearch, IcTrend, IcAlert, IcX,
} from "../components/icons";

const SAR = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`;

const CLAIM_LABEL: Record<Invoice["claimStatus"], { label: string; tone: "pine" | "honey" | "clay" | "sea" | "mist" }> = {
  none: { label: "بدون مطالبة", tone: "mist" },
  submitted: { label: "مطالبة مُرسلة", tone: "sea" },
  approved: { label: "مطالبة مقبولة", tone: "pine" },
  rejected: { label: "مطالبة مرفوضة", tone: "clay" },
};

/* ================= ZATCA TLV (base64) for the e-invoice QR ================= */

function tlv(tag: number, value: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(value));
  return [tag, bytes.length, ...bytes];
}
function zatcaPayload(inv: Invoice, sellerName: string, vatNumber: string): string {
  const t = [
    ...tlv(1, sellerName),
    ...tlv(2, vatNumber),
    ...tlv(3, inv.issuedAt),
    ...tlv(4, inv.total.toFixed(2)),
    ...tlv(5, inv.vat.toFixed(2)),
  ];
  return btoa(String.fromCharCode(...t));
}

/* ================= invoice detail modal ================= */

function InvoiceDetail({ inv, patient, branch, onClose, onChanged }: {
  inv: Invoice; patient?: Patient; branch?: Branch; onClose: () => void; onChanged: () => void;
}) {
  const { user } = useAuth();
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const isStaff = user!.role !== "patient";
  const meta = INVOICE_STATUS_META[inv.status];
  const claim = CLAIM_LABEL[inv.claimStatus];

  const act = async (kind: "paid" | "claim" | "cancel") => {
    setBusy(kind);
    try {
      if (kind === "paid") await api.setInvoiceStatus(inv.id, "paid");
      else if (kind === "cancel") await api.setInvoiceStatus(inv.id, "cancelled");
      else await api.submitClaim(inv.id);
      push("success", kind === "paid" ? "سُجّل السداد بنجاح" : kind === "claim" ? "أُرسلت المطالبة لشركة التأمين" : "أُلغيت الفاتورة");
      onChanged();
      onClose();
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر التنفيذ");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* printable invoice sheet */}
      <div className="print-area overflow-hidden rounded-xl border border-line bg-white">
        <div className="flex items-start justify-between gap-4 bg-pine-900 px-6 py-5 text-white">
          <div>
            <p className="font-display text-2xl font-bold leading-6">نَبض <span className="text-pine-300">| فاتورة ضريبية</span></p>
            <p className="mt-1 text-[11px] text-pine-200">الرقم الضريبي: 310123456700003 · {branch?.name ?? "الفرع الرئيسي"}</p>
          </div>
          <div className="text-end">
            <p className="num font-display text-lg font-bold text-pine-300">{inv.number}</p>
            <p className="num text-[11px] text-pine-200">{fmtDateShort(inv.issuedAt)}</p>
          </div>
        </div>

        <div className="grid gap-4 px-6 py-4 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-bold text-ink/40">العميل</p>
            <p className="text-sm font-bold text-ink"><PName name={patient?.name ?? "مريض"} /></p>
            <p className="text-[11px] text-ink/50">{inv.insurance ?? "دفع مباشر"}</p>
          </div>
          <div className="sm:text-end">
            <p className="text-[10px] font-bold text-ink/40">حالة السداد</p>
            <Tag tone={meta.tone}>{meta.label}</Tag>
          </div>
        </div>

        <div className="px-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-line bg-mist/60 text-[11px] font-bold text-ink/50">
                <th className="px-3 py-2 text-start">البند</th>
                <th className="px-3 py-2 text-center">الكمية</th>
                <th className="px-3 py-2 text-end">السعر</th>
                <th className="px-3 py-2 text-end">الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {inv.items.map((it) => (
                <tr key={it.id} className="border-b border-line/60 last:border-0">
                  <td className="px-3 py-2.5 font-semibold text-ink/80">{it.name}</td>
                  <td className="num px-3 py-2.5 text-center text-ink/60">{it.qty}</td>
                  <td className="num px-3 py-2.5 text-end text-ink/60">{SAR(it.price)}</td>
                  <td className="num px-3 py-2.5 text-end font-bold text-ink">{SAR(it.qty * it.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-end justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <QRCode text={zatcaPayload(inv, "مستشفيات نَبض", "310123456700003")} size={92} />
            <div className="text-[10px] leading-4 text-ink/45">
              <p className="flex items-center gap-1 font-bold text-pine-700"><IcQr size={12} /> رمز ZATCA</p>
              <p>امسح للتحقق من صحة الفاتورة</p>
            </div>
          </div>
          <div className="w-52 space-y-1.5 text-sm">
            <div className="flex justify-between text-ink/60"><span>المجموع الفرعي</span><span className="num">{SAR(inv.subtotal)}</span></div>
            {inv.discount > 0 && <div className="flex justify-between text-clay-600"><span>الخصم</span><span className="num">-{SAR(inv.discount)}</span></div>}
            <div className="flex justify-between text-ink/60"><span>ضريبة القيمة المضافة 15٪</span><span className="num">{SAR(inv.vat)}</span></div>
            <div className="flex justify-between border-t border-line pt-1.5 text-base font-bold text-pine-800"><span>الإجمالي المستحق</span><span className="num">{SAR(inv.total)}</span></div>
          </div>
        </div>
      </div>

      {/* actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Tag tone={claim.tone}>{claim.label}</Tag>
        <div className="flex flex-wrap gap-2">
          <Btn variant="outline" onClick={() => window.print()}><IcPrinter size={15} /> طباعة / PDF</Btn>
          {isStaff && inv.status !== "cancelled" && inv.status !== "paid" && (
            <Btn loading={busy === "paid"} onClick={() => void act("paid")}><IcCheck size={15} /> تسجيل سداد</Btn>
          )}
          {isStaff && inv.insurance && inv.claimStatus === "none" && (
            <Btn variant="soft" loading={busy === "claim"} onClick={() => void act("claim")}><IcCard size={15} /> مطالبة تأمين</Btn>
          )}
          {isStaff && (inv.status === "issued" || inv.status === "draft") && (
            <Btn variant="ghost" className="text-clay-600" loading={busy === "cancel"} onClick={() => void act("cancel")}><IcX size={15} /> إلغاء</Btn>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= create invoice modal ================= */

function CreateInvoice({ patients, branches, onClose, onDone }: {
  patients: Patient[]; branches: Branch[]; onClose: () => void; onDone: () => void;
}) {
  const { push } = useToast();
  const [patientId, setPatientId] = useState(patients[0]?.id ?? "");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [insurance, setInsurance] = useState<string>("");
  const [rows, setRows] = useState<{ name: string; qty: number; price: number }[]>([{ name: "كشف طبي", qty: 1, price: 200 }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const setRow = (i: number, patch: Partial<{ name: string; qty: number; price: number }>) =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const subtotal = rows.reduce((s, r) => s + (r.qty || 0) * (r.price || 0), 0);
  const vat = Math.round(subtotal * VAT_RATE * 100) / 100;
  const total = Math.round((subtotal + vat) * 100) / 100;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = rows.filter((r) => r.name.trim() && r.price > 0 && r.qty > 0);
    if (clean.length === 0) { setErr("أضف بندًا واحدًا على الأقل باسم وسعر صحيحين"); return; }
    setBusy(true); setErr("");
    try {
      await api.createInvoice({ patientId, branchId: branchId || undefined, items: clean, insurance: insurance || undefined });
      push("success", "أُصدرت الفاتورة وأُشعر المريض");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الإصدار");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="field-label">المريض</label>
          <select className="field" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
            {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">الفرع</label>
          <select className="field" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">التأمين <span className="font-normal">(اختياري)</span></label>
          <select className="field" value={insurance} onChange={(e) => setInsurance(e.target.value)}>
            <option value="">دفع مباشر</option>
            {INSURANCES.filter((i) => i !== "خاص (بدون تأمين)").map((i) => <option key={i}>{i}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className="field-label">بنود الفاتورة</label>
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="anim-fade grid grid-cols-[2fr_0.6fr_1fr_auto] items-center gap-2">
              <input className="field py-2 text-xs" placeholder="اسم الخدمة" value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} />
              <input type="number" min={1} className="field num py-2 text-xs" value={r.qty} onChange={(e) => setRow(i, { qty: Number(e.target.value) })} />
              <input type="number" min={0} step="0.5" className="field num py-2 text-xs" placeholder="السعر" value={r.price} onChange={(e) => setRow(i, { price: Number(e.target.value) })} />
              <button type="button" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}
                disabled={rows.length === 1}
                className="rounded-lg border border-line p-2 text-ink/40 transition hover:border-clay-500/50 hover:text-clay-600 disabled:opacity-30">
                <IcX size={14} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setRows((r) => [...r, { name: "", qty: 1, price: 0 }])}
          className="mt-2 flex items-center gap-1.5 rounded-lg border border-dashed border-pine-300 px-3 py-1.5 text-xs font-bold text-pine-700 transition hover:bg-pine-50">
          <IcPlus size={13} /> إضافة بند
        </button>
      </div>

      <div className="rounded-xl border border-line bg-mist/50 px-4 py-3 text-sm">
        <div className="flex justify-between text-ink/60"><span>المجموع الفرعي</span><span className="num">{SAR(subtotal)}</span></div>
        <div className="mt-1 flex justify-between text-ink/60"><span>ضريبة القيمة المضافة 15٪</span><span className="num">{SAR(vat)}</span></div>
        <div className="mt-1.5 flex justify-between border-t border-line pt-1.5 text-base font-bold text-pine-800"><span>الإجمالي</span><span className="num">{SAR(total)}</span></div>
      </div>

      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcReceipt size={15} /> إصدار الفاتورة</Btn>
      </div>
    </form>
  );
}

/* ================= page ================= */

const FILTERS: (InvoiceStatus | "all")[] = ["all", "issued", "partial", "paid", "overdue", "cancelled"];

export default function Billing() {
  const { user } = useAuth();
  const { push } = useToast();
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [filter, setFilter] = useState<InvoiceStatus | "all">("all");
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<Invoice | null>(null);
  const [creating, setCreating] = useState(false);

  const reload = () => {
    api.listInvoices().then(setInvoices).catch(() => setInvoices([]));
  };
  useEffect(() => {
    reload();
    api.listPatients().then(setPatients).catch(() => {});
    api.listBranches().then(setBranches).catch(() => {});
  }, []);

  const pName = (id: string) => patients.find((p) => p.id === id)?.name ?? "مريض";
  const branchOf = (id?: string) => branches.find((b) => b.id === id);

  const stats = useMemo(() => {
    const list = invoices ?? [];
    const outstanding = list.filter((i) => ["issued", "partial", "overdue"].includes(i.status));
    return {
      revenue: list.filter((i) => i.status === "paid").reduce((s, i) => s + i.total, 0),
      outstanding: outstanding.reduce((s, i) => s + i.total, 0),
      overdue: list.filter((i) => i.status === "overdue").length,
      claims: list.filter((i) => i.claimStatus === "approved").reduce((s, i) => s + i.total, 0),
    };
  }, [invoices]);

  const list = useMemo(() => {
    if (!invoices) return null;
    const s = q.trim();
    return invoices.filter((i) =>
      (filter === "all" || i.status === filter) &&
      (!s || i.number.includes(s) || pName(i.patientId).includes(s))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, filter, q, patients]);

  const isStaff = user!.role !== "patient";

  return (
    <div className="space-y-5">
      {/* stat strip */}
      <Reveal>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { l: "إيرادات مسددة", v: SAR(stats.revenue), icon: <IcTrend size={19} />, cls: "bg-pine-100 text-pine-700" },
            { l: "مستحقات قائمة", v: SAR(stats.outstanding), icon: <IcClock size={19} />, cls: "bg-honey-50 text-honey-700" },
            { l: "فواتير متأخرة", v: String(stats.overdue), icon: <IcAlert size={19} />, cls: "bg-clay-50 text-clay-600" },
            { l: "مطالبات مقبولة", v: SAR(stats.claims), icon: <IcCard size={19} />, cls: "bg-sea-50 text-sea-700" },
          ].map((s, i) => (
            <div key={i} className="card group p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-center justify-between">
                <span className={cx("flex h-9 w-9 items-center justify-center rounded-lg transition-transform group-hover:scale-110", s.cls)}>{s.icon}</span>
              </div>
              <p className="num font-display mt-2.5 truncate text-lg font-bold text-ink">{s.v}</p>
              <p className="text-[11px] font-semibold text-ink/45">{s.l}</p>
            </div>
          ))}
        </div>
      </Reveal>

      {/* toolbar */}
      <Reveal delay={70}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-52 flex-1">
            <IcSearch size={15} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field ps-9 py-2 text-xs" placeholder="ابحث برقم الفاتورة أو اسم المريض…" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((f) => (
              <button key={f} onClick={() => setFilter(f)}
                className={cx("rounded-full border px-3 py-1.5 text-[11px] font-bold transition",
                  filter === f ? "border-pine-600 bg-pine-600 text-white" : "border-line bg-white text-ink/50 hover:border-pine-300 hover:text-ink")}>
                {f === "all" ? "الكل" : INVOICE_STATUS_META[f].label}
              </button>
            ))}
          </div>
          {isStaff && <Btn onClick={() => setCreating(true)}><IcPlus size={16} /> فاتورة جديدة</Btn>}
        </div>
      </Reveal>

      {/* table */}
      <Reveal delay={120}>
        <div className="card overflow-hidden">
          {!list ? (
            <div className="space-y-3 p-5">{[...Array(5)].map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-mist" />)}</div>
          ) : list.length === 0 ? (
            <Empty icon={<IcReceipt size={26} />} title="لا فواتير مطابقة" hint={isStaff ? "أصدر أول فاتورة إلكترونية" : "ستظهر فواتيرك هنا"} />
          ) : (
            <>
              <div className="hidden grid-cols-[1.4fr_1.6fr_1fr_1fr_1.1fr] items-center gap-3 border-b border-line bg-mist/60 px-5 py-2.5 text-[11px] font-bold text-ink/45 md:grid">
                <span>الفاتورة</span><span>المريض</span><span>التاريخ</span><span>الإجمالي</span><span className="text-end">الحالة</span>
              </div>
              <div className="divide-y divide-line/70">
                {list.map((inv, i) => {
                  const meta = INVOICE_STATUS_META[inv.status];
                  return (
                    <button key={inv.id} onClick={() => setDetail(inv)}
                      className="grid w-full grid-cols-2 items-center gap-3 px-5 py-3.5 text-start transition hover:bg-pine-50/50 md:grid-cols-[1.4fr_1.6fr_1fr_1fr_1.1fr]"
                      style={{ animationDelay: `${i * 35}ms` }}>
                      <div>
                        <p className="num text-sm font-bold text-pine-800">{inv.number}</p>
                        <p className="text-[10px] text-ink/40">{inv.items.length} بند · {branchOf(inv.branchId)?.city ?? "—"}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Avatar name={pName(inv.patientId)} color="#2f7fa3" size={30} />
                        <PName name={pName(inv.patientId)} className="truncate text-sm font-semibold text-ink" />
                      </div>
                      <span className="num text-xs text-ink/55">{fmtDateShort(inv.issuedAt)}</span>
                      <span className="num text-sm font-bold text-ink">{SAR(inv.total)}</span>
                      <span className="flex justify-start md:justify-end">
                        <Tag tone={meta.tone}>{meta.label}</Tag>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </Reveal>

      {detail && (
        <Modal title="تفاصيل الفاتورة" subtitle={detail.number} onClose={() => setDetail(null)} wide>
          <InvoiceDetail inv={detail} patient={patients.find((p) => p.id === detail.patientId)} branch={branchOf(detail.branchId)}
            onClose={() => setDetail(null)} onChanged={reload} />
        </Modal>
      )}

      {creating && (
        <Modal title="إصدار فاتورة إلكترونية" subtitle="تُحتسب ضريبة القيمة المضافة 15٪ تلقائيًا وتُولَّد برمز ZATCA" onClose={() => setCreating(false)} wide>
          <CreateInvoice patients={patients} branches={branches} onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); }} />
        </Modal>
      )}
    </div>
  );
}
