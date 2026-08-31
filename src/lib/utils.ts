export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function delay(ms = 350): Promise<void> {
  return new Promise((r) => setTimeout(r, ms + Math.random() * 150));
}

/** demo-grade one-way hash (djb2) — never store plaintext */
export function hash(str: string): string {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return "h" + (h >>> 0).toString(36) + "_" + str.length.toString(36);
}

/* ---------- dates ---------- */

const pad = (n: number) => String(n).padStart(2, "0");

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): string {
  return isoDate(new Date());
}

export function addDaysISO(days: number, from?: string): string {
  const base = from ? new Date(from + "T12:00:00") : new Date();
  base.setDate(base.getDate() + days);
  return isoDate(base);
}

function toDate(iso: string): Date {
  return new Date(iso.includes("T") ? iso : iso + "T12:00:00");
}

const AR = "ar-u-nu-latn";

export function fmtDate(iso: string): string {
  return new Intl.DateTimeFormat(AR, { day: "numeric", month: "long" }).format(toDate(iso));
}

export function fmtDateFull(iso: string): string {
  return new Intl.DateTimeFormat(AR, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(toDate(iso));
}

export function fmtDateShort(iso: string): string {
  return new Intl.DateTimeFormat(AR, { day: "2-digit", month: "2-digit", year: "2-digit" }).format(toDate(iso));
}

export function fmtClock(isoDateTime: string): string {
  return new Intl.DateTimeFormat(AR, { hour: "numeric", minute: "2-digit" }).format(new Date(isoDateTime));
}

export function timeAgo(isoDateTime: string): string {
  const diff = Date.now() - new Date(isoDateTime).getTime();
  const mins = Math.round(diff / 60000);
  const rtf = new Intl.RelativeTimeFormat(AR, { numeric: "auto" });
  if (mins < 1) return "الآن";
  if (mins < 60) return rtf.format(-mins, "minute");
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return rtf.format(-hrs, "hour");
  const days = Math.round(hrs / 24);
  if (days < 30) return rtf.format(-days, "day");
  return fmtDate(isoDateTime.slice(0, 10));
}

export function dayName(iso: string): string {
  return new Intl.DateTimeFormat(AR, { weekday: "long" }).format(toDate(iso));
}

export function monthTitle(iso: string): string {
  return new Intl.DateTimeFormat(AR, { month: "long", year: "numeric" }).format(toDate(iso));
}

/** Saturday-first week start (common in Gulf clinics) */
export function weekStart(d: Date): Date {
  const x = new Date(d);
  const diff = (x.getDay() - 6 + 7) % 7;
  x.setDate(x.getDate() - diff);
  return x;
}

export function weekDays(startISO: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysISO(i, startISO));
}

/* ---------- people ---------- */

export function ageOf(birthISO: string): number {
  const b = toDate(birthISO);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? "") + (parts.length > 1 ? " " + parts[parts.length - 1][0] : "");
}

/** privacy mode: mask everything but first initial + family name */
export function maskName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name[0] + "···";
  return `${parts[0][0]}. ${parts[parts.length - 1]}`;
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "صباح الخير";
  if (h < 17) return "مساء النور";
  return "مساء الخير";
}

export const AVATAR_COLORS = ["#14654c", "#2f7fa3", "#b3652e", "#7a4fa3", "#a83c5b", "#3d7a8c", "#8a6d1f", "#4f6d3a"];

/* ---------- WebAuthn helpers ---------- */

export function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(s: string): Uint8Array {
  const b = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function download(filename: string, content: string, type = "application/json") {
  const blob = new Blob([content], { type: type + ";charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
