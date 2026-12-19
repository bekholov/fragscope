import "dotenv/config";
import { z } from "zod";

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default("127.0.0.1"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("debug"),
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  DATABASE_URL: z.string().min(1),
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
});

const parsed = configSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid backend configuration: ${parsed.error.message}`);
}

export const config = parsed.data;
