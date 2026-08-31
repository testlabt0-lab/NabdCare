/**
 * Nabd — active branch context.
 * `null` means "كل الفروع" (all branches). Persisted per device, broadcast to
 * subscribers so every filtered view re-renders instantly on switch.
 */
import { useSyncExternalStore } from "react";

const KEY = "nabd_branch_v1";
let listeners: Array<() => void> = [];

export function getActiveBranch(): string | null {
  const v = localStorage.getItem(KEY);
  return v && v !== "all" ? v : null;
}

export function setActiveBranch(id: string | null) {
  localStorage.setItem(KEY, id ?? "all");
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.push(cb);
  return () => {
    listeners = listeners.filter((f) => f !== cb);
  };
}

export function useActiveBranch(): string | null {
  return useSyncExternalStore(subscribe, getActiveBranch, () => null);
}
