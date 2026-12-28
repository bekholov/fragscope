// Draws the 3D Qoplon in every mood: npm run draw-qoplon [-- hello limit].
// Needs Google Chrome (CHROME_PATH). About 30 seconds a picture. Then run draw-brand.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const wanted = process.argv.slice(2);
const moods = JSON.parse(readFileSync(here("moods.json"), "utf8"))
  .filter(({ out }) => wanted.length === 0 || wanted.includes(out));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const files = { "/draw.html": "text/html", "/scene.glsl": "text/plain" };
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  if (!files[pathname]) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": files[pathname] }).end(readFileSync(here(`.${pathname}`)));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

const port = 9800 + Math.floor(Math.random() * 150);
const profile = mkdtempSync(join(tmpdir(), "qoplon-"));
const chrome = spawn(process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist",
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });

let page;
for (let i = 0; i < 60 && !page; i++) {
  await sleep(250);
  page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json())
    .then((list) => list.find(({ type }) => type === "page"), () => undefined);
}
if (!page) throw new Error("Chrome did not start");
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => { socket.onopen = resolve; });
const waiting = new Map();
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  waiting.get(message.id)?.(message.result);
  waiting.delete(message.id);
};
let last = 0;
const command = (method, params = {}) => new Promise((resolve) => {
  waiting.set(++last, resolve);
  socket.send(JSON.stringify({ id: last, method, params }));
});
const value = async (expression) =>
  (await command("Runtime.evaluate", { expression, returnByValue: true })).result?.value;

let failed = false;
for (const { out, w, h, n, cam, d } of moods) {
  const query = new URLSearchParams({ w, h, n, cam, d: JSON.stringify(d) });
  await command("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/draw.html?${query}` });
  let state = "";
  for (const end = Date.now() + 180_000; !state && Date.now() < end;) {
    await sleep(400);
    state = await value("window.err ? String(window.err) : window.png ? 'ready' : ''") ?? "";
  }
  if (state === "ready") {
    const png = await value("window.png");
    writeFileSync(here(`../../../assets/qoplon/${out}.png`), Buffer.from(png.split(",")[1], "base64"));
  } else failed = true;
  console.log(out, state || "timeout");
}
await command("Browser.close");
await Promise.race([new Promise((resolve) => chrome.on("exit", resolve)), sleep(5000)]);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome still holds a file. */ }
process.exit(failed ? 1 : 0);
