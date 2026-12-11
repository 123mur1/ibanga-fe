"use client";

import { useState } from "react";
import { Icon, Panel } from "@/features/importer-dashboard/kit";

const ITEMS = [
  { key: "tyres", label: "Tyres and wheel nuts", hint: "Pressure, tread, no cuts" },
  { key: "lights", label: "Lights and indicators", hint: "Head, brake, hazard, reflectors" },
  { key: "brakes", label: "Brakes and air pressure", hint: "Service and parking brakes hold" },
  { key: "fluids", label: "Fuel, oil and coolant", hint: "Enough for the first leg" },
  { key: "load", label: "Load secured", hint: "Straps, tarpaulin, seals intact" },
  { key: "documents", label: "Documents on board", hint: "Licence, cargo and customs papers" },
  { key: "safety", label: "Safety kit", hint: "Triangles, extinguisher, first aid" },
  { key: "phone", label: "Phone charged", hint: "So location sharing keeps working" },
] as const;

/**
 * A walk-around check before departure, remembered on this device per trip. It helps the driver,
 * it is not a compliance record (nothing is sent to the server).
 */
export function PreTripChecklist({ bookingId }: { bookingId: string }) {
  const storageKey = `ibanga-pretrip-${bookingId}`;
  const [checked, setChecked] = useState<string[]>(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(storageKey) : null;
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
    } catch {
      return [];
    }
  });
  const toggle = (key: string) => {
    setChecked((current) => {
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* Storage unavailable: the list still works for this visit. */
      }
      return next;
    });
  };
  const done = ITEMS.filter((item) => checked.includes(item.key)).length;
  const complete = done === ITEMS.length;

  return (
    <Panel
      title={complete ? "Ready to roll. Safe journey!" : "Before you set off"}
      subtitle={`${done} of ${ITEMS.length} checks done · saved on this phone`}
      action={done ? <button type="button" onClick={() => { setChecked([]); try { window.localStorage.removeItem(storageKey); } catch { /* ignore */ } }} className="text-sm font-semibold text-muted hover:text-navy">Reset</button> : undefined}
    >
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-background" role="progressbar" aria-valuemin={0} aria-valuemax={ITEMS.length} aria-valuenow={done} aria-label={`${done} of ${ITEMS.length} checks done`}>
        <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${complete ? "bg-good" : "bg-linear-to-r from-brand to-accent"}`} style={{ width: `${(done / ITEMS.length) * 100}%` }} />
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {ITEMS.map((item) => {
          const on = checked.includes(item.key);
          return (
            <li key={item.key}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(item.key)}
                className={`flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${on ? "border-good/30 bg-good-soft/60" : "border-line bg-card hover:border-brand/30"}`}
              >
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition ${on ? "bg-good text-white" : "border-2 border-line text-transparent"}`}>
                  <Icon name="check" className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-navy">{item.label}</span>
                  <span className="block text-xs text-muted">{item.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
