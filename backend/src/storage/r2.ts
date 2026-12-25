import { createHash } from "node:crypto";
import { createReadStream, openAsBlob } from "node:fs";
import { open, rm } from "node:fs/promises";
import { Readable } from "node:stream";
import { setTimeout as wait } from "node:timers/promises";
import { AwsClient } from "aws4fetch";
import { config } from "../config.js";

export type R2Settings = {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export class R2Error extends Error {
  constructor(readonly status: number | null) {
    super(status === null ? "r2_unreachable" : `r2_status_${status}`);
  }
}

export type FileDigest = { byteSize: number; sha256: string; md5: string };

export async function digestFile(path: string): Promise<FileDigest> {
  const sha256 = createHash("sha256");
  const md5 = createHash("md5");
  let byteSize = 0;
  for await (const chunk of createReadStream(path) as AsyncIterable<Buffer>) {
    byteSize += chunk.length;
    sha256.update(chunk);
    md5.update(chunk);
  }
  return { byteSize, sha256: sha256.digest("hex"), md5: md5.digest("base64") };
}

const attempts = 4;

// A private bucket. Files leave it only through this server or a link it signs.
export class R2Bucket {
  private readonly aws: AwsClient;
  private readonly base: string;

  constructor(settings: R2Settings, private readonly retryMs = 1_000) {
    this.aws = new AwsClient({
      accessKeyId: settings.accessKeyId,
      secretAccessKey: settings.secretAccessKey,
      service: "s3",
      region: "auto",
    });
    this.base = `${settings.endpoint}/${settings.bucket}`;
  }

  async upload(key: string, path: string, type: string, digest: FileDigest): Promise<void> {
    const response = await this.request("PUT", `/${key}`, {
      headers: {
        "content-type": type,
        // The bucket refuses a file that changed on the way.
        "content-md5": digest.md5,
        "x-amz-content-sha256": digest.sha256,
      },
      // The blob reads from the disk, so a big file never sits in memory.
      body: await openAsBlob(path, { type }),
      timeoutMs: 10 * 60_000,
    });
    await response.body?.cancel();
  }

  async download(key: string, destination: string, maxBytes: number): Promise<void> {
    const response = await this.request("GET", `/${key}`, { timeoutMs: 5 * 60_000 });
    if (!response.body) throw new R2Error(response.status);
    const file = await open(destination, "wx", 0o600);
    let byteSize = 0;
    try {
      for await (const chunk of Readable.fromWeb(response.body as never) as AsyncIterable<Buffer>) {
        byteSize += chunk.length;
        if (byteSize > maxBytes) throw new Error("download_size_limit_exceeded");
        await file.writeFile(chunk);
      }
    } catch (error) {
      await file.close();
      await rm(destination, { force: true });
      if (error instanceof Error && error.message === "download_size_limit_exceeded") throw error;
      throw new R2Error(null);
    }
    await file.close();
  }

  async putBytes(key: string, bytes: Buffer): Promise<void> {
    const response = await this.request("PUT", `/${key}`, {
      headers: { "content-md5": createHash("md5").update(bytes).digest("base64") },
      body: new Blob([new Uint8Array(bytes)]),
      timeoutMs: 60_000,
    });
    await response.body?.cancel();
  }

  /** Only for files known to be small. */
  async getBytes(key: string, maxBytes: number): Promise<Buffer> {
    const response = await this.request("GET", `/${key}`, { timeoutMs: 60_000 });
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > maxBytes) throw new Error("download_size_limit_exceeded");
    return bytes;
  }

  async delete(key: string): Promise<void> {
    const response = await this.request("DELETE", `/${key}`);
    await response.body?.cancel();
  }

  // Only for short lists: one answer holds at most 1000 names.
  async list(prefix: string): Promise<string[]> {
    const response = await this.request(
      "GET",
      `?${new URLSearchParams({ "list-type": "2", prefix })}`,
    );
    const xml = await response.text();
    return [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((match) => match[1]);
  }

  async signedLink(
    key: string,
    expiresInSeconds: number,
    options: Record<string, string> = {},
  ): Promise<string> {
    const query = new URLSearchParams({
      "X-Amz-Expires": String(expiresInSeconds),
      ...options,
    });
    const signed = await this.aws.sign(`${this.base}/${key}?${query}`, {
      method: "GET",
      aws: { signQuery: true },
    });
    return signed.url;
  }

  private async request(
    method: string,
    path: string,
    options: { headers?: Record<string, string>; body?: Blob; timeoutMs?: number } = {},
  ): Promise<Response> {
    for (let attempt = 1; ; attempt += 1) {
      const last = attempt === attempts;
      const signed = await this.aws.sign(`${this.base}${path}`, {
        method,
        headers: options.headers,
      });
      let response: Response | null = null;
      try {
        response = await fetch(signed.url, {
          method,
          headers: signed.headers,
          body: options.body,
          redirect: "error",
          signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
        });
      } catch {
        if (last) throw new R2Error(null);
      }
      if (response?.ok) return response;
      if (response) {
        await response.body?.cancel();
        if (last || (response.status !== 429 && response.status < 500)) {
          throw new R2Error(response.status);
        }
      }
      await wait(this.retryMs * 3 ** (attempt - 1));
    }
  }
}

export const r2Bucket: R2Bucket | null = config.R2_ENDPOINT
  ? new R2Bucket({
      endpoint: config.R2_ENDPOINT,
      bucket: config.R2_BUCKET!,
      accessKeyId: config.R2_ACCESS_KEY_ID!,
      secretAccessKey: config.R2_SECRET_ACCESS_KEY!,
    })
  : null;
