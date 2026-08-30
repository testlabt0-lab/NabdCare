import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type ButtonHTMLAttributes, type ReactNode,
} from "react";
import { useAuth } from "../context/AuthContext";
import { cx, initials, maskName, uid } from "../lib/utils";
import { APPT_STATUS_META, type ApptStatus } from "../lib/types";
import { IcAlert, IcCheckCircle, IcInfo, IcX } from "./icons";

/* ================= toasts ================= */

type ToastKind = "success" | "error" | "info";
interface Toast { id: string; kind: ToastKind; text: string }

const ToastCtx = createContext<{ push: (kind: ToastKind, text: string) => void } | null>(null);

export function useToast() {
  const v = useContext(ToastCtx);
  if (!v) throw new Error("useToast خارج المزود");
  return v;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: ToastKind, text: string) => {
    const id = uid("t");
    setToasts((ts) => [...ts.slice(-3), { id, kind, text }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 3800);
  }, []);

  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 start-5 z-[90] flex w-[min(92vw,360px)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cx(
              "anim-scale pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm font-medium shadow-lg backdrop-blur",
              t.kind === "success" && "border-pine-200 bg-pine-50/95 text-pine-700",
              t.kind === "error" && "border-clay-500/30 bg-clay-50/95 text-clay-700",
              t.kind === "info" && "border-sea-500/25 bg-sea-50/95 text-sea-700"
            )}
          >
            <span className="mt-0.5 shrink-0">
              {t.kind === "success" ? <IcCheckCircle size={17} /> : t.kind === "error" ? <IcAlert size={17} /> : <IcInfo size={17} />}
            </span>
            <span className="leading-6">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ================= modal ================= */

export function Modal({ title, subtitle, onClose, children, wide }: {
  title: string; subtitle?: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center sm:p-6">
      <div className="anim-fade absolute inset-0 bg-pine-950/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cx("anim-scale relative max-h-[92vh] w-full overflow-y-auto rounded-xl border border-line bg-white shadow-2xl", wide ? "max-w-2xl" : "max-w-lg")}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-white/95 px-5 py-4 backdrop-blur">
          <div>
            <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-ink/50">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-ink/45 transition hover:bg-mist hover:text-ink" aria-label="إغلاق">
            <IcX size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

/* ================= buttons ================= */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline" | "ghost" | "danger" | "dark" | "soft";
  loading?: boolean;
};

export function Btn({ variant = "primary", loading, className, children, disabled, ...rest }: BtnProps) {
  return (
    <button
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        variant === "primary" && "bg-pine-600 text-white shadow-sm shadow-pine-600/30 hover:bg-pine-700",
        variant === "dark" && "bg-pine-900 text-pine-100 hover:bg-pine-800",
        variant === "outline" && "border border-line bg-white text-ink hover:border-pine-300 hover:bg-pine-50",
        variant === "ghost" && "text-ink/65 hover:bg-ink/5 hover:text-ink",
        variant === "soft" && "bg-pine-100 text-pine-700 hover:bg-pine-200/70",
        variant === "danger" && "bg-clay-500 text-white hover:bg-clay-600",
        className
      )}
      {...rest}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}

/* ================= badges & chips ================= */

export function StatusBadge({ status }: { status: ApptStatus }) {
  const m = APPT_STATUS_META[status];
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", m.cls)}>
      <span className={cx("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
}

export function Tag({ children, tone = "pine" }: { children: ReactNode; tone?: "pine" | "clay" | "honey" | "sea" | "mist" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold",
        tone === "pine" && "bg-pine-100 text-pine-700",
        tone === "clay" && "bg-clay-50 text-clay-700",
        tone === "honey" && "bg-honey-50 text-honey-700",
        tone === "sea" && "bg-sea-50 text-sea-700",
        tone === "mist" && "bg-mist text-ink/60"
      )}
    >
      {children}
    </span>
  );
}

/* ================= avatar & privacy-aware name ================= */

export function Avatar({ name, color, size = 40, className }: { name: string; color: string; size?: number; className?: string }) {
  return (
    <span
      className={cx("flex shrink-0 items-center justify-center rounded-full font-display font-semibold text-white select-none", className)}
      style={{ width: size, height: size, backgroundColor: color, fontSize: size * 0.32 }}
    >
      {initials(name)}
    </span>
  );
}

/** renders a person name, masked when privacy mode is on */
export function PName({ name, className }: { name: string; className?: string }) {
  const { privacy } = useAuth();
  return <span className={cx(className, privacy && "privacy-blur")}>{privacy ? maskName(name) : name}</span>;
}

/* ================= stat card ================= */

export function useCountUp(target: number, dur = 900): number {
  const [v, setV] = useState(0);
  const ref = useRef<number>(0);
  useEffect(() => {
    const from = ref.current;
    const t0 = performance.now();
    let raf: number;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setV(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else ref.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return v;
}

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <div className={cx("reveal", className)} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/* ================= empty / skeleton ================= */

export function Empty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-mist text-ink/35">{icon}</span>
      <p className="mt-1 font-display text-base font-bold text-ink/75">{title}</p>
      {hint && <p className="max-w-xs text-xs leading-5 text-ink/45">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ n = 4 }: { n?: number }) {
  return (
    <div className="space-y-2.5 p-4">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-lg bg-ink/[0.06]" style={{ animationDelay: `${i * 120}ms` }} />
      ))}
    </div>
  );
}

export function Spinner({ label = "جارٍ التحميل…" }: { label?: string }) {
  return (
    <div className="flex h-full min-h-[40vh] flex-col items-center justify-center gap-3">
      <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-pine-200 border-t-pine-600" />
      <p className="text-sm text-ink/50">{label}</p>
    </div>
  );
}

/* ================= toggle ================= */

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200",
        on ? "bg-pine-600" : "bg-ink/15"
      )}
    >
      <span
        className={cx(
          "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200",
          on ? "start-[22px]" : "start-0.5"
        )}
      />
    </button>
  );
}
