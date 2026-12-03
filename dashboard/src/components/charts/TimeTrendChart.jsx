import React, { useMemo } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { buildTimeTrendData } from "../../lib/dataProcessor.js";
import { useTheme } from "../../lib/theme.js";
import { BentoCard, EmptyState, C } from "../UI.jsx";

function CustomTooltip({ active, payload, chart }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{ background: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 8, padding: "10px 14px", fontSize: 12 }}>
      <p style={{ color: chart.tooltipText, fontWeight: 700, marginBottom: 4 }}>{d.name}</p>
      <p style={{ color: C.blue }}>Time: {d.time}m</p>
      <p style={{ color: chart.secondary }}>Rolling avg: {d.avg}m</p>
    </div>
  );
}

export default function TimeTrendChart({ problems }) {
  const { chart } = useTheme();
  const data = useMemo(() => buildTimeTrendData(problems), [problems]);

  // Downsample to last 50 for readability
  const display = data.slice(-50);

  return (
    <BentoCard style={{ padding: 24, minHeight: 320, height: "100%", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading }}>Solve Time Trend</h3>
        <div style={{ display: "flex", gap: 16 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: C.muted }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: C.blue }} /> Solve time (m)
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: C.muted }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: chart.secondary }} /> 7-solve average
          </span>
        </div>
      </div>
      {display.length === 0 ? (
        <EmptyState icon="show_chart" title="No accepted solutions yet">Solve a problem and your solve times will show up here.</EmptyState>
      ) : (
        // Fills the card, so it lines up with whatever sits beside it.
        <div style={{ flex: 1, minHeight: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={display} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
              <XAxis dataKey="label" tick={{ fill: chart.tick, fontSize: 10 }} axisLine={false} tickLine={false} interval={Math.floor(display.length / 8)} />
              <YAxis tick={{ fill: chart.tick, fontSize: 10 }} axisLine={false} tickLine={false} unit="m" />
              <Tooltip content={<CustomTooltip chart={chart} />} />
              <Line type="monotone" dataKey="time" stroke={C.blue} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: C.blue }} />
              <Line type="monotone" dataKey="avg" stroke={chart.secondary} strokeWidth={1.5} strokeDasharray="4 2" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </BentoCard>
  );
}
