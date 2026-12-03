import React, { useMemo } from "react";
import { parseISO } from "date-fns";
import { buildHeatmapData, buildHeatmapDays } from "../../lib/dataProcessor.js";
import { BentoCard, C } from "../UI.jsx";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DAYS = ["S","M","T","W","T","F","S"];

function cellColor(count) {
  if (count === 0) return C.heat0;
  if (count === 1) return "rgba(0,112,255,0.25)";
  if (count === 2) return "rgba(0,112,255,0.45)";
  if (count === 3) return "rgba(0,112,255,0.7)";
  return C.blue;
}

// Pass either `problems` (the signed-in user's rows) or `countsByDate`
// (YYYY-MM-DD → accepted solves, e.g. from a public profile). `maxWeeks`
// shows only the most recent weeks, for narrow cards.
export default function ActivityHeatmap({ problems, countsByDate, maxWeeks }) {
  const days = useMemo(
    () => (countsByDate ? buildHeatmapDays(countsByDate) : buildHeatmapData(problems ?? [])),
    [problems, countsByDate]
  );

  // Build columns of 7 days each (Sunday–Saturday weeks; days start on a Sunday)
  const weeks = useMemo(() => {
    const out = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return maxWeeks ? out.slice(-maxWeeks) : out;
  }, [days, maxWeeks]);

  // Month labels at the first week of each month. A label needs about three
  // columns, so when two land closer than that (a partial month at the left
  // edge) the earlier one is dropped instead of overlapping the next.
  const monthLabels = useMemo(() => {
    const labels = [];
    let lastMonth = -1;
    weeks.forEach((week, wi) => {
      const m = parseISO(week[0].date).getMonth(); // local date, not UTC midnight
      if (m === lastMonth) return;
      lastMonth = m;
      if (labels.length && wi - labels[labels.length - 1].wi < 3) labels.pop();
      labels.push({ wi, label: MONTHS[m] });
    });
    return new Map(labels.map((l) => [l.wi, l.label]));
  }, [weeks]);

  const total = weeks.reduce((sum, week) => sum + week.reduce((s, d) => s + d.count, 0), 0);
  const period = maxWeeks ? `the last ${Math.max(1, Math.round(maxWeeks / 4.35))} months` : "the last year";

  return (
    <BentoCard style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading, display: "flex", alignItems: "center", gap: 8 }}>
          <span className="material-symbols-outlined" style={{ color: C.blue, fontSize: 20 }}>calendar_today</span>
          Activity Heatmap
        </h3>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: C.muted }}>
          <span>{total} solved in {period}</span>
          <span>Less</span>
          {[0,1,2,3,4].map(i => (
            <div key={i} style={{ width: 10, height: 10, borderRadius: 2, background: cellColor(i) }} />
          ))}
          <span>More</span>
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <div style={{ minWidth: maxWeeks ? undefined : 700 }}>
          {/* Month labels */}
          <div style={{ display: "flex", marginLeft: 24, marginBottom: 4 }}>
            {weeks.map((_, wi) => {
              return (
                <div key={wi} style={{ width: 13, flexShrink: 0, fontSize: 9, color: C.muted, fontWeight: 700, textTransform: "uppercase", whiteSpace: "nowrap" }}>
                  {monthLabels.get(wi) ?? ""}
                </div>
              );
            })}
          </div>

          {/* Grid */}
          <div style={{ display: "flex", gap: 2 }}>
            {/* Day labels */}
            <div style={{ display: "flex", flexDirection: "column", gap: 2, marginRight: 4 }}>
              {DAYS.map((d, i) => (
                <div key={i} style={{ width: 11, height: 11, fontSize: 8, color: C.muted, display: "flex", alignItems: "center", justifyContent: "center" }}>{i % 2 === 1 ? d : ""}</div>
              ))}
            </div>

            {/* Weeks */}
            {weeks.map((week, wi) => (
              <div key={wi} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {week.map((day, di) => (
                  <div
                    key={di}
                    title={`${day.date}: ${day.count} solved`}
                    style={{ width: 11, height: 11, borderRadius: 2, background: cellColor(day.count), cursor: "default", transition: "opacity 0.1s" }}
                    onMouseEnter={e => e.currentTarget.style.opacity = "0.7"}
                    onMouseLeave={e => e.currentTarget.style.opacity = "1"}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </BentoCard>
  );
}
