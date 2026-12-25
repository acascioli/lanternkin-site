// Runs before the page is drawn, so that the right colours are there from the start.
// ?theme=light, dark or eye wins: other pages can link to a theme.
(() => {
  "use strict";
  const ids = ["light", "dark", "eye"], key = "lanternkin-theme", root = document.documentElement;
  const known = (id) => (ids.includes(id) ? id : null);
  const saved = () => { try { return known(localStorage.getItem(key)); } catch { return null; } };
  const isDark = matchMedia("(prefers-color-scheme: dark)");
  const system = () => (isDark.matches ? "dark" : "light");
  let chosen = known(new URLSearchParams(location.search).get("theme")) ?? saved();

  function show() {
    root.dataset.theme = chosen ?? system();
    const ground = document.querySelector('meta[name="theme-color"]');
    if (ground && document.body) ground.content = getComputedStyle(root).getPropertyValue("--land").trim();
    for (const option of document.querySelectorAll('input[name="theme"]')) option.checked = option.value === root.dataset.theme;
    document.dispatchEvent(new CustomEvent("themechange"));
  }

  root.classList.add("js");
  show();
  isDark.addEventListener("change", show);
  document.addEventListener("DOMContentLoaded", () => {
    show();
    document.addEventListener("change", (event) => {
      if (event.target.name !== "theme") return;
      chosen = known(event.target.value);
      try { localStorage.setItem(key, chosen); } catch { /* Private windows may refuse: the choice lasts until the page closes. */ }
      show();
    });
  });
})();
