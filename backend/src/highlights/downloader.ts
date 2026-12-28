import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { request as httpsRequest } from "node:https";
import type { IncomingHttpHeaders, IncomingMessage } from "node:http";
import { checkServerIdentity } from "node:tls";
import type { Readable } from "node:stream";
import {
  assertPublicIpAddress,
  validateFaceitDemoUrl,
} from "./demoUrl.js";
import { DemoAcquisitionError } from "./errors.js";
import type {
  PrivateDemoStorage,
  StoredDemoInfo,
} from "./storage.js";

export type DemoHttpResponse = {
  statusCode: number;
  headers: IncomingHttpHeaders;
  body: Readable;
};

export type DemoHttpTransport = (
  url: URL,
  signal: AbortSignal,
) => Promise<DemoHttpResponse>;

export type DemoAddressResolver = (
  hostname: string,
) => Promise<LookupAddress[]>;

const redirectCodes = new Set([301, 302, 303, 307, 308]);
const retryableHttpCodes = new Set([408, 425, 429]);
const rejectedMediaTypes = new Set([
  "application/json",
  "text/html",
  "text/plain",
]);

function safeResponse(response: IncomingMessage): DemoHttpResponse {
  return {
    statusCode: response.statusCode ?? 0,
    headers: response.headers,
    body: response,
  };
}

function transientNetworkFailure(error: unknown): boolean {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String(error.name)
      : "";
  return [
    "ABORT_ERR",
    "EAI_AGAIN",
    "ENOTFOUND",
    "ECONNRESET",
    "ETIMEDOUT",
    "ECONNREFUSED",
    "EHOSTUNREACH",
    "ENETUNREACH",
  ].includes(code) || name === "AbortError";
}

export const secureFaceitDemoTransport: DemoHttpTransport = async (
  url,
  signal,
) => {
  const address = await resolvePublicDemoAddress(
    url.hostname,
    (hostname) => lookup(hostname, { all: true, verbatim: true }),
  );
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      {
        hostname: address.address,
        family: address.family,
        port: 443,
        method: "GET",
        path: `${url.pathname}${url.search}`,
        headers: {
          accept: "application/octet-stream, application/x-demo, */*;q=0.1",
          host: url.host,
          "user-agent": "Nishon-Demo-Acquisition/1.0",
          connection: "close",
        },
        servername: url.hostname,
        checkServerIdentity: (_hostname, certificate) =>
          checkServerIdentity(url.hostname, certificate),
        signal,
      },
      (response) => resolve(safeResponse(response)),
    );

    request.setTimeout(30_000, () => {
      request.destroy(new DemoAcquisitionError("demo_network_timeout", true));
    });
    request.once("error", (error) => {
      if (error instanceof DemoAcquisitionError) {
        reject(error);
      } else {
        reject(
          new DemoAcquisitionError(
            transientNetworkFailure(error) ? "demo_network_temporary_failure" : "demo_network_failure",
            transientNetworkFailure(error),
          ),
        );
      }
    });
    request.end();
  });
};

export async function resolvePublicDemoAddress(
  hostname: string,
  resolver: DemoAddressResolver = (value) =>
    lookup(value, { all: true, verbatim: true }),
): Promise<LookupAddress> {
  let addresses: LookupAddress[];
  try {
    addresses = await resolver(hostname);
  } catch (error) {
    throw new DemoAcquisitionError(
      transientNetworkFailure(error) ? "demo_dns_temporary_failure" : "demo_dns_failure",
      transientNetworkFailure(error),
    );
  }
  if (addresses.length === 0) {
    throw new DemoAcquisitionError("demo_dns_failure", true);
  }

  try {
    for (const address of addresses) assertPublicIpAddress(address.address);
  } catch {
    throw new DemoAcquisitionError("unsafe_demo_host_address", false);
  }

  // Home connections often have IPv6 that does not really work.
  return addresses.find((address) => address.family === 4) ?? addresses[0];
}

export async function requestValidatedDemo(
  initialUrl: URL,
  allowedHosts: ReadonlySet<string>,
  transport: DemoHttpTransport,
  signal: AbortSignal,
  maxRedirects = 3,
): Promise<DemoHttpResponse> {
  let url = validateFaceitDemoUrl(initialUrl.toString(), allowedHosts);
  const visited = new Set<string>();

  for (let redirects = 0; ; redirects += 1) {
    if (visited.has(url.href)) {
      throw new DemoAcquisitionError("demo_redirect_loop", false);
    }
    visited.add(url.href);

    let response: DemoHttpResponse;
    try {
      response = await transport(url, signal);
    } catch (error) {
      if (error instanceof DemoAcquisitionError) throw error;
      throw new DemoAcquisitionError(
        transientNetworkFailure(error) ? "demo_network_temporary_failure" : "demo_network_failure",
        transientNetworkFailure(error),
      );
    }

    if (!redirectCodes.has(response.statusCode)) return response;
    const location = response.headers.location;
    response.body.destroy();
    if (typeof location !== "string" || redirects >= maxRedirects) {
      throw new DemoAcquisitionError("demo_redirect_rejected", false);
    }

    try {
      url = validateFaceitDemoUrl(new URL(location, url).toString(), allowedHosts);
    } catch {
      throw new DemoAcquisitionError("demo_redirect_rejected", false);
    }
  }
}

function contentLength(headers: IncomingHttpHeaders): number | null {
  const raw = headers["content-length"];
  if (raw === undefined) return null;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d+$/.test(value)) {
    throw new DemoAcquisitionError("invalid_content_length", false);
  }
  const bytes = Number(value);
  if (!Number.isSafeInteger(bytes) || bytes <= 0) {
    throw new DemoAcquisitionError("invalid_content_length", false);
  }
  return bytes;
}

export function validateResponseHeaders(
  response: DemoHttpResponse,
  maxBytes: number,
): number | null {
  if (response.statusCode !== 200) {
    response.body.destroy();
    const retryable =
      retryableHttpCodes.has(response.statusCode) || response.statusCode >= 500;
    throw new DemoAcquisitionError(
      `demo_http_${response.statusCode}`,
      retryable,
    );
  }

  const rawType = response.headers["content-type"];
  const mediaType = (Array.isArray(rawType) ? rawType[0] : rawType)
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (mediaType && rejectedMediaTypes.has(mediaType)) {
    response.body.destroy();
    throw new DemoAcquisitionError("invalid_demo_content_type", false);
  }

  let length: number | null;
  try {
    length = contentLength(response.headers);
  } catch (error) {
    response.body.destroy();
    throw error;
  }
  if (length !== null && length > maxBytes) {
    response.body.destroy();
    throw new DemoAcquisitionError("file_too_large", false);
  }
  return length;
}

export async function downloadFaceitDemo(
  options: {
    url: URL;
    allowedHosts: ReadonlySet<string>;
    storage: PrivateDemoStorage;
    userId: string;
    storageId: string;
    maxBytes: number;
    signal: AbortSignal;
    onValidating: () => Promise<void>;
    transport?: DemoHttpTransport;
  },
): Promise<StoredDemoInfo> {
  const response = await requestValidatedDemo(
    options.url,
    options.allowedHosts,
    options.transport ?? secureFaceitDemoTransport,
    options.signal,
  );
  const expectedBytes = validateResponseHeaders(response, options.maxBytes);
  try {
    return await options.storage.put(
      options.userId,
      options.storageId,
      response.body,
      {
        maxBytes: options.maxBytes,
        expectedBytes,
        onDownloaded: options.onValidating,
      },
    );
  } catch (error) {
    response.body.destroy();
    if (error instanceof DemoAcquisitionError) throw error;
    throw new DemoAcquisitionError("demo_download_failed", true);
  }
}

export function isRetryableDemoError(error: unknown): boolean {
  return error instanceof DemoAcquisitionError && error.retryable;
}
