// Writes the landing and privacy pages of every language as plain HTML after "vite build",
// so search engines and link previews can read it without running JavaScript.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createServer } from "vite";

const dist = resolve("dist");
const template = await readFile(resolve(dist, "index.html"), "utf8");
const headMarker = /<title>[\s\S]*?<\/title>/;
const rootMarker = '<div id="root"></div>';
if (!headMarker.test(template) || !template.includes(rootMarker)) {
  throw new Error("dist/index.html has no <title> or empty #root to fill");
}

const server = await createServer({
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false },
});
try {
  const { renderPages } = await server.ssrLoadModule(
    "/src/pages/Landing/prerender.tsx",
  );
  const pages = renderPages();
  for (const page of pages) {
    const html = template
      .replace(/<html lang="[^"]*"/, () => `<html lang="${page.lang}"`)
      .replace(headMarker, () => page.head)
      .replace(rootMarker, () =>
        `<div id="root" data-language="${page.language}">${page.body}</div>`);
    const file = resolve(dist, page.file);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, html);
  }

  // The same list as in the <head> of the pages, with the page for all other languages.
  const alternates = (group) => pages.filter((page) => page.group === group).flatMap((page) => [
    page.lang, ...(page.isDefault ? ["x-default"] : []),
  ].map((lang) =>
    `    <xhtml:link rel="alternate" hreflang="${lang}" href="${page.url}"/>`
  )).join("\n");
  await writeFile(resolve(dist, "sitemap.xml"), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...pages.map((page) => `  <url>\n    <loc>${page.url}</loc>\n${alternates(page.group)}\n  </url>`),
    "</urlset>",
    "",
  ].join("\n"));
  console.log(`pre-rendered ${pages.map((page) => page.file).join(", ")}`);
} finally {
  await server.close();
}
