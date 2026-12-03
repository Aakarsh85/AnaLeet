import React, { useMemo, useState } from "react";
import { buildTopicData } from "../../lib/dataProcessor.js";
import { BentoCard, EmptyState, C } from "../UI.jsx";

const VISIBLE = 8;

// Ways to rank topics. `weakest` and `slowest` only consider topics with
// enough data to mean something.
const VIEWS = {
  practiced: {
    label: "Most practiced",
    hint: "Topics you've attempted most (every tracked attempt counts).",
    rank: (a, b) => b.total - a.total || b.successRate - a.successRate,
    include: () => true,
  },
  weakest: {
    label: "Weakest",
    hint: "Lowest share of attempts accepted (topics with 2+ attempts) — good candidates to practise.",
    rank: (a, b) => a.successRate - b.successRate || b.total - a.total,
    include: (t) => t.total >= 2,
  },
  slowest: {
    label: "Slowest",
    hint: "Highest average time to solve.",
    rank: (a, b) => b.avgTime - a.avgTime || b.total - a.total,
    include: (t) => t.accepted > 0,
  },
};

function rateColor(rate) {
  if (rate >= 70) return C.easy;
  if (rate >= 40) return C.medium;
  return C.hard;
}

function TopicRow({ topic, view, maxTotal, maxTime }) {
  const fill =
    view === "practiced" ? (topic.total / maxTotal) * 100
    : view === "weakest" ? topic.successRate
    : (topic.avgTime / maxTime) * 100;
  const color = view === "practiced" ? C.blue : view === "weakest" ? rateColor(topic.successRate) : C.medium;
  const value =
    view === "practiced" ? `${topic.total} attempt${topic.total === 1 ? "" : "s"}`
    : view === "weakest" ? `${topic.successRate}%`
    : `${topic.avgTime}m`;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(120px, 190px) 1fr auto", alignItems: "center", gap: 14, padding: "10px 0", borderBottom: `1px solid ${C.border}` }}>
      <div style={{ minWidth: 0 }}>
        <p title={topic.tag} style={{ fontSize: 13, fontWeight: 600, color: C.heading, textTransform: "capitalize", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {topic.tag}
        </p>
        <p style={{ fontSize: 11, color: C.subtle, marginTop: 2 }}>
          {topic.accepted}/{topic.total} accepted{topic.accepted > 0 ? ` · avg ${topic.avgTime}m` : ""}
        </p>
      </div>
      <div style={{ height: 8, background: C.track, borderRadius: 9999, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${Math.max(2, Math.min(100, fill))}%`, background: color, borderRadius: 9999, transition: "width 0.5s ease" }} />
      </div>
      <span style={{ fontSize: 13, fontWeight: 700, color: C.heading, minWidth: 72, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{value}</span>
    </div>
  );
}

// Topic-wise analysis as a ranked list: readable topic names, one bar per
// topic, the numbers in text, and a choice of how to rank.
export default function TopicChart({ problems }) {
  const [view, setView] = useState("practiced");
  const [showAll, setShowAll] = useState(false);
  const topics = useMemo(() => buildTopicData(problems), [problems]);

  const ranked = useMemo(
    () => topics.filter(VIEWS[view].include).sort(VIEWS[view].rank),
    [topics, view]
  );
  const visible = showAll ? ranked : ranked.slice(0, VISIBLE);
  const maxTotal = Math.max(1, ...topics.map((t) => t.total));
  const maxTime = Math.max(1, ...topics.map((t) => t.avgTime));

  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading }}>Topic-wise Analysis</h3>
        <div role="group" aria-label="Rank topics by" style={{ display: "flex", gap: 4, background: C.container, padding: 3, borderRadius: 8, border: `1px solid ${C.border}` }}>
          {Object.entries(VIEWS).map(([key, v]) => (
            <button key={key} onClick={() => { setView(key); setShowAll(false); }} aria-pressed={view === key}
              style={{ padding: "5px 10px", borderRadius: 6, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600,
                background: view === key ? C.blue : "transparent", color: view === key ? "#fff" : C.muted }}>
              {v.label}
            </button>
          ))}
        </div>
      </div>
      <p style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>{VIEWS[view].hint}</p>

      {topics.length === 0 ? (
        <EmptyState icon="category" title="No topics yet">Solve tagged problems to see your strengths and weak spots.</EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState icon="category">Not enough data for this view yet.</EmptyState>
      ) : (
        <>
          <div>
            {visible.map((t) => <TopicRow key={t.tag} topic={t} view={view} maxTotal={maxTotal} maxTime={maxTime} />)}
          </div>
          {ranked.length > VISIBLE && (
            <button onClick={() => setShowAll(!showAll)}
              style={{ marginTop: 14, background: "transparent", border: "none", color: C.blue, fontSize: 13, fontWeight: 600, cursor: "pointer", padding: 0 }}>
              {showAll ? "Show fewer" : `Show all ${ranked.length} topics`}
            </button>
          )}
        </>
      )}
    </BentoCard>
  );
}
