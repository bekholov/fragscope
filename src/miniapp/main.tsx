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
  WebApp.setHeaderColor("#1b2030");
  WebApp.setBackgroundColor("#1b2030");
}

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <MiniApp />
  </StrictMode>,
);
