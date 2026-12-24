import React from "react";
import ReactDOM from "react-dom/client";
import { WebApp } from "./telegramWebApp";
import App from "./App";
import { initialLandingLanguage } from "./i18n/language";
import "./index.css";

// Telegram Mini App initialization
if (typeof WebApp.ready === "function") {
  WebApp.ready();
}

if (typeof WebApp.expand === "function") {
  WebApp.expand();
}

const root = document.getElementById("root")!;
const app = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
const landingOpen = !window.location.hash.startsWith("#dashboard");

// The build pre-renders the landing page (scripts/prerender.mjs). React takes
// that HTML over; the dashboard starts from an empty root.
if (landingOpen && root.dataset.language === initialLandingLanguage()) {
  ReactDOM.hydrateRoot(root, app);
} else {
  root.replaceChildren();
  ReactDOM.createRoot(root).render(app);
}
document.documentElement.classList.add("is-mounted");
