// Applies the saved popup theme before the page is drawn, so it never flashes
// the wrong colours. (Extension pages can't run inline scripts.) popup.js keeps
// this localStorage copy in step with the theme saved in chrome.storage.
try {
  const theme = localStorage.getItem("lf_theme");
  if (theme === "light" || theme === "dark" || theme === "system") {
    document.documentElement.setAttribute("data-theme", theme);
  }
} catch (_) {}
