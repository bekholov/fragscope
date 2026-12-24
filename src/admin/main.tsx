import { WebApp } from "../telegramWebApp";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import "./admin.css";
import { AdminApp } from "./AdminApp";

WebApp.ready();
WebApp.expand();
if (WebApp.isVersionAtLeast("6.1")) {
  WebApp.setHeaderColor("#0b0d13");
  WebApp.setBackgroundColor("#0b0d13");
}

createRoot(document.getElementById("admin")!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
);
