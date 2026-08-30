/**
 * Nabd — runtime mode manager.
 * "auto" pings the NestJS backend at boot: reachable → real HTTP (live),
 * otherwise falls back to the in-browser simulated database (demo).
 */

export type ModePref = "auto" | "live" | "demo";
export type ActiveMode = "live" | "demo";

const MODE_KEY = "nabd_mode";
const BASE_KEY = "nabd_api_base";
const DEFAULT_BASE =
  ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL as string | undefined) ??
  "http://localhost:3001/api/v1";

export function getModePref(): ModePref {
  const v = localStorage.getItem(MODE_KEY);
  return v === "live" || v === "demo" ? v : "auto";
}

export function setModePref(m: ModePref) {
  localStorage.setItem(MODE_KEY, m);
  cache = null;
}

export function getApiBase(): string {
  return localStorage.getItem(BASE_KEY) || DEFAULT_BASE;
}

export function setApiBase(url: string) {
  localStorage.setItem(BASE_KEY, url.trim().replace(/\/+$/, ""));
  cache = null;
}

/* ---------- resolution ---------- */

let cache: { mode: ActiveMode; at: number } | null = null;
let listeners: Array<(m: ActiveMode) => void> = [];

export function onModeChange(fn: (m: ActiveMode) => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((f) => f !== fn);
  };
}

function setActive(m: ActiveMode) {
  cache = { mode: m, at: Date.now() };
  listeners.forEach((f) => f(m));
}

export async function ping(base = getApiBase()): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = window.setTimeout(() => ctrl.abort(), 1600);
    const r = await fetch(`${base}/health`, { signal: ctrl.signal });
    window.clearTimeout(t);
    if (!r.ok) return false;
    const j = (await r.json()) as { ok?: boolean };
    return j.ok !== false;
  } catch {
    return false;
  }
}

export async function resolveMode(): Promise<ActiveMode> {
  const pref = getModePref();
  if (pref === "demo") {
    if (!cache || cache.mode !== "demo") setActive("demo");
    return "demo";
  }
  if (pref === "live") {
    if (!cache || cache.mode !== "live") setActive("live");
    return "live"; // trust the explicit choice — errors surface in the UI
  }
  if (cache && Date.now() - cache.at < 45_000) return cache.mode;
  const ok = await ping();
  setActive(ok ? "live" : "demo");
  return cache!.mode;
}

export function activeModeSync(): ActiveMode | null {
  return cache?.mode ?? null;
}
