import { useMemo, useRef, useState } from "react";
import { cx, fmtDate } from "../lib/utils";

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  values: (number | undefined)[];
}

interface Props {
  labels: string[]; // ISO dates, ascending
  series: ChartSeries[];
  band?: { lo: number; hi: number; label: string };
  unit: string;
  height?: number;
  flagged?: boolean[]; // marks danger points on the first series
}

const W = 640;
const H = 220;
const PL = 38;
const PR = 14;
const PT = 16;
const PB = 30;

function buildPath(values: (number | undefined)[], x: (i: number) => number, y: (v: number) => number): string {
  let d = "";
  let pen = false;
  values.forEach((v, i) => {
    if (v === undefined) { pen = false; return; }
    d += `${pen ? " L" : " M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    pen = true;
  });
  return d.trim();
}

export default function VitalsChart({ labels, series, band, unit, height = 220, flagged }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const n = labels.length;
  const { y, yTicks, vmin, vmax } = useMemo(() => {
    const vals: number[] = [];
    series.forEach((s) => s.values.forEach((v) => v !== undefined && vals.push(v)));
    if (band) { vals.push(band.lo, band.hi); }
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = Math.max(4, (hi - lo) * 0.12);
    const mn = lo - pad, mx = hi + pad;
    const yy = (v: number) => PT + (H - PT - PB) * (1 - (v - mn) / (mx - mn));
    const ticks = Array.from({ length: 4 }, (_, i) => mn + ((mx - mn) * (i + 0.5)) / 4);
    return { y: yy, yTicks: ticks, vmin: mn, vmax: mx };
  }, [series, band]);

  const x = (i: number) => PL + (n <= 1 ? (W - PL - PR) / 2 : (i / (n - 1)) * (W - PL - PR));

  if (n < 2) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-line bg-mist/40 text-xs text-ink/40">
        يلزم قياسان على الأقل لرسم الاتجاه
      </div>
    );
  }

  const onMove = (e: React.MouseEvent) => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const idx = Math.round(((px - PL) / (W - PL - PR)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, idx)));
  };

  const hIdx = hover;
  const hoverRight = hIdx !== null && hIdx > n / 2;

  return (
    <div ref={wrapRef} className="relative select-none" style={{ height }} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" onMouseMove={onMove}>
        {/* normal band */}
        {band && (
          <>
            <rect x={PL} y={y(band.hi)} width={W - PL - PR} height={Math.max(0, y(band.lo) - y(band.hi))} fill="#177a5b" opacity="0.07" rx="4" />
            <line x1={PL} x2={W - PR} y1={y(band.hi)} y2={y(band.hi)} stroke="#177a5b" strokeOpacity="0.25" strokeDasharray="4 4" />
            <line x1={PL} x2={W - PR} y1={y(band.lo)} y2={y(band.lo)} stroke="#177a5b" strokeOpacity="0.25" strokeDasharray="4 4" />
            <text x={W - PR - 4} y={y(band.hi) - 5} textAnchor="end" fontSize="10" fill="#177a5b" opacity="0.75" fontFamily="inherit">{band.label}</text>
          </>
        )}

        {/* grid + axis */}
        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} stroke="#13251e" strokeOpacity="0.06" />
            <text x={PL - 7} y={y(t) + 3.5} textAnchor="end" fontSize="10.5" fill="#13251e" opacity="0.4" className="num">{Math.round(t)}</text>
          </g>
        ))}

        {/* series */}
        {series.map((s, si) => {
          const d = buildPath(s.values, x, y);
          if (!d) return null;
          return (
            <g key={s.key}>
              {si === 0 && (
                <path d={d + ` L${x(n - 1).toFixed(1)} ${H - PB} L${x(0).toFixed(1)} ${H - PB} Z`} fill={s.color} opacity="0.07" />
              )}
              <path d={d} fill="none" stroke={s.color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
                pathLength={1000} className="draw-line" style={{ animationDelay: `${si * 180}ms` }} />
            </g>
          );
        })}

        {/* points + flags */}
        {series.map((s, si) =>
          s.values.map((v, i) => {
            if (v === undefined) return null;
            const isFlag = si === 0 && flagged?.[i];
            return (
              <g key={s.key + i}>
                {isFlag && <circle cx={x(i)} cy={y(v)} r="8" fill="#e05b45" opacity="0.18" />}
                <circle cx={x(i)} cy={y(v)} r={hIdx === i ? 4.5 : 3} fill={isFlag ? "#e05b45" : "#fff"}
                  stroke={isFlag ? "#c74a36" : s.color} strokeWidth="2" className="transition-all duration-150" />
              </g>
            );
          })
        )}

        {/* hover guide */}
        {hIdx !== null && (
          <line x1={x(hIdx)} x2={x(hIdx)} y1={PT} y2={H - PB} stroke="#14654c" strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="3 3" />
        )}

        {/* x labels */}
        {[0, Math.floor((n - 1) / 2), n - 1].map((i) => (
          <text key={i} x={x(i)} y={H - 9} textAnchor="middle" fontSize="10.5" fill="#13251e" opacity="0.45" className="num">
            {fmtDate(labels[i])}
          </text>
        ))}
      </svg>

      {/* tooltip */}
      {hIdx !== null && (
        <div
          className="anim-fade pointer-events-none absolute top-1 z-10 min-w-36 rounded-xl border border-line bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur"
          style={{ left: `${(x(hIdx) / W) * 100}%`, transform: hoverRight ? "translateX(calc(-100% - 10px))" : "translateX(10px)" }}
        >
          <p className="num mb-1.5 text-[10px] font-bold text-ink/45">{fmtDate(labels[hIdx])}</p>
          {series.map((s) => (
            s.values[hIdx] !== undefined && (
              <p key={s.key} className="flex items-center gap-2 py-0.5 text-[11px] font-semibold text-ink/80">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.label}
                <span className="num ms-auto font-bold" style={{ color: s.color }}>{s.values[hIdx]} <span className="font-normal text-ink/40">{unit}</span></span>
              </p>
            )
          ))}
          {flagged?.[hIdx] && <p className="mt-1 rounded-md bg-clay-50 px-2 py-1 text-[10px] font-bold text-clay-600">خارج النطاق الآمن</p>}
        </div>
      )}

      {/* legend */}
      <div className="absolute -top-1 start-0 flex gap-3">
        {series.map((s) => (
          <span key={s.key} className={cx("flex items-center gap-1.5 text-[10px] font-bold text-ink/55")}>
            <span className="h-1.5 w-4 rounded-full" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export { };
