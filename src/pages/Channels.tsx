import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import { ApiError, type ChannelView, type StaffInfo } from "../lib/api";
import type { Channel, ChannelMessage } from "../lib/types";
import { cx, fmtClock, initials, timeAgo } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, Reveal, Tag, useToast } from "../components/ui";
import { IcChat, IcCheck, IcLock, IcPlus, IcSearch, IcSend, IcUsers, IcX, IcShieldCheck } from "../components/icons";

const CHANNEL_COLORS = ["#14654c", "#2f7fa3", "#e05b45", "#dfa32f", "#a83c5b", "#7a4fa3", "#3d7a8c", "#b3652e"];

/* ================= create modal ================= */

function ChannelModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [f, setF] = useState({ name: "", purpose: "", color: CHANNEL_COLORS[0] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.name.trim().length < 3) { setErr("اسم القناة ٣ أحرف على الأقل"); return; }
    setBusy(true); setErr("");
    try {
      await api.createChannel(f);
      push("success", `أُنشئت قناة «${f.name}» وأصبحت أول أعضائها`);
      onDone();
    } catch (ex) {
      setErr(ex instanceof ApiError ? ex.message : "تعذّر الإنشاء");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="field-label">اسم القناة *</label>
        <input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="مثال: فريق الباطنة" />
      </div>
      <div>
        <label className="field-label">الغرض منها</label>
        <textarea className="field min-h-16 resize-y" value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="ما الذي يُناقش في هذه القناة؟" />
      </div>
      <div>
        <label className="field-label">اللون المميز</label>
        <div className="flex flex-wrap gap-2">
          {CHANNEL_COLORS.map((c) => (
            <button type="button" key={c} onClick={() => setF({ ...f, color: c })}
              className={cx("h-9 w-9 rounded-lg transition-all duration-150", f.color === c ? "scale-110 ring-2 ring-ink/60 ring-offset-2" : "hover:scale-105")}
              style={{ background: c }} aria-label={`لون ${c}`} />
          ))}
        </div>
      </div>
      {err && <p className="anim-scale rounded-lg bg-clay-50 px-3.5 py-2.5 text-xs font-semibold text-clay-700">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Btn type="button" variant="ghost" onClick={onClose}>إلغاء</Btn>
        <Btn type="submit" loading={busy}><IcPlus size={15} /> إنشاء القناة</Btn>
      </div>
    </form>
  );
}

/* ================= page ================= */

export default function Channels() {
  const { user } = useAuth();
  const { push } = useToast();
  const [views, setViews] = useState<ChannelView[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<ChannelMessage[] | null>(null);
  const [text, setText] = useState("");
  const [busyJoin, setBusyJoin] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");
  const [staff, setStaff] = useState<StaffInfo[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  const reloadViews = () => api.listChannels().then(setViews).catch(() => setViews([]));

  useEffect(() => {
    void reloadViews();
    api.listStaff().then(setStaff).catch(() => {});
  }, []);

  useEffect(() => {
    if (!active) { setMsgs(null); return; }
    setMsgs(null);
    api.listChannelMessages(active).then(setMsgs).catch(() => setMsgs([]));
  }, [active]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs?.length]);

  const activeView = views?.find((v) => v.channel.id === active) ?? null;

  const list = useMemo(() => {
    if (!views) return null;
    const s = q.trim();
    return views.filter((v) => !s || v.channel.name.includes(s) || v.channel.purpose.includes(s));
  }, [views, q]);

  const totalUnread = (views ?? []).reduce((sum, v) => sum + (v.joined ? v.unread : 0), 0);

  const join = async (id: string) => {
    setBusyJoin(id);
    try {
      await api.toggleChannelJoin(id);
      await reloadViews();
      const v = (await api.listChannels()).find((x) => x.channel.id === id);
      push("success", v?.joined ? "انضممت للقناة" : "غادرت القناة");
    } catch (e) {
      push("error", e instanceof ApiError ? e.message : "تعذّر تحديث العضوية");
    } finally {
      setBusyJoin(null);
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!active || !text.trim()) return;
    const t = text;
    setText("");
    const optimistic: ChannelMessage = { id: `tmp_${Date.now()}`, channelId: active, senderId: user!.id, text: t, at: new Date().toISOString() };
    setMsgs((m) => [...(m ?? []), optimistic]);
    try {
      const saved = await api.postChannelMessage(active, t);
      setMsgs((m) => (m ?? []).map((x) => (x.id === optimistic.id ? saved : x)));
      void reloadViews();
    } catch (err) {
      setMsgs((m) => (m ?? []).filter((x) => x.id !== optimistic.id));
      push("error", err instanceof ApiError ? err.message : "تعذّر الإرسال");
    }
  };

  const senderOf = (id: string) => staff.find((s) => s.id === id);

  return (
    <div className="grid gap-5 lg:grid-cols-[320px_1fr]" style={{ minHeight: "calc(100vh - 11rem)" }}>
      {/* channel list */}
      <Reveal>
        <div className="card flex h-full flex-col overflow-hidden">
          <div className="border-b border-line p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display flex items-center gap-2 text-base font-bold text-ink">
                <IcChat size={17} className="text-pine-600" /> القنوات
                {totalUnread > 0 && <span className="num rounded-full bg-clay-500 px-2 py-0.5 text-[10px] font-bold text-white">{totalUnread}</span>}
              </h3>
              {user!.role !== "patient" && (
                <button onClick={() => setCreating(true)} title="قناة جديدة"
                  className="rounded-lg bg-pine-900 p-2 text-pine-100 transition hover:scale-105 hover:bg-pine-800">
                  <IcPlus size={15} />
                </button>
              )}
            </div>
            <div className="relative mt-3">
              <IcSearch size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink/35" />
              <input value={q} onChange={(e) => setQ(e.target.value)} className="field py-2 ps-9 text-xs" placeholder="ابحث عن قناة…" />
            </div>
          </div>
          <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
            {list === null ? (
              Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-mist" />)
            ) : list.length === 0 ? (
              <p className="py-10 text-center text-xs text-ink/35">لا قنوات مطابقة</p>
            ) : list.map((v) => {
              const sel = active === v.channel.id;
              return (
                <button key={v.channel.id} onClick={() => setActive(v.channel.id)}
                  className={cx("group flex w-full items-center gap-3 rounded-xl border p-3 text-start transition-all duration-150",
                    sel ? "border-pine-300 bg-pine-50 shadow-sm" : "border-transparent hover:bg-mist hover:shadow-sm")}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-inner" style={{ background: v.channel.color }}>
                    <span className="font-display text-sm font-bold">{v.channel.name.slice(0, 2)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx("flex items-center gap-1.5 truncate text-xs font-bold", sel ? "text-pine-800" : "text-ink")}>
                      {v.channel.name}
                      {!v.channel.open && <IcLock size={10} className="shrink-0 text-ink/30" />}
                    </span>
                    <span className="block truncate text-[10px] text-ink/45">
                      {v.joined && v.lastMessage ? `${senderOf(v.lastMessage.senderId)?.name?.split(" ")[0] ?? ""}: ${v.lastMessage.text}` : v.channel.purpose}
                    </span>
                  </span>
                  {v.joined && v.unread > 0 && (
                    <span className="num shrink-0 rounded-full bg-clay-500 px-1.5 py-0.5 text-[10px] font-bold leading-3 text-white pulse-dot">{v.unread}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="border-t border-line bg-mist/50 px-4 py-2.5 text-[10px] leading-4 text-ink/40">
            <IcShieldCheck size={11} className="inline text-pine-600" /> قنوات الطاقم مغلقة — قنوات التثقيف مفتوحة للمرضى
          </div>
        </div>
      </Reveal>

      {/* feed */}
      <Reveal delay={80}>
        <div className="card flex h-full flex-col overflow-hidden">
          {!activeView ? (
            <Empty icon={<IcUsers size={26} />} title="اختر قناة" hint="قنوات الفريق تنسق العمل السريري والإداري خارج الرسائل الخاصة" />
          ) : !activeView.joined ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
              <span className="anim-float flex h-20 w-20 items-center justify-center rounded-2xl text-white shadow-xl" style={{ background: activeView.channel.color }}>
                <span className="font-display text-2xl font-bold">{activeView.channel.name.slice(0, 2)}</span>
              </span>
              <div>
                <h3 className="font-display text-xl font-bold text-ink">{activeView.channel.name}</h3>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-ink/50">{activeView.channel.purpose}</p>
                <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] font-bold text-ink/45">
                  <IcUsers size={13} /> {activeView.members} عضو · أنشأها {activeView.createdByUser?.name}
                </p>
              </div>
              <Btn loading={busyJoin === activeView.channel.id} onClick={() => void join(activeView.channel.id)}>
                <IcPlus size={16} /> الانضمام للقناة
              </Btn>
              {user!.role === "patient" && !activeView.channel.open && (
                <p className="flex items-center gap-1.5 text-[11px] text-clay-600"><IcLock size={12} /> هذه القناة مخصصة للطاقم الطبي</p>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 border-b border-line px-5 py-3.5" style={{ boxShadow: `inset 0 3px 0 ${activeView.channel.color}` }}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: activeView.channel.color }}>
                  <span className="font-display text-sm font-bold">{activeView.channel.name.slice(0, 2)}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display truncate text-sm font-bold text-ink">{activeView.channel.name}</h3>
                  <p className="truncate text-[10px] text-ink/45">{activeView.channel.purpose}</p>
                </div>
                <Tag tone="mist"><IcUsers size={11} /> {activeView.members}</Tag>
                <button onClick={() => void join(activeView.channel.id)} title="مغادرة القناة"
                  className="rounded-lg border border-line p-2 text-ink/40 transition hover:border-clay-500/40 hover:bg-clay-50 hover:text-clay-600">
                  <IcX size={14} />
                </button>
              </div>

              <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto bg-mist/40 p-5">
                {msgs === null ? (
                  Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-white/70" />)
                ) : msgs.length === 0 ? (
                  <p className="pt-16 text-center text-xs text-ink/35">كن أول من يكتب في هذه القناة</p>
                ) : msgs.map((m, i) => {
                  const s = senderOf(m.senderId);
                  const mine = m.senderId === user!.id;
                  const prev = msgs[i - 1];
                  const newDay = !prev || prev.at.slice(0, 10) !== m.at.slice(0, 10);
                  return (
                    <div key={m.id}>
                      {newDay && (
                        <div className="mb-3 flex items-center gap-3">
                          <span className="h-px flex-1 bg-line" />
                          <span className="text-[10px] font-bold text-ink/35 num">{m.at.slice(0, 10)}</span>
                          <span className="h-px flex-1 bg-line" />
                        </div>
                      )}
                      <div className={cx("flex items-end gap-2.5", mine && "flex-row-reverse")}>
                        <Avatar name={s?.name ?? "؟"} color={s?.color ?? "#999"} size={30} />
                        <div className={cx("max-w-[78%] rounded-2xl border px-4 py-2.5 shadow-sm transition hover:shadow-md",
                          mine ? "rounded-es-md border-pine-600 bg-pine-600 text-white" : "rounded-ss-md border-line bg-white text-ink")}>
                          {!mine && <p className="mb-0.5 text-[10px] font-bold" style={{ color: s?.color ?? "#14654c" }}>{s?.name ?? "عضو"}</p>}
                          <p className="whitespace-pre-wrap text-[13px] leading-6">{m.text}</p>
                          <p className={cx("mt-1 text-end text-[9px] num flex items-center gap-1", mine ? "text-pine-200" : "text-ink/35", mine && "justify-start")}>
                            {fmtClock(m.at)} {mine && <IcCheck size={10} />}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              <form onSubmit={send} className="flex items-center gap-2 border-t border-line bg-white p-3.5">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="field flex-1 rounded-full"
                  placeholder={`اكتب في «${activeView.channel.name}»…`}
                />
                <button type="submit" disabled={!text.trim()}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pine-600 text-white shadow-md transition-all duration-150 hover:scale-105 hover:bg-pine-700 disabled:opacity-35 disabled:hover:scale-100">
                  <IcSend size={17} className="-scale-x-100" />
                </button>
              </form>
            </>
          )}
        </div>
      </Reveal>

      {creating && (
        <Modal title="قناة جديدة" subtitle="تُنشأ مغلقة للطاقم — تُفتح للمرضى لاحقًا إن كانت للتثقيف" onClose={() => setCreating(false)}>
          <ChannelModal onClose={() => setCreating(false)} onDone={() => { setCreating(false); void reloadViews(); }} />
        </Modal>
      )}
    </div>
  );
}
