"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const EVENT = "subscriber-columns";
// Used if the browser blocks storage, so the choice still works for this visit.
const memory = new Map<string, string>();

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? "[]";
  } catch {
    return memory.get(key) ?? "[]";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Which custom fields show as columns, remembered per workspace in this browser. */
export function useVisibleColumns(workspaceId: string) {
  const key = `subscriber-columns:${workspaceId}`;
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "[]");
  const selected = useMemo<string[]>(() => {
    try {
      const value = JSON.parse(raw);
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }, [raw]);

  const toggle = useCallback(
    (column: string) => {
      const next = selected.includes(column) ? selected.filter((c) => c !== column) : [...selected, column];
      const value = JSON.stringify(next);
      memory.set(key, value);
      try {
        localStorage.setItem(key, value);
      } catch {}
      window.dispatchEvent(new Event(EVENT));
    },
    [key, selected]
  );

  return [selected, toggle] as const;
}
