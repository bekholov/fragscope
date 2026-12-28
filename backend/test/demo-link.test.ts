import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { resolvePublicDemoAddress } from "../src/highlights/downloader.js";
import { linkExpiresAt, openDemoLink, readDemoLink } from "../src/highlights/demoLink.js";

const host = "demos-europe-central-faceit-cdn.s3.eu-central-003.backblazeb2.com";
const file = "/cs2/1-00000000-0000-0000-0000-000000000000-1-1.dem.zst";
const signed = (at: Date) => `https://${host}${file}?X-Amz-Date=${
  at.toISOString().replace(/[-:]|\.\d+/g, "")}&X-Amz-Expires=300&X-Amz-Signature=x`;

test("only FACEIT's own demo files are accepted", () => {
  assert.equal(readDemoLink(` ${signed(new Date())} `).hostname, host);
  for (const link of [
    `http://${host}${file}`, `https://${host}.evil.example${file}`, `https://x@${host}${file}`,
    `https://${host}:8443${file}`, `https://${host}/other/file.dem`, `https://${host}/cs2/../a.dem`,
    `https://faceit.evil.s3.eu-central-003.backblazeb2.com${file}`, "https://127.0.0.1/cs2/a.dem",
    "https://www.faceit.com/en/cs2/room/1-00000000-0000-0000-0000-000000000000", "salom",
  ]) assert.throws(() => readDemoLink(link), /demo_link_not_allowed/, link);
});

test("a link that is too old is known without asking FACEIT", () => {
  const at = new Date("2026-12-28T10:00:00Z");
  assert.equal(linkExpiresAt(new URL(signed(at)))?.toISOString(), "2026-12-28T10:05:00.000Z");
  assert.ok(readDemoLink(signed(at), new Date("2026-12-28T10:04:59Z")));
  assert.throws(() => readDemoLink(signed(at), new Date("2026-12-28T10:05:00Z")), /demo_link_expired/);
});

test("the file is read with its progress, and problems have names", async () => {
  const open = async (statusCode: number, parts: string[], length?: number, headers = {}) => {
    const seen: Array<[number, number | null]> = [];
    const source = await openDemoLink(signed(new Date()), (got, all) => seen.push([got, all]), async () => ({
      statusCode,
      headers: { ...(length === undefined ? {} : { "content-length": String(length) }), ...headers },
      body: Readable.from(parts.map((part) => Buffer.from(part)), { objectMode: false }),
    }));
    const chunks: Buffer[] = [];
    for await (const chunk of source) chunks.push(chunk);
    return { text: Buffer.concat(chunks).toString(), seen };
  };
  const { text, seen } = await open(200, ["abc", "de"], 5);
  assert.equal(text, "abcde");
  assert.deepEqual([seen[0], seen.at(-1)], [[0, 5], [5, 5]]);
  await assert.rejects(open(403, ["no"]), /demo_link_expired/);
  await assert.rejects(open(503, ["no"]), /demo_http_503/);
  await assert.rejects(open(200, ["abc"], 5), /demo_download_failed/);
  await assert.rejects(open(200, ["abc"], 5e9), /file_too_large/);
  await assert.rejects(open(302, [""], undefined, { location: "https://example.com/a.dem" }), /demo_redirect_rejected/);
});

test("an IPv4 address is preferred, and one private address refuses them all", async () => {
  const six = { address: "2605:72c0:4fc:b3::b003:1", family: 6 };
  const four = { address: "45.11.36.254", family: 4 };
  assert.equal(await resolvePublicDemoAddress("x", async () => [six, four]), four);
  assert.equal(await resolvePublicDemoAddress("x", async () => [six]), six);
  await assert.rejects(
    resolvePublicDemoAddress("x", async () => [four, { address: "10.0.0.1", family: 4 }]),
    /unsafe_demo_host_address/,
  );
});
