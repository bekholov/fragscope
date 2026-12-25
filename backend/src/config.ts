import "dotenv/config";
import { isIP } from "node:net";
import { z } from "zod";

function validTrustedProxyAddress(value: string): boolean {
  const [address, prefix, ...extra] = value.split("/");
  if (extra.length > 0) return false;
  const family = isIP(address);
  if (!family) return false;
  if (prefix === undefined) return true;
  if (!/^\d+$/.test(prefix)) return false;
  const bits = Number(prefix);
  return bits >= 0 && bits <= (family === 4 ? 32 : 128);
}

function parseTrustedProxySetting(value: string): boolean | string[] {
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false" || normalized === "") return false;
  return normalized.split(",").map((entry) => entry.trim());
}

function isOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === value && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    return url.protocol === "https:" &&
      isIP(hostname) === 0 &&
      hostname.includes(".") &&
      !hostname.endsWith(".") &&
      !["localhost", "local", "test", "example", "invalid"].some(
        (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`),
      ) &&
      !url.username &&
      !url.password;
  } catch {
    return false;
  }
}

function validEncryptionKey(value: string): boolean {
  const decoded = Buffer.from(value, "base64");
  return decoded.length === 32 && decoded.toString("base64") === value;
}

function emptyAsUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === ""
    ? undefined
    : value;
}

function isRenderInternalDatabaseUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (url.protocol === "postgres:" || url.protocol === "postgresql:") &&
    /^dpg-[a-z0-9]+-a$/i.test(url.hostname) &&
    !url.searchParams.has("host");
}

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default("127.0.0.1"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("debug"),
  TRUST_PROXY: z.string()
    .default("false")
    .refine((value) => {
      const normalized = value.trim().toLowerCase();
      return normalized === "true" || normalized === "false" ||
        (normalized.length > 0 &&
          normalized.split(",").every((entry) =>
            validTrustedProxyAddress(entry.trim()),
          ));
    })
    .transform(parseTrustedProxySetting),
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL_MODE: z.enum(["disable", "verify"]).optional(),
  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce.number()
    .int()
    .min(1_000)
    .max(30_000)
    .default(10_000),
  FRONTEND_ORIGIN: z.string().url().refine(isOrigin),
  SESSION_COOKIE_NAME: z.string().default("fragscope_session"),
  SESSION_SECRET: z.string().min(32),
  SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(604800),
  COOKIE_SECURE: z.enum(["true", "false"]).default("false"),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_MAX_VIDEO_BYTES: z.coerce.number().int().min(1024).max(49_000_000).default(49_000_000),
  TELEGRAM_SITE_URL: z.preprocess(
    emptyAsUndefined,
    z.string().refine(isOrigin).refine(isPublicHttpsUrl).optional(),
  ),
  // Telegram user ids, separated by commas, that may open the bot's admin panel.
  TELEGRAM_ADMIN_IDS: z.string().default("")
    .transform((value) => value.split(",").map((id) => id.trim()).filter(Boolean))
    .refine((ids) => ids.every((id) => /^[1-9]\d{0,19}$/.test(id))),
  ANTHROPIC_API_KEY: z.preprocess(emptyAsUndefined, z.string().optional()),
  AI_COMMENTARY_USER_DAILY_LIMIT: z.coerce.number().int().min(1).max(1000).default(20),
  AI_COMMENTARY_TOTAL_DAILY_LIMIT: z.coerce.number().int().min(1).max(100_000).default(300),
  STEAM_API_KEY: z.string().optional(),
  STEAM_MATCH_HISTORY_ENCRYPTION_KEY: z.preprocess(
    emptyAsUndefined,
    z.string()
      .optional()
      .refine((value) => value === undefined || validEncryptionKey(value)),
  ),
  STEAM_MATCH_SYNC_INTERVAL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  STEAM_DEMO_DOWNLOADER: z.string().optional(),
  FACEIT_API_KEY: z.string().optional(),
  FACEIT_DEMO_ALLOWED_HOSTS: z.string().default(""),
  DEMO_STORAGE_DIR: z.string().optional(),
  DEMO_MAX_FILE_SIZE_BYTES: z.coerce.number().int().min(1024).default(2147483648),
  // A demo sent from the website, as it is sent: usually packed.
  DEMO_UPLOAD_MAX_BYTES: z.coerce.number().int().min(1024).default(734003200),
  DEMO_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(2),
  DEMO_WORKER_POLL_MS: z.coerce.number().int().min(250).max(30000).default(2000),
  DEMO_JOB_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(4),
  DEMO_JOB_LEASE_SECONDS: z.coerce.number().int().min(30).max(600).default(120),
  DEMO_RETRY_BASE_SECONDS: z.coerce.number().int().min(1).max(300).default(10),
  DEMO_PARSER_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(600_000).default(120_000),
  DEMO_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  HIGHLIGHT_SCORING_VERSION: z.string().regex(/^[A-Za-z0-9._-]{1,32}$/).default("v1"),
  HIGHLIGHT_SCORING_WEIGHTS: z.string().default(""),
  HIGHLIGHT_CLIP_PREROLL_SECONDS: z.coerce.number().int().min(0).max(30).default(8),
  HIGHLIGHT_CLIP_POSTROLL_SECONDS: z.coerce.number().int().min(0).max(30).default(5),
  CS2_CAPTURE_ADAPTER: z.string().optional(),
  CS2_CAPTURE_ADAPTER_VERSION: z.preprocess(
    emptyAsUndefined,
    z.string().regex(/^[A-Za-z0-9._-]{1,64}$/).optional(),
  ),
  FFMPEG_PATH: z.string().default("ffmpeg"),
  FFPROBE_PATH: z.string().default("ffprobe"),
  VIDEO_STORAGE_DIR: z.string().optional(),
  VIDEO_TEMP_DIR: z.string().optional(),
  // The bucket's S3 address as Cloudflare shows it, without the bucket name.
  R2_ENDPOINT: z.preprocess(
    emptyAsUndefined,
    z.string()
      .regex(/^https:\/\/[0-9a-f]{32}(\.[a-z]+)?\.r2\.cloudflarestorage\.com$/)
      .optional(),
  ),
  R2_BUCKET: z.preprocess(
    emptyAsUndefined,
    z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/).optional(),
  ),
  R2_ACCESS_KEY_ID: z.preprocess(emptyAsUndefined, z.string().optional()),
  R2_SECRET_ACCESS_KEY: z.preprocess(emptyAsUndefined, z.string().optional()),
  // Jobs that can share the API's process instead of running on their own.
  RUN_TELEGRAM_BOT: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  RUN_DATABASE_BACKUP: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  PG_DUMP_PATH: z.string().default("pg_dump"),
  VIDEO_MAX_FILE_SIZE_BYTES: z.coerce.number().int().min(1024).default(524288000),
  VIDEO_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(1),
  VIDEO_WORKER_POLL_MS: z.coerce.number().int().min(250).max(30000).default(2000),
  VIDEO_RENDER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(3600000).default(900000),
  REDIS_URL: z.string().optional(),
  STEAM_REALM: z.string().url().refine(isOrigin),
  STEAM_RETURN_URL: z.string().url().refine((value) => {
    try {
      const url = new URL(value);
      return url.pathname === "/api/auth/steam/callback" &&
        !url.search &&
        !url.hash &&
        !url.username &&
        !url.password;
    } catch {
      return false;
    }
  }),
}).superRefine((value, context) => {
  const queryStart = value.DATABASE_URL.indexOf("?");
  if (queryStart !== -1) {
    const parameters = new URLSearchParams(value.DATABASE_URL.slice(queryStart + 1).split("#", 1)[0]);
    const sslParameters = ["ssl", "sslmode", "sslcert", "sslkey", "sslrootcert", "sslnegotiation", "uselibpqcompat"];
    if (sslParameters.some((parameter) => parameters.has(parameter))) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "must not contain SSL parameters; use DATABASE_SSL_MODE",
      });
    }
  }

  if (new URL(value.STEAM_REALM).origin !== new URL(value.STEAM_RETURN_URL).origin) {
    context.addIssue({
      code: "custom",
      path: ["STEAM_RETURN_URL"],
      message: "must use the Steam realm origin",
    });
  }

  const r2Fields = ["R2_ENDPOINT", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"] as const;
  const hasR2 = r2Fields.some((field) => value[field]);
  for (const field of r2Fields) {
    if ((hasR2 || value.RUN_DATABASE_BACKUP) && !value[field]) {
      context.addIssue({
        code: "custom",
        path: [field],
        message: "is required together with the other R2 settings",
      });
    }
  }
  if (value.RUN_TELEGRAM_BOT && !value.TELEGRAM_BOT_TOKEN) {
    context.addIssue({
      code: "custom",
      path: ["TELEGRAM_BOT_TOKEN"],
      message: "is required to run the bot",
    });
  }

  if (value.NODE_ENV !== "production") return;

  if (value.DATABASE_SSL_MODE === "disable" && !isRenderInternalDatabaseUrl(value.DATABASE_URL)) {
    context.addIssue({
      code: "custom",
      path: ["DATABASE_SSL_MODE"],
      message: "may only be disabled for a Render internal PostgreSQL hostname",
    });
  }

  if (value.TRUST_PROXY === true) {
    context.addIssue({
      code: "custom",
      path: ["TRUST_PROXY"],
      message: "must be false or an explicit comma-separated IP/CIDR allowlist",
    });
  }

  if (
    !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{32,}$/.test(value.SESSION_SECRET) ||
    /replace|placeholder|change[-_ ]?me|your[-_ ]?secret|example[-_ ]?secret|development|password/i.test(value.SESSION_SECRET)
  ) {
    context.addIssue({
      code: "custom",
      path: ["SESSION_SECRET"],
      message: "must be a non-placeholder, high-entropy secret",
    });
  }

  if (!/^postgres(?:ql)?:\/\//i.test(value.DATABASE_URL)) {
    context.addIssue({
      code: "custom",
      path: ["DATABASE_URL"],
      message: "must be a PostgreSQL connection URL in production",
    });
  }

  for (const [field, url] of [
    ["FRONTEND_ORIGIN", value.FRONTEND_ORIGIN],
    ["STEAM_REALM", value.STEAM_REALM],
    ["STEAM_RETURN_URL", value.STEAM_RETURN_URL],
  ] as const) {
    if (!isPublicHttpsUrl(url)) {
      context.addIssue({
        code: "custom",
        path: [field],
        message: "must be a public HTTPS URL in production",
      });
    }
  }
});

export function parseBackendConfig(environment: NodeJS.ProcessEnv = process.env) {
  const parsed = configSchema.safeParse(environment);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) =>
      `${issue.path.join(".") || "config"} (${issue.code})`,
    );
    throw new Error(`Invalid backend configuration: ${issues.join(", ")}`);
  }
  return {
    ...parsed.data,
    DATABASE_SSL_MODE: parsed.data.DATABASE_SSL_MODE ??
      (parsed.data.NODE_ENV === "production" ? "verify" : "disable"),
  };
}

export const config = parseBackendConfig();
