import React from "react";
import { BentoCard, C } from "../UI.jsx";

// Share of solved problems by difficulty. `data` comes from
// difficultyBreakdown() / buildDifficultyData() in dataProcessor.js.
export default function DifficultyBars({ data, title = "Distribution" }) {
  const totalSolved = data.reduce((s, d) => s + d.count, 0);

  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading, marginBottom: 24 }}>{title}</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {data.map((d) => {
          const pct = totalSolved ? Math.round((d.count / totalSolved) * 100) : 0;
          return (
            <div key={d.name}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted }}>{d.name}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: C.heading }}>
                  {d.count} <span style={{ fontSize: 11, fontWeight: 500, color: C.muted }}>({pct}%)</span>
                </span>
              </div>
              <div style={{ height: 6, background: C.track, borderRadius: 9999, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${pct}%`, background: d.color, borderRadius: 9999, boxShadow: `0 0 8px ${d.color}60`, transition: "width 0.6s ease" }} />
              </div>
            </div>
          );
        })}
      </div>
    </BentoCard>
  );
}
