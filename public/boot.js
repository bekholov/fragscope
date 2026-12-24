// Runs before the page paints: the pre-rendered landing page must not flash
// for people who open the dashboard directly.
if (location.hash.startsWith("#dashboard")) {
  document.documentElement.classList.add("is-app");
}
