import { useEffect, useRef, useState } from "react";
import { cx, initials } from "../lib/utils";
import { Btn, PName } from "../components/ui";
import { IcFingerprint, IcMic, IcMicOff, IcPhone, IcPulse, IcShieldCheck, IcSignal, IcVideo } from "../components/icons";

interface Peer {
  name: string;
  color: string;
  title: string;
}

/**
 * Nabd — telehealth consultation room (simulation layer).
 * Connection handshake, live timer, speaking presence, mic/camera toggles,
 * doctor's running notes, and a closing summary that feeds visit documentation.
 */
export default function TelehealthRoom({
  selfName, selfColor, selfTitle, peer, isDoctor, onEnd, onClose,
}: {
  selfName: string; selfColor: string; selfTitle: string;
  peer: Peer; isDoctor: boolean;
  onEnd: (notes: string, seconds: number) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<"connecting" | "live" | "ended">("connecting");
  const [seconds, setSeconds] = useState(0);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [peerSpeaking, setPeerSpeaking] = useState(false);
  const [selfSpeaking, setSelfSpeaking] = useState(false);
  const [notes, setNotes] = useState("");
  const startRef = useRef(Date.now());

  /* handshake */
  useEffect(() => {
    const t = window.setTimeout(() => setPhase("live"), 1500);
    return () => window.clearTimeout(t);
  }, []);

  /* timer */
  useEffect(() => {
    if (phase !== "live") return;
    const iv = window.setInterval(() => setSeconds(Math.floor((Date.now() - startRef.current) / 1000)), 1000);
    return () => window.clearInterval(iv);
  }, [phase]);

  /* simulated speaking presence */
  useEffect(() => {
    if (phase !== "live") return;
    const iv = window.setInterval(() => {
      setPeerSpeaking(Math.random() > 0.35);
      setSelfSpeaking(mic && Math.random() > 0.6);
    }, 2400);
    return () => window.clearInterval(iv);
  }, [phase, mic]);

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  const Tile = ({ name, color, speaking, muted, camOff, big, self }: {
    name: string; color: string; speaking: boolean; muted?: boolean; camOff?: boolean; big?: boolean; self?: boolean;
  }) => (
    <div className={cx(
      "pattern-cross relative overflow-hidden rounded-2xl border transition-all duration-300",
      speaking ? "border-pine-400 shadow-[0_0_0_3px_rgba(46,155,119,0.25)]" : "border-pine-800/60",
      big ? "flex-1" : "h-full"
    )}>
      <div className="absolute inset-0 bg-pine-950" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(46,155,119,0.14),transparent_60%)]" />
      {camOff ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-pine-800 font-display text-2xl font-bold text-pine-200">
            {initials(name)}
          </span>
          <p className="text-[11px] font-bold text-pine-300/70">الكاميرا متوقفة</p>
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={cx(
            "anim-float flex items-center justify-center rounded-3xl bg-pine-800 font-display font-bold text-pine-100 transition-all duration-300",
            big ? "h-28 w-28 text-4xl" : "h-16 w-16 text-xl",
            speaking && "scale-105"
          )}>
            {initials(name)}
          </span>
        </div>
      )}
      {/* name strip */}
      <div className="absolute inset-x-3 bottom-3 flex items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-lg bg-pine-950/80 px-2.5 py-1.5 text-[11px] font-bold text-pine-100 backdrop-blur">
          {speaking ? (
            <span className="flex items-end gap-0.5">
              <span className="typing-dot h-2 w-0.5 rounded bg-pine-300" />
              <span className="typing-dot h-3 w-0.5 rounded bg-pine-300" />
              <span className="typing-dot h-1.5 w-0.5 rounded bg-pine-300" />
            </span>
          ) : (
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
          )}
          <PName name={name} />
          {self && <span className="text-pine-300/70">(أنت)</span>}
        </span>
        {muted && <span className="rounded-lg bg-clay-500/90 p-1.5 text-white"><IcMicOff size={12} /></span>}
      </div>
      {/* live badge */}
      {big && phase === "live" && (
        <span className="absolute start-3 top-3 flex items-center gap-1.5 rounded-lg bg-clay-500/90 px-2.5 py-1 text-[10px] font-bold text-white">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> مباشر
        </span>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-pine-950/70 p-4 backdrop-blur-sm">
      <div className="anim-scale flex h-[min(92vh,680px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-pine-800 bg-pine-900 shadow-2xl">
        {/* header */}
        <div className="flex items-center gap-3 border-b border-pine-800 bg-pine-950/70 px-5 py-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-pine-800 text-pine-300"><IcVideo size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-display truncate text-sm font-bold text-white">غرفة استشارة آمنة</p>
            <p className="flex items-center gap-1.5 text-[10px] text-pine-300/80">
              <IcShieldCheck size={11} /> مشفّرة طرفًا إلى طرف · رمز الغرفة <b className="num" dir="ltr">NABD-{Math.abs(selfName.length * 7919 + peer.name.length * 104729) % 99999}</b>
            </p>
          </div>
          <span className="num rounded-lg bg-pine-800 px-3 py-1.5 font-display text-sm font-bold text-pine-100" dir="ltr">
            {phase === "connecting" ? "…" : `${mm}:${ss}`}
          </span>
          <span className="hidden items-center gap-1.5 rounded-lg bg-pine-800/70 px-2.5 py-1.5 text-[10px] font-bold text-pine-200 sm:flex">
            <IcSignal size={13} className="text-pine-300" /> اتصال مستقر
          </span>
          <button onClick={onClose} className="rounded-lg p-2 text-pine-300 transition hover:bg-pine-800 hover:text-white" aria-label="إغلاق">
            <IcPhone size={16} className="rotate-[135deg]" />
          </button>
        </div>

        {/* body */}
        {phase === "connecting" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-5">
            <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-pine-800">
              <IcPulse size={40} className="text-pine-300" />
              <span className="absolute inset-0 animate-ping rounded-full border-2 border-pine-500/50" />
            </span>
            <div className="text-center">
              <p className="font-display text-lg font-bold text-white">جارٍ الاتصال بـ{isDoctor ? "المريض" : "الطبيب"}…</p>
              <p className="mt-1 text-xs text-pine-300/80"><PName name={peer.name} /> · يُرجى السماح بالكاميرا والمايكروفون</p>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:flex-row">
            {/* video area */}
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <div className="min-h-0 flex-1">
                <Tile big name={peer.name} color={peer.color} speaking={peerSpeaking} camOff={false} />
              </div>
              <div className="h-32 shrink-0 lg:h-36">
                <Tile name={selfName} color={selfColor} speaking={selfSpeaking} muted={!mic} camOff={!cam} self />
              </div>
            </div>

            {/* side panel */}
            <div className="flex w-full shrink-0 flex-col gap-3 lg:w-72">
              <div className="flex flex-1 flex-col rounded-2xl border border-pine-800 bg-pine-950/50 p-4">
                <p className="text-[11px] font-bold text-pine-200">
                  {isDoctor ? "ملاحظات المكالمة — تُرفق بسجل الزيارة" : "ملخص المكالمة"}
                </p>
                {isDoctor ? (
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="الشكوى، الفحص الظاهري، التوصيات…"
                    className="field mt-2.5 min-h-0 flex-1 resize-none border-pine-800 bg-pine-900/60 text-pine-50 placeholder:text-pine-300/40 focus:border-pine-500"
                  />
                ) : (
                  <div className="mt-2.5 flex-1 space-y-2 overflow-y-auto text-[11px] leading-5 text-pine-200/80">
                    <p>• تحدّث بوضوح near إضاءة جيدة.</p>
                    <p>• جهّز آخر قياساتك (ضغط/سكر) إن وجدت.</p>
                    <p>• سيوثّق الطبيب الزيارة ويرسل الوصفة لبوابة رسائلك.</p>
                    <p className="flex items-center gap-1.5 pt-2 text-pine-300/70"><IcFingerprint size={13} /> هوية الطرفين موثّقة بجلسة المنصة</p>
                  </div>
                )}
              </div>

              {/* controls */}
              <div className="flex items-center justify-center gap-3 rounded-2xl border border-pine-800 bg-pine-950/50 p-3.5">
                <button onClick={() => setMic((v) => !v)} title="المايكروفون"
                  className={cx("flex h-11 w-11 items-center justify-center rounded-full border transition-all duration-200 hover:scale-105",
                    mic ? "border-pine-700 bg-pine-800 text-pine-100 hover:bg-pine-700" : "border-clay-500/50 bg-clay-500/20 text-clay-500")}>
                  {mic ? <IcMic size={18} /> : <IcMicOff size={18} />}
                </button>
                <button onClick={() => setCam((v) => !v)} title="الكاميرا"
                  className={cx("flex h-11 w-11 items-center justify-center rounded-full border transition-all duration-200 hover:scale-105",
                    cam ? "border-pine-700 bg-pine-800 text-pine-100 hover:bg-pine-700" : "border-clay-500/50 bg-clay-500/20 text-clay-500")}>
                  <IcVideo size={18} className={cam ? "" : "opacity-60"} />
                </button>
                <button onClick={() => onEnd(isDoctor ? notes : "", seconds)} title="إنهاء المكالمة"
                  className="flex h-12 w-16 items-center justify-center rounded-full bg-clay-500 text-white shadow-lg shadow-clay-500/30 transition-all duration-200 hover:scale-105 hover:bg-clay-600">
                  <IcPhone size={20} className="rotate-[135deg]" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* footer strip */}
        <div className="flex items-center justify-between border-t border-pine-800 bg-pine-950/70 px-5 py-2.5 text-[10px] text-pine-300/70">
          <span>نَبض · استشارة عن بُعد — لا تغني عن الطوارئ عند الأعراض الحرجة</span>
          <span className="num hidden sm:block" dir="ltr">E2E · SRTP/DTLS</span>
        </div>
      </div>
    </div>
  );
}
