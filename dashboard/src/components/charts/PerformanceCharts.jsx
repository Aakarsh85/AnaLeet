import React, { useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from "recharts";
import { buildHourlyData, buildEfficiencyData } from "../../lib/dataProcessor.js";
import { useTheme, tooltipStyle } from "../../lib/theme.js";
import { BentoCard, EmptyState, C } from "../UI.jsx";

// ─── Peak Hours ──────────────────────────────────────────────────────────────
export function PeakHoursChart({ problems }) {
  const { chart } = useTheme();
  const data = useMemo(() => buildHourlyData(problems), [problems]);
  const peakHour = data.reduce((best, h) => (h.accepted > best.accepted ? h : best), data[0]);

  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading }}>Peak Performance Hours</h3>
          <p style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Problems started in each hour of the day.</p>
        </div>
        {peakHour.accepted > 0 && (
          <span style={{ fontSize: 11, fontWeight: 700, color: C.blue, background: "rgba(0,112,255,0.1)", padding: "4px 10px", borderRadius: 9999, border: "1px solid rgba(0,112,255,0.2)", whiteSpace: "nowrap" }}>
            Peak: {peakHour.hour}:00
          </span>
        )}
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={data} margin={{ top: 0, right: 0, left: -30, bottom: 0 }}>
          <XAxis dataKey="hour" tick={{ fill: chart.tick, fontSize: 9 }} axisLine={false} tickLine={false}
            tickFormatter={h => h % 6 === 0 ? `${h}:00` : ""} />
          <YAxis tick={{ fill: chart.tick, fontSize: 9 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip
            {...tooltipStyle(chart)}
            formatter={(v, name) => [v, name === "count" ? "Problems" : "Accepted"]}
            labelFormatter={h => `${h}:00 – ${h + 1}:00`}
          />
          <Bar dataKey="count" radius={[3,3,0,0]} maxBarSize={18}>
            {data.map((h, i) => (
              <Cell key={i} fill={h.hour === peakHour.hour && h.accepted > 0 ? C.blue : chart.softBar} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </BentoCard>
  );
}

// ─── Efficiency / Attempts Pie ────────────────────────────────────────────────
const PIE_COLORS = [C.easy, C.blue, C.medium, C.hard];

export function EfficiencyChart({ problems }) {
  const { chart } = useTheme();
  const data = useMemo(() => buildEfficiencyData(problems), [problems]);
  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading }}>Attempts to Success</h3>
      <p style={{ fontSize: 12, color: C.muted, marginTop: 4, marginBottom: 12 }}>Submissions each solved problem took, including earlier days.</p>
      {total === 0 ? (
        <EmptyState icon="donut_large" title="No accepted solutions yet" />
      ) : (
        <>
          <div style={{ position: "relative" }}>
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie data={data} cx="50%" cy="50%" innerRadius={52} outerRadius={78} paddingAngle={3} dataKey="value" stroke="none">
                  {data.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip {...tooltipStyle(chart)} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
              <span style={{ fontSize: 22, fontWeight: 800, color: C.heading }}>{Math.round((data[0].value / total) * 100)}%</span>
              <span style={{ fontSize: 10, color: C.muted, fontWeight: 600 }}>first try</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
            {data.map((d, i) => (
              <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: PIE_COLORS[i % PIE_COLORS.length], flexShrink: 0 }} />
                <span style={{ color: C.text, flex: 1 }}>{d.name}</span>
                <span style={{ color: C.heading, fontWeight: 700 }}>{d.value}</span>
                <span style={{ color: C.muted, width: 38, textAlign: "right" }}>{Math.round((d.value / total) * 100)}%</span>
              </div>
            ))}
          </div>
        </>
      )}
    </BentoCard>
  );
}
