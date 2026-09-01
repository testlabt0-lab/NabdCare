import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import type { InventoryItem, Branch } from "../lib/types";
import { INVENTORY_CATEGORIES, SUPPLIERS } from "../lib/types";
import { cx, fmtDateShort } from "../lib/utils";
import { Btn, Empty, Modal, Reveal, Tag, useToast } from "../components/ui";
import { IcBox, IcMinus, IcPlus, IcSearch } from "../components/icons";

const FLAG_META: Record<"ok" | "low" | "out" | "expiring", { label: string; tone: "pine" | "honey" | "clay" | "sea" | "mist" }> = {
  ok: { label: "متوفر", tone: "pine" },
  low: { label: "منخفض", tone: "honey" },
  out: { label: "نفد", tone: "clay" },
  expiring: { label: "قرب الانتهاء", tone: "sea" },
};

function daysTo(iso: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(iso).getTime() - today.getTime()) / 86400000);
}

/* ================= add item modal ================= */

function AddItem({ branches, onClose, onDone }: { branches: Branch[]; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [f, setF] = useState({
    name: "", nameEn: "", category: INVENTORY_CATEGORIES[0], stock: 0, minStock: 30,
    price: 0, expiry: "", supplier: SUPPLIERS[0], branchId: branches[0]?.id ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim() || !f.expiry) { setErr("الاسم وتاريخ الصلاحية حقلان إلزاميان"); return; }
    setBusy(true); setErr("");
    try {
      await api.addInventoryItem({ ...f, branchId: f.branchId || undefined });
      push("success", "أُضيف الصنف إلى المخزون");
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّرت الإضافة");
      setBusy(false);
    }
  };

  const num = (v: string) => Number(v) || 0;

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label">الاسم (عربي) *</label>
          <input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="أملوديبين 5 ملغ" />
        </div>
        <div>
          <label className="field-label">الاسم (إنجليزي)</label>
          <input className="field" dir="ltr" style={{ textAlign: "left" }} value={f.nameEn} onChange={(e) => setF({ ...f, nameEn: e.target.value })} placeholder="Amlodipine 5mg" />
        </div>
        <div>
          <label className="field-label">التصنيف</label>
          <select className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {INVENTORY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">المورد</label>
          <select className="field" value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })}>
            {SUPPLIERS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">الكمية الحالية</label>
          <input type="number" min={0} className="field num" value={f.stock} onChange={(e) => setF({ ...f, stock: num(e.target.value) })} />
        </div>
        <div>
          <label className="field-label">حد الطلب الأدنى</label>
          <input type="number" min={0} className="field num" value={f.minStock} onChange={(e) => setF({ ...f, minStock: num(e.target.value) })} />
        </div>
        <div>
          <label className="field-label">سعر الوحدة (ر.س)</label>
          <input type="number" min={0} step="0.5" className="field num" value={f.price} onChange={(e) => setF({ ...f, price: num(e.target.value) })} />
        </div>
        <div>
          <label className="field-label">تاريخ الصلاحية *</label>
          <input type="date" className="field num" value={f.expiry} onChange={(e) => setF({ ...f, expiry: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">الفرع</label>
          <select className="field" value={f.branchId} onChange={(e) => setF({ ...f, branchId: e.target.value })}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      </div>
      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcPlus size={15} /> إضافة الصنف</Btn>
      </div>
    </form>
  );
}

/* ================= page ================= */

const FILTERS: ("all" | "ok" | "low" | "out" | "expiring")[] = ["all", "low", "out", "expiring", "ok"];

export default function Inventory() {
  const { user } = useAuth();
  const { push } = useToast();
  const [items, setItems] = useState<InventoryItem[] | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = () => api.listInventory().then(setItems).catch(() => setItems([]));
  useEffect(() => {
    reload();
    api.listBranches().then(setBranches).catch(() => {});
  }, []);

  const branchName = (id?: string) => branches.find((b) => b.id === id)?.city ?? "كل الفروع";

  const stats = useMemo(() => {
    const l = items ?? [];
    const flags = l.map((i) => api.stockFlag(i));
    return {
      total: l.length,
      low: flags.filter((f) => f === "low").length,
      out: flags.filter((f) => f === "out").length,
      expiring: flags.filter((f) => f === "expiring").length,
      value: l.reduce((s, i) => s + i.stock * i.price, 0),
    };
  }, [items]);

  const list = useMemo(() => {
    if (!items) return null;
    const s = q.trim();
    return items.filter((i) => {
      const f = api.stockFlag(i);
      if (filter !== "all" && f !== filter) return false;
      if (cat !== "all" && i.category !== cat) return false;
      return !s || i.name.includes(s) || i.nameEn.toLowerCase().includes(s.toLowerCase());
    });
  }, [items, filter, cat, q]);

  const adjust = async (id: string, delta: number) => {
    setBusyId(id + delta);
    try {
      await api.adjustStock(id, delta);
      reload();
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر التعديل");
    } finally {
      setBusyId(null);
    }
  };

  const isAdmin = user!.role === "admin";

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            { l: "أصناف إجمالية", v: String(stats.total), cls: "text-ink" },
            { l: "قيمة المخزون", v: `${Math.round(stats.value).toLocaleString("en-US")} ر.س`, cls: "text-pine-700" },
            { l: "منخفضة", v: String(stats.low), cls: "text-honey-700" },
            { l: "نافدة", v: String(stats.out), cls: "text-clay-600" },
            { l: "قرب الانتهاء", v: String(stats.expiring), cls: "text-sea-700" },
          ].map((s, i) => (
            <div key={i} className="card p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <p className={cx("num font-display truncate text-xl font-extrabold", s.cls)}>{s.v}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-ink/45">{s.l}</p>
            </div>
          ))}
        </div>
      </Reveal>

      <Reveal delay={70}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-52 flex-1">
            <IcSearch size={15} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field ps-9 py-2 text-xs" placeholder="ابحث باسم الصنف…" />
          </div>
          <select className="field w-auto py-2 text-xs" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="all">كل التصنيفات</option>
            {INVENTORY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((fl) => (
              <button key={fl} onClick={() => setFilter(fl)}
                className={cx("rounded-full border px-3 py-1.5 text-[11px] font-bold transition",
                  filter === fl ? "border-pine-600 bg-pine-600 text-white" : "border-line bg-white text-ink/50 hover:border-pine-300 hover:text-ink")}>
                {fl === "all" ? "الكل" : FLAG_META[fl].label}
              </button>
            ))}
          </div>
          {isAdmin && <Btn onClick={() => setAdding(true)}><IcPlus size={16} /> صنف جديد</Btn>}
        </div>
      </Reveal>

      <Reveal delay={120}>
        <div className="card overflow-hidden">
          {!list ? (
            <div className="space-y-3 p-5">{[...Array(5)].map((_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-mist" />)}</div>
          ) : list.length === 0 ? (
            <Empty icon={<IcBox size={26} />} title="لا أصناف مطابقة" hint="عدّل المرشحات أو أضف صنفًا جديدًا" />
          ) : (
            <>
              <div className="hidden grid-cols-[2fr_1fr_1.2fr_1fr_0.9fr_1fr] items-center gap-3 border-b border-line bg-mist/60 px-5 py-2.5 text-[11px] font-bold text-ink/45 md:grid">
                <span>الصنف</span><span>المخزون</span><span>مستوى التوفر</span><span>الصلاحية</span><span>السعر</span><span className="text-end">إجراء</span>
              </div>
              <div className="divide-y divide-line/70">
                {list.map((it, i) => {
                  const f = api.stockFlag(it);
                  const meta = FLAG_META[f];
                  const d = daysTo(it.expiry);
                  const pct = Math.min(100, Math.round((it.stock / Math.max(1, it.minStock * 2)) * 100));
                  return (
                    <div key={it.id} className="grid grid-cols-2 items-center gap-3 px-5 py-3.5 transition hover:bg-pine-50/40 md:grid-cols-[2fr_1fr_1.2fr_1fr_0.9fr_1fr]"
                      style={{ animationDelay: `${i * 30}ms` }}>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{it.name}</p>
                        <p className="truncate text-[10px] text-ink/40">{it.nameEn} · {it.category} · {branchName(it.branchId)}</p>
                      </div>
                      <div>
                        <p className={cx("num text-sm font-bold", f === "out" ? "text-clay-600" : "text-ink")}>{it.stock}</p>
                        <p className="text-[10px] text-ink/40">الحد الأدنى {it.minStock}</p>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist">
                            <div className={cx("anim-grow-bar h-full rounded-full", f === "out" ? "bg-clay-500" : f === "low" ? "bg-honey-500" : "bg-pine-500")}
                              style={{ width: `${pct}%`, transformOrigin: "right" }} />
                          </div>
                          <Tag tone={meta.tone}>{meta.label}</Tag>
                        </div>
                      </div>
                      <div>
                        <p className={cx("num text-xs font-bold", d <= 60 ? "text-sea-700" : "text-ink/60")}>{fmtDateShort(it.expiry)}</p>
                        <p className="text-[10px] text-ink/40 num">{d > 0 ? `بعد ${d} يوم` : "منتهٍ"}</p>
                      </div>
                      <span className="num text-xs font-semibold text-ink/70">{it.price} ر.س</span>
                      <div className="flex items-center justify-start gap-1.5 md:justify-end">
                        <button onClick={() => void adjust(it.id, -10)} disabled={busyId === it.id + "-10" || it.stock === 0}
                          title="صرف 10"
                          className="rounded-lg border border-line p-2 text-ink/50 transition hover:border-clay-500/50 hover:text-clay-600 disabled:opacity-30">
                          <IcMinus size={14} />
                        </button>
                        <button onClick={() => void adjust(it.id, 10)} disabled={busyId === it.id + "10"}
                          title="إضافة 10"
                          className="rounded-lg border border-line p-2 text-ink/50 transition hover:border-pine-400 hover:text-pine-700 disabled:opacity-30">
                          <IcPlus size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </Reveal>

      {adding && (
        <Modal title="إضافة صنف للمخزون" subtitle="يُحتسب مستوى التوفر وتنبيهات الصلاحية تلقائيًا" onClose={() => setAdding(false)} wide>
          <AddItem branches={branches} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />
        </Modal>
      )}
    </div>
  );
}
