import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from "react";

// Light / dark theme. The colours themselves are CSS variables in index.html
// (selected by <html data-theme="…">); components use them through the C
// tokens in components/UI.jsx. Charts draw SVG, so they get concrete colour
// values for the current theme from `chart` below.

const STORAGE_KEY = "lf_theme";
const THEMES = ["dark", "light"];

export const CHART_COLORS = {
  dark: {
    grid: "#23232E", tick: "#8c90a1", secondary: "#bec6dd", low: "#424655", mid: "#b0c6ff",
    softBar: "rgba(0,112,255,0.25)", cursor: "rgba(255,255,255,0.03)",
    tooltipBg: "#1c1b1d", tooltipBorder: "#23232E", tooltipText: "#e5e1e4",
  },
  light: {
    grid: "#e3e6ee", tick: "#5d6475", secondary: "#6b7a99", low: "#c3c9d6", mid: "#7fa3f5",
    softBar: "rgba(0,112,255,0.22)", cursor: "rgba(17,20,31,0.04)",
    tooltipBg: "#ffffff", tooltipBorder: "#e3e6ee", tooltipText: "#2a2f3d",
  },
};

const PAGE_COLOR = { dark: "#131315", light: "#f5f6fa" };

/** Props that style a Recharts <Tooltip> for the current theme. */
export function tooltipStyle(chart) {
  return {
    contentStyle: { background: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 8, fontSize: 12, color: chart.tooltipText },
    labelStyle: { color: chart.tooltipText, fontWeight: 700 },
    itemStyle: { color: chart.tooltipText },
    cursor: { fill: chart.cursor },
  };
}

function readInitialTheme() {
  try {
    const fromPage = document.documentElement.getAttribute("data-theme");
    if (THEMES.includes(fromPage)) return fromPage;
  } catch (_) {}
  return "dark";
}

const ThemeContext = createContext({ theme: "dark", setTheme: () => {}, toggleTheme: () => {}, chart: CHART_COLORS.dark });

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PAGE_COLOR[theme]);
    try { localStorage.setItem(STORAGE_KEY, theme); } catch (_) {}
  }, [theme]);

  const setTheme = useCallback((next) => { if (THEMES.includes(next)) setThemeState(next); }, []);
  const toggleTheme = useCallback(() => setThemeState((t) => (t === "dark" ? "light" : "dark")), []);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme, chart: CHART_COLORS[theme] }), [theme, setTheme, toggleTheme]);
  return createElement(ThemeContext.Provider, { value }, children);
}

/** { theme, setTheme, toggleTheme, chart } */
export function useTheme() {
  return useContext(ThemeContext);
}
