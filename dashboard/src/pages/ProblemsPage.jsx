import React, { useState, useEffect, useMemo } from "react";
import { format, parseISO } from "date-fns";
import { useAuth } from "../App.jsx";
import { useProblems } from "../lib/useProblems.js";
import {
  generateInsights, buildTopicData, effectiveStatus, problemTitle, problemUrl, problemsToCsv,
} from "../lib/dataProcessor.js";
import { fetchBookmarks, addBookmark, removeBookmark } from "../lib/bookmarks.js";
import {
  BentoCard, DiffBadge, InsightCard, StatusBadge, ErrorBanner, PageHeader, C, LoadingSpinner, fieldStyle, usePageTitle,
} from "../components/UI.jsx";

const PAGE_SIZE = 15;

// Sortable columns: value to sort by, and the default direction
const SORTS = {
  name: { label: "Problem Name", value: (p) => problemTitle(p).toLowerCase(), dir: "asc" },
  date: { label: "Date", value: (p) => p.started_at ?? "", dir: "desc" },
  time: { label: "Time Taken", value: (p) => p.time_taken ?? 0, dir: "desc" },
  attempts: { label: "Attempts", value: (p) => p.attempts ?? 0, dir: "desc" },
};

function downloadCsv(rows) {
  const blob = new Blob([problemsToCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `leetflow-problems-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function SortHeader({ id, sort, onSort, align }) {
  const active = sort.key === id;
  return (
    <th style={{ padding: 0, textAlign: align ?? "left" }} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button onClick={() => onSort(id)}
        style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "14px 16px", background: "transparent", border: "none", cursor: "pointer",
          fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap", color: active ? C.blue : C.subtle }}>
        {SORTS[id].label}
        <span className="material-symbols-outlined" style={{ fontSize: 14, opacity: active ? 1 : 0.35 }}>
          {active && sort.dir === "asc" ? "arrow_upward" : "arrow_downward"}
        </span>
      </button>
    </th>
  );
}

function PlainHeader({ children }) {
  return <th style={{ padding: "14px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.subtle, whiteSpace: "nowrap" }}>{children}</th>;
}

export default function ProblemsPage() {
  usePageTitle("Problems");
  const { user } = useAuth();
  const { problems, loading, error, refetch } = useProblems();
  const [bookmarks, setBookmarks] = useState(() => new Set());
  const [bookmarkError, setBookmarkError] = useState(null);
  const [search, setSearch] = useState("");
  const [diffFilter, setDiffFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [sort, setSort] = useState({ key: "date", dir: "desc" });
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!user) return;
    fetchBookmarks(user.id)
      .then((rows) => setBookmarks(new Set(rows.map((b) => b.problem_name))))
      .catch((e) => setBookmarkError(e.message));
  }, [user]);

  async function toggleBookmark(p) {
    const name = p.problem_name;
    const wasBookmarked = bookmarks.has(name);
    const next = new Set(bookmarks);
    if (wasBookmarked) next.delete(name); else next.add(name);
    setBookmarks(next); // optimistic
    try {
      if (wasBookmarked) await removeBookmark({ userId: user.id, problemName: name });
      else await addBookmark({ userId: user.id, problemName: name, difficulty: p.difficulty, tags: p.tags || [] });
      setBookmarkError(null);
    } catch (e) {
      setBookmarks(bookmarks); // revert
      setBookmarkError(e.message);
    }
  }

  function onSort(key) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: SORTS[key].dir }));
    setPage(0);
  }

  // All tags, most used first
  const topicData = useMemo(() => buildTopicData(problems), [problems]);
  const allTags = topicData.map((t) => t.tag);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rows = problems.filter(p => {
      if (term && !problemTitle(p).toLowerCase().includes(term) && !p.problem_name?.includes(term)) return false;
      if (diffFilter !== "all" && p.difficulty?.toLowerCase() !== diffFilter) return false;
      if (tagFilter && !(p.tags || []).includes(tagFilter)) return false;
      if (statusFilter !== "all" && effectiveStatus(p) !== statusFilter) return false;
      if (bookmarkedOnly && !bookmarks.has(p.problem_name)) return false;
      return true;
    });
    const { value } = SORTS[sort.key];
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = value(a), vb = value(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * factor;
    });
  }, [problems, search, diffFilter, tagFilter, statusFilter, bookmarkedOnly, bookmarks, sort]);

  const filtersActive = search || diffFilter !== "all" || tagFilter || statusFilter !== "all" || bookmarkedOnly;
  function clearFilters() {
    setSearch(""); setDiffFilter("all"); setTagFilter(""); setStatusFilter("all"); setBookmarkedOnly(false); setPage(0);
  }

  const insights = useMemo(() => generateInsights(problems), [problems]);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  if (loading) return <LoadingSpinner />;

  const selectStyle = { ...fieldStyle, width: "auto", padding: "8px 12px", fontSize: 13, color: C.text, cursor: "pointer" };
  const pageButton = (disabled) => ({ padding: "4px 8px", background: C.containerHigh, border: "none", borderRadius: 4, color: disabled ? C.borderStrong : C.text, cursor: disabled ? "not-allowed" : "pointer", display: "flex" });

  return (
    <div style={{ maxWidth: 1440, margin: "0 auto" }}>
      <PageHeader
        title="Problem History"
        subtitle={<><span style={{ color: C.blue, fontWeight: 700 }}>{problems.filter(p => p.status === "accepted").length}</span> accepted of {problems.length} tracked (one row per problem per day)</>}>
        <button
          onClick={() => downloadCsv(filtered)}
          disabled={filtered.length === 0}
          title="Download the rows matching the current filters"
          style={{ padding: "8px 16px", background: C.elevated, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 13, fontWeight: 600, cursor: filtered.length ? "pointer" : "not-allowed", display: "flex", alignItems: "center", gap: 8, opacity: filtered.length ? 1 : 0.5 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
          Export CSV
        </button>
      </PageHeader>

      <ErrorBanner message={error} onRetry={refetch} />
      {bookmarkError && <ErrorBanner message={`Bookmarks: ${bookmarkError}`} />}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 24 }}>
        {/* Left: Filters + Table */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>

          {/* Filter bar */}
          <BentoCard style={{ padding: 16, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 200, position: "relative" }}>
              <span className="material-symbols-outlined" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: C.subtle, fontSize: 16 }}>search</span>
              <input
                value={search} onChange={e => { setSearch(e.target.value); setPage(0); }}
                placeholder="Search problems…" aria-label="Search problems"
                style={{ ...fieldStyle, padding: "8px 12px 8px 36px", fontSize: 13 }}
              />
            </div>

            <select value={diffFilter} onChange={e => { setDiffFilter(e.target.value); setPage(0); }} aria-label="Difficulty" style={selectStyle}>
              <option value="all">All difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>

            <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }} aria-label="Status" style={selectStyle}>
              <option value="all">All statuses</option>
              <option value="accepted">Accepted</option>
              <option value="in_progress">In progress</option>
              <option value="failed">Failed</option>
            </select>

            <select value={tagFilter} onChange={e => { setTagFilter(e.target.value); setPage(0); }} aria-label="Topic" style={{ ...selectStyle, maxWidth: 200 }}>
              <option value="">All topics</option>
              {allTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
            </select>

            <button onClick={() => { setBookmarkedOnly(!bookmarkedOnly); setPage(0); }} aria-pressed={bookmarkedOnly}
              style={{ padding: "7px 12px", borderRadius: 9999, fontSize: 12, fontWeight: 700, cursor: "pointer", border: "1px solid", display: "flex", alignItems: "center", gap: 4,
                background: bookmarkedOnly ? "rgba(0,112,255,0.15)" : C.container, color: bookmarkedOnly ? C.blue : C.muted, borderColor: bookmarkedOnly ? "rgba(0,112,255,0.35)" : C.border }}>
              <span className="material-symbols-outlined" style={{ fontSize: 14, fontVariationSettings: "'FILL' 1" }}>bookmark</span>
              Bookmarked
            </button>

            {filtersActive && (
              <button onClick={clearFilters} style={{ background: "transparent", border: "none", color: C.blue, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                Clear filters
              </button>
            )}
          </BentoCard>

          {/* Table */}
          <BentoCard style={{ overflow: "hidden" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 680 }}>
                <thead>
                  <tr style={{ background: C.rowHead, borderBottom: `1px solid ${C.border}` }}>
                    <SortHeader id="name" sort={sort} onSort={onSort} />
                    <PlainHeader>Difficulty</PlainHeader>
                    <SortHeader id="date" sort={sort} onSort={onSort} />
                    <SortHeader id="time" sort={sort} onSort={onSort} />
                    <SortHeader id="attempts" sort={sort} onSort={onSort} />
                    <PlainHeader>Status</PlainHeader>
                    <th aria-label="Bookmark" />
                  </tr>
                </thead>
                <tbody>
                  {paginated.length === 0 && (
                    <tr><td colSpan={7} style={{ textAlign: "center", padding: 40, color: C.muted, fontSize: 13 }}>
                      {problems.length === 0 ? "No problems tracked yet — solve something on LeetCode with the extension installed." : "No problems match your filters."}
                    </td></tr>
                  )}
                  {paginated.map((p) => {
                    const mins = Math.floor((p.time_taken || 0) / 60);
                    const secs = ((p.time_taken || 0) % 60).toString().padStart(2, "0");
                    const isBookmarked = bookmarks.has(p.problem_name);
                    return (
                      <tr key={p.id} style={{ borderBottom: `1px solid ${C.border}`, transition: "background 0.1s" }}
                        onMouseEnter={e => e.currentTarget.style.background = "var(--row-hover)"}
                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                        <td style={{ padding: "12px 16px", minWidth: 220 }}>
                          <a href={problemUrl(p)} target="_blank" rel="noreferrer" style={{ fontSize: 14, fontWeight: 500, color: C.heading, textDecoration: "none" }}
                            onMouseEnter={e => e.currentTarget.style.color = C.blue}
                            onMouseLeave={e => e.currentTarget.style.color = "var(--heading)"}>
                            {problemTitle(p)}
                          </a>
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 6 }}>
                            {(p.tags || []).slice(0, 3).map(tag => (
                              <span key={tag} style={{ fontSize: 10, color: C.muted, background: C.containerHigh, padding: "2px 6px", borderRadius: 4, whiteSpace: "nowrap" }}>{tag}</span>
                            ))}
                            {(p.tags || []).length > 3 && <span title={p.tags.slice(3).join(", ")} style={{ fontSize: 10, color: C.subtle }}>+{p.tags.length - 3}</span>}
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px" }}><DiffBadge diff={p.difficulty} /></td>
                        <td style={{ padding: "14px 16px", fontSize: 12, color: C.muted, whiteSpace: "nowrap" }}>
                          {p.started_at ? format(parseISO(p.started_at), "MMM d, yyyy") : "—"}
                        </td>
                        <td style={{ padding: "14px 16px", fontFamily: "monospace", fontSize: 12, color: C.muted }}>{mins}m {secs}s</td>
                        <td style={{ padding: "14px 16px", fontSize: 13, color: C.muted, textAlign: "center" }}>{p.attempts ?? 0}</td>
                        <td style={{ padding: "14px 16px" }}>
                          <StatusBadge status={effectiveStatus(p)} />
                        </td>
                        <td style={{ padding: "14px 8px" }}>
                          <button onClick={() => toggleBookmark(p)} title={isBookmarked ? "Remove bookmark" : "Bookmark for retry"}
                            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark for retry"} aria-pressed={isBookmarked}
                            style={{ background: "transparent", border: "none", cursor: "pointer", color: isBookmarked ? C.medium : C.borderStrong, display: "flex" }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 18, fontVariationSettings: isBookmarked ? "'FILL' 1" : "'FILL' 0" }}>bookmark</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div style={{ padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", background: C.rowFoot, borderTop: `1px solid ${C.border}` }}>
              <span style={{ fontSize: 12, color: C.subtle }}>
                {filtered.length ? `Showing ${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + paginated.length} of ${filtered.length}` : "No results"}
              </span>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0} aria-label="Previous page" style={pageButton(page === 0)}>
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>chevron_left</span>
                </button>
                <span style={{ fontSize: 12, color: C.muted, padding: "0 4px" }}>{page + 1} / {Math.max(1, totalPages)}</span>
                <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1} aria-label="Next page" style={pageButton(page >= totalPages - 1)}>
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>chevron_right</span>
                </button>
              </div>
            </div>
          </BentoCard>
        </div>

        {/* Right: Insights + Topic Mastery */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <BentoCard style={{ padding: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
              <span className="material-symbols-outlined" style={{ color: C.blue, fontVariationSettings: "'FILL' 1" }}>insights</span>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: C.heading }}>Smart Insights</h3>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {insights.map((ins, i) => <InsightCard key={i} insight={ins} />)}
            </div>
          </BentoCard>

          <BentoCard style={{ padding: 24, flex: 1 }}>
            <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.subtle, marginBottom: 20 }}>Topic Mastery</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {topicData.slice(0, 6).map((t) => (
                <button key={t.tag} onClick={() => { setTagFilter(tagFilter === t.tag ? "" : t.tag); setPage(0); }} title={`Show only ${t.tag} problems`}
                  style={{ background: "transparent", border: "none", padding: 0, textAlign: "left", cursor: "pointer" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                    <span style={{ color: tagFilter === t.tag ? C.blue : C.text, textTransform: "capitalize", fontWeight: tagFilter === t.tag ? 700 : 400 }}>{t.tag}</span>
                    <span style={{ color: C.blue, fontWeight: 700 }}>{t.successRate}%</span>
                  </div>
                  <div style={{ height: 4, background: C.track, borderRadius: 9999, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${t.successRate}%`, background: C.blue, transition: "width 0.6s ease" }} />
                  </div>
                </button>
              ))}
              {topicData.length === 0 && <p style={{ color: C.muted, fontSize: 13 }}>Solve tagged problems to see mastery.</p>}
            </div>
          </BentoCard>
        </div>
      </div>
    </div>
  );
}
