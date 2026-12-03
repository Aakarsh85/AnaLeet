import React from "react";
import { C } from "./UI.jsx";

const PRESETS = [
  { label: "7d", days: 7 },
  { label: "30d", days: 30 },
  { label: "90d", days: 90 },
  { label: "All", days: 0 },
];

export default function DateRangeFilter({ active, onChange }) {
  return (
    <div role="group" aria-label="Date range" style={{ display: "flex", gap: 4, background: C.container, padding: 4, borderRadius: 8, border: `1px solid ${C.border}` }}>
      {PRESETS.map(({ label, days }) => (
        <button
          key={label}
          onClick={() => onChange(days)}
          aria-pressed={active === days}
          style={{
            padding: "6px 14px", borderRadius: 6, fontSize: 12, fontWeight: 600,
            cursor: "pointer", border: "none", transition: "all 0.15s",
            background: active === days ? C.blue : "transparent",
            color: active === days ? "#fff" : C.muted,
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
