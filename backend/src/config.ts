import "dotenv/config";
import { z } from "zod";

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
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL_MODE: z.enum(["disable", "verify"]).optional(),
  FRONTEND_ORIGIN: z.string().url(),
  SESSION_COOKIE_NAME: z.string().default("fragscope_session"),
  SESSION_SECRET: z.string().min(32),
  SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(604800),
  COOKIE_SECURE: z.enum(["true", "false"]).default("false"),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  STEAM_API_KEY: z.string().optional(),
  FACEIT_API_KEY: z.string().optional(),
  REDIS_URL: z.string().optional(),
  STEAM_REALM: z.string().url(),
  STEAM_RETURN_URL: z.string().url(),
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

  if (value.NODE_ENV !== "production") return;

  if (value.DATABASE_SSL_MODE === "disable" && !isRenderInternalDatabaseUrl(value.DATABASE_URL)) {
    context.addIssue({
      code: "custom",
      path: ["DATABASE_SSL_MODE"],
      message: "may only be disabled for a Render internal PostgreSQL hostname",
    });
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
