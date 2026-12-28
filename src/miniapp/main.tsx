import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import "../components/moments/moments.css";
import { WebApp } from "../telegramWebApp";
import { MiniApp } from "./MiniApp";
import { sendDemosThroughTelegram } from "../statistics/api";
import { markSlowDevice } from "../slowDevice";
import "./miniapp.css";

markSlowDevice();

WebApp.ready();
sendDemosThroughTelegram(WebApp.initData);
WebApp.expand();
if (WebApp.isVersionAtLeast("6.1")) {
  WebApp.setHeaderColor("#0b0d13");
  WebApp.setBackgroundColor("#0b0d13");
}

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <MiniApp />
  </StrictMode>,
);
