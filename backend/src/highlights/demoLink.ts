import type { Readable } from "node:stream";
import { config } from "../config.js";
import {
  requestValidatedDemo, secureFaceitDemoTransport, validateResponseHeaders,
  type DemoHttpTransport,
} from "./downloader.js";
import { DemoUrlError, validateFaceitDemoUrl } from "./demoUrl.js";
import { DemoAcquisitionError } from "./errors.js";

/** Where the link behind FACEIT's "Watch demo" button leads. */
export const demoLinkHosts: ReadonlySet<string> = new Set([
  "demos-europe-central-faceit-cdn.s3.eu-central-003.backblazeb2.com",
]);

const demoPath = /^\/cs2\/[A-Za-z0-9-]{1,120}\.dem(\.gz|\.zst)?$/;
const downloadTimeoutMs = 15 * 60_000;

/** When a signed link stops working, or null if it does not say. */
export function linkExpiresAt(url: URL): Date | null {
  const signed = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(
    url.searchParams.get("X-Amz-Date") ?? "",
  );
  const seconds = Number(url.searchParams.get("X-Amz-Expires"));
  if (!signed || !Number.isInteger(seconds) || seconds <= 0) return null;
  const [year, month, day, hour, minute, second] = signed.slice(1).map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) + seconds * 1000);
}

/** Throws a DemoUrlError named after what is wrong with the link. */
export function readDemoLink(value: string, now = new Date()): URL {
  let url: URL;
  try {
    url = validateFaceitDemoUrl(value.trim(), demoLinkHosts);
  } catch (error) {
    // FACEIT may have storage we have not seen. Only the name of the server is
    // written down: the rest of the link opens the file.
    if (URL.canParse(value.trim())) {
      const { hostname } = new URL(value.trim());
      if (/faceit/i.test(hostname) && !/(^|\.)faceit\.com$/.test(hostname)) {
        console.error(JSON.stringify({ stage: "demo_link", code: "unknown_faceit_host", hostname }));
      }
    }
    if (error instanceof DemoUrlError) throw new DemoUrlError("demo_link_not_allowed");
    throw error;
  }
  if (!demoPath.test(url.pathname)) throw new DemoUrlError("demo_link_not_allowed");
  const expiresAt = linkExpiresAt(url);
  if (expiresAt && expiresAt <= now) throw new DemoUrlError("demo_link_expired");
  return url;
}

/** Opens the file behind a link. `onProgress` hears how much has arrived. */
export async function openDemoLink(
  link: string,
  onProgress: (received: number, total: number | null) => void,
  transport: DemoHttpTransport = secureFaceitDemoTransport,
): Promise<AsyncIterable<Buffer>> {
  let url: URL;
  try {
    url = readDemoLink(link);
  } catch (error) {
    if (error instanceof DemoUrlError) throw new DemoAcquisitionError(error.code, false);
    throw error;
  }
  const maxBytes = config.DEMO_UPLOAD_MAX_BYTES;
  const signal = AbortSignal.timeout(downloadTimeoutMs);
  const response = await requestValidatedDemo(url, demoLinkHosts, transport, signal);
  // Storage refuses a link that is too old the same way as a wrong one.
  if ([400, 401, 403].includes(response.statusCode)) {
    response.body.destroy();
    throw new DemoAcquisitionError("demo_link_expired", false);
  }
  const total = validateResponseHeaders(response, maxBytes);
  onProgress(0, total);
  return limited(response.body, maxBytes, total, onProgress);
}

async function* limited(
  body: Readable,
  maxBytes: number,
  total: number | null,
  onProgress: (received: number, total: number | null) => void,
): AsyncGenerator<Buffer> {
  let received = 0;
  try {
    for await (const chunk of body as AsyncIterable<Buffer>) {
      received += chunk.length;
      if (received > maxBytes) throw new DemoAcquisitionError("file_too_large", false);
      onProgress(received, total);
      yield chunk;
    }
  } catch (error) {
    if (error instanceof DemoAcquisitionError) throw error;
    throw new DemoAcquisitionError("demo_download_failed", true);
  } finally {
    body.destroy();
  }
  if (total !== null && received !== total) {
    throw new DemoAcquisitionError("demo_download_failed", true);
  }
}
