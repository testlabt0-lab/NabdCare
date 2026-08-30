import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useAuth } from "../context/AuthContext";
import * as api from "../lib/api";
import type { StaffInfo } from "../lib/api";
import { activeModeSync } from "../lib/mode";
import { emitTyping, subscribeRealtime } from "../lib/live";
import type { Conversation, Message, Patient } from "../lib/types";
import { cx, fmtClock, fmtDate, timeAgo } from "../lib/utils";
import { Avatar, Btn, Empty, Modal, PName, useToast } from "../components/ui";
import { IcChat, IcLock, IcPlus, IcSend, IcShieldCheck } from "../components/icons";

interface ConvView extends Conversation {
  other: StaffInfo;
  lastMessage?: Message;
  unread: number;
}

function dayKey(iso: string) {
  return iso.slice(0, 10);
}

export default function Messages({ param, nav }: { param?: string; nav: (r: { page: "patient"; param?: string }) => void }) {
  const { user, privacy } = useAuth();
  const { push } = useToast();
  const [convs, setConvs] = useState<ConvView[] | null>(null);
  const [active, setActive] = useState<string | null>(param ?? null);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [newConv, setNewConv] = useState(false);
  const [staff, setStaff] = useState<StaffInfo[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [busyNew, setBusyNew] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const activeConv = useMemo(() => convs?.find((c) => c.id === active) ?? null, [convs, active]);

  const reloadConvs = () =>
    api.listConversations().then((cs) => setConvs(cs as ConvView[])).catch(() => setConvs([]));

  useEffect(() => {
    void reloadConvs();
    api.listStaff().then(setStaff).catch(() => {});
    api.listPatients().then(setPatients).catch(() => {});
  }, []);

  useEffect(() => {
    if (!active) { setMsgs([]); return; }
    let alive = true;
    setTyping(false);
    api.listMessages(active).then((m) => alive && setMsgs(m)).catch(() => {});
    api.markConversationRead(active).then(() => void reloadConvs()).catch(() => {});
    const t = window.setInterval(() => {
      api.listMessages(active).then((m) => alive && setMsgs((old) => (m.length !== old.length ? m : old))).catch(() => {});
    }, 4000);
    return () => { alive = false; window.clearInterval(t); };
  }, [active]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length, typing]);

  /* realtime channel — live mode only (Socket.IO with JWT) */
  useEffect(() => {
    if (activeModeSync() !== "live" || !active) return;
    return subscribeRealtime({
      onMessage: (m) => {
        if (m.conversationId === active) {
          setMsgs((old) => (old.some((x) => x.id === m.id) ? old : [...old, m]));
        }
        void reloadConvs();
      },
      onTyping: (convId, senderId) => {
        if (convId === active && senderId !== user!.id) {
          setTyping(true);
          window.setTimeout(() => setTyping(false), 1800);
        }
      },
    });
  }, [active]);

  /* broadcast my typing presence (throttled) */
  const lastTypingEmit = useRef(0);
  useEffect(() => {
    if (activeModeSync() !== "live" || !active || !text) return;
    const now = Date.now();
    if (now - lastTypingEmit.current > 1200) {
      lastTypingEmit.current = now;
      emitTyping(active);
    }
  }, [text, active]);

  const send = async () => {
    const body = text.trim();
    if (!body || !active || sending) return;
    setSending(true);
    setText("");
    try {
      const sent = await api.sendMessage(active, body);
      setMsgs((m) => [...m, sent]);
      void reloadConvs();
      const other = activeConv?.other;
      if (user!.role === "patient" && other?.role === "doctor" && activeModeSync() !== "live") {
        window.setTimeout(() => setTyping(true), 900);
        window.setTimeout(async () => {
          const reply = await api.simulateDoctorReply(active, other.id);
          setTyping(false);
          setMsgs((m) => [...m, reply]);
          void reloadConvs();
          push("info", `رد جديد من ${other.name}`);
        }, 2400 + Math.random() * 1400);
      }
    } catch {
      push("error", "تعذّر إرسال الرسالة");
    } finally {
      setSending(false);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  const startWith = async (otherId: string) => {
    setBusyNew(true);
    try {
      const id = await api.getOrCreateConversation(otherId);
      setNewConv(false);
      setActive(id);
      void reloadConvs();
    } catch {
      push("error", "تعذّر فتح المحادثة");
    } finally {
      setBusyNew(false);
    }
  };

  const candidates = staff.filter((s) =>
    s.active && s.id !== user!.id && (user!.role === "patient" ? s.role === "doctor" : s.role === "patient" || s.role === "doctor")
  );

  return (
    <div className="card grid h-[calc(100vh-9.5rem)] min-h-[480px] grid-cols-1 overflow-hidden lg:grid-cols-[300px_1fr]">
      {/* conversations list */}
      <div className={cx("flex-col border-e border-line bg-mist/40", active ? "hidden lg:flex" : "flex")}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div>
            <h3 className="font-display text-sm font-bold">المحادثات</h3>
            <p className="flex items-center gap-1 text-[10px] text-ink/40"><IcLock size={10} /> مشفّرة طرفًا إلى طرف</p>
          </div>
          <button onClick={() => setNewConv(true)} title="محادثة جديدة"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-pine-600 text-white transition hover:bg-pine-700 active:scale-95">
            <IcPlus size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {convs === null ? (
            <div className="space-y-2 p-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-ink/[0.06]" />)}</div>
          ) : convs.length === 0 ? (
            <Empty icon={<IcChat size={24} />} title="لا محادثات بعد" hint="ابدأ قناة آمنة مع طبيب أو مريض"
              action={<Btn onClick={() => setNewConv(true)}><IcPlus size={15} /> محادثة جديدة</Btn>} />
          ) : convs.map((c) => (
            <button key={c.id} onClick={() => setActive(c.id)}
              className={cx("flex w-full items-center gap-3 border-b border-line/60 px-4 py-3.5 text-start transition",
                active === c.id ? "bg-pine-50 shadow-[inset_3px_0_0_#177a5b]" : "hover:bg-white")}>
              <Avatar name={c.other.name} color={c.other.color} size={40} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <PName name={c.other.name} className="truncate text-sm font-bold text-ink" />
                  {c.lastMessage && <span className="shrink-0 text-[10px] text-ink/35 num">{timeAgo(c.lastMessage.sentAt)}</span>}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className={cx("truncate text-[11px]", c.unread ? "font-bold text-ink/75" : "text-ink/45")}>
                    {typing && active === c.id ? "يكتب الآن…" : c.lastMessage?.text ?? "ابدأ المحادثة"}
                  </span>
                  {c.unread > 0 && <span className="num shrink-0 rounded-full bg-clay-500 px-1.5 py-0.5 text-[9px] font-bold text-white">{c.unread}</span>}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* thread */}
      <div className={cx("min-w-0 flex-col", active ? "flex" : "hidden lg:flex")}>
        {!activeConv ? (
          <div className="flex flex-1 items-center justify-center bg-mist/30">
            <Empty icon={<IcShieldCheck size={30} />} title="اختر محادثة" hint="كل الرسائل تمر عبر قناة مشفّرة وتُؤرشف في سجل المريض" />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <button onClick={() => setActive(null)} className="rounded-lg p-1.5 text-ink/45 hover:bg-mist lg:hidden">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M9 18l6-6-6-6" /></svg>
              </button>
              <Avatar name={activeConv.other.name} color={activeConv.other.color} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-ink"><PName name={activeConv.other.name} /></p>
                <p className="text-[11px] text-ink/45">{activeConv.other.specialty ?? (activeConv.other.role === "patient" ? "مريض" : "إدارة العيادة")}</p>
              </div>
              {(() => {
                const pt = patients.find((p) => p.userId === activeConv.other.id);
                return pt && user!.role !== "patient" ? (
                  <button onClick={() => nav({ page: "patient", param: pt.id })}
                    className="hidden rounded-lg border border-line px-3 py-1.5 text-[11px] font-bold text-ink/55 transition hover:border-pine-300 hover:text-pine-700 sm:block">
                    فتح الملف
                  </button>
                ) : null;
              })()}
              <span className="flex items-center gap-1.5 rounded-full bg-pine-50 px-3 py-1.5 text-[10px] font-bold text-pine-700">
                <IcLock size={11} /> تشفير E2E
              </span>
            </div>

            <div className="pattern-dots flex-1 space-y-1 overflow-y-auto bg-mist/50 px-4 py-5">
              {msgs.length === 0 && (
                <p className="pt-16 text-center text-xs text-ink/35">لا رسائل بعد — كن أول من يبدأ التواصل</p>
              )}
              {msgs.map((m, i) => {
                const mine = m.senderId === user!.id;
                const prev = msgs[i - 1];
                const newDay = !prev || dayKey(prev.sentAt) !== dayKey(m.sentAt);
                return (
                  <div key={m.id}>
                    {newDay && (
                      <div className="my-4 flex items-center gap-3">
                        <span className="h-px flex-1 bg-line" />
                        <span className="rounded-full border border-line bg-white px-3 py-1 text-[10px] font-bold text-ink/45">{fmtDate(dayKey(m.sentAt))}</span>
                        <span className="h-px flex-1 bg-line" />
                      </div>
                    )}
                    <div className={cx("anim-fade flex", mine ? "justify-end" : "justify-start")}>
                      <div className={cx("max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 shadow-sm",
                        mine ? "rounded-bl-md bg-pine-700 text-pine-50" : "rounded-br-md border border-line bg-white text-ink")}>
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                        <p className={cx("mt-1 text-end text-[9px] num", mine ? "text-pine-200/70" : "text-ink/30")}>{fmtClock(m.sentAt)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
              {typing && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-1.5 rounded-2xl rounded-br-md border border-line bg-white px-4 py-3 shadow-sm">
                    {[0, 1, 2].map((i) => <span key={i} className="typing-dot h-1.5 w-1.5 rounded-full bg-ink/40" />)}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            <div className="border-t border-line bg-white p-3">
              <div className="flex items-end gap-2">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={onKey}
                  rows={1}
                  placeholder={privacy ? "اكتب رسالتك… (الوضع الخاص مفعّل)" : "اكتب رسالتك…"}
                  className="field max-h-32 min-h-[46px] flex-1 resize-y leading-6"
                />
                <button onClick={() => void send()} disabled={!text.trim() || sending}
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-lg bg-pine-600 text-white shadow-sm transition hover:bg-pine-700 active:scale-95 disabled:opacity-40">
                  {sending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <IcSend size={18} className="-scale-x-100" />}
                </button>
              </div>
              <p className="mt-1.5 px-1 text-[10px] text-ink/35">Enter للإرسال · Shift+Enter لسطر جديد · تُحفظ الرسائل في أرشيف التواصل السريري</p>
            </div>
          </>
        )}
      </div>

      {newConv && (
        <Modal title="محادثة جديدة" subtitle="اختر من تريد فتح قناة آمنة معه" onClose={() => setNewConv(false)}>
          <div className="max-h-80 space-y-1.5 overflow-y-auto">
            {candidates.length === 0 && <p className="py-8 text-center text-xs text-ink/40">لا جهات متاحة</p>}
            {candidates.map((s) => {
              const exists = convs?.some((c) => c.other.id === s.id);
              return (
                <button key={s.id} disabled={busyNew} onClick={() => startWith(s.id)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-start transition hover:border-pine-300 hover:bg-pine-50">
                  <Avatar name={s.name} color={s.color} size={38} />
                  <span className="min-w-0 flex-1">
                    <PName name={s.name} className="block truncate text-sm font-bold text-ink" />
                    <span className="block text-[11px] text-ink/45">{s.specialty ?? (s.role === "patient" ? "مريض" : s.role === "admin" ? "إدارة" : "طبيب")}</span>
                  </span>
                  {exists && <span className="rounded-md bg-pine-100 px-2 py-0.5 text-[10px] font-bold text-pine-700">موجودة</span>}
                </button>
              );
            })}
          </div>
        </Modal>
      )}
    </div>
  );
}
