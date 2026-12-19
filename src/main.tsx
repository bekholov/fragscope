
import React from "react";
import ReactDOM from "react-dom/client";
import WebApp from "@twa-dev/sdk";
import App from "./App";
import "./index.css";

// Telegram Mini App initialization
if (typeof WebApp.ready === "function") {
  WebApp.ready();
}

if (typeof WebApp.expand === "function") {
  WebApp.expand();
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
  