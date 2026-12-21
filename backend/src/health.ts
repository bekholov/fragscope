import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { pool } from "./db/pool.js";

type ReadinessDatabase = {
  query: (query: { text: string; query_timeout: number }) => Promise<unknown>;
};

function safeDiagnosticToken(value: unknown): string | undefined {
  return typeof value === "string" &&
      /^[A-Za-z0-9_.-]{1,64}$/.test(value)
    ? value
    : undefined;
}

function getDatabaseErrorDiagnostics(error: unknown): {
  errorName?: string;
  errorCode?: string;
} {
  if (typeof error !== "object" || error === null) return {};

  const databaseError = error as { name?: unknown; code?: unknown };
  const errorName = safeDiagnosticToken(databaseError.name);
  const errorCode = safeDiagnosticToken(databaseError.code);
  return {
    ...(errorName ? { errorName } : {}),
    ...(errorCode ? { errorCode } : {}),
  };
}

export function registerHealthRoutes(
  app: FastifyInstance,
  database: ReadinessDatabase = pool,
): void {
  const liveness = async () => ({
    status: "ok",
    timestamp: new Date().toISOString(),
  });

  app.get("/health", liveness);
  app.get("/api/health", liveness);

  const readiness = async (
    request: FastifyRequest,
    reply: FastifyReply,
  ) => {
    try {
      await database.query({
        text: "SELECT 1",
        query_timeout: 3_000,
      });
      return { status: "ready" };
    } catch (error) {
      request.log.warn(
        {
          stage: "database_readiness_failed",
          ...getDatabaseErrorDiagnostics(error),
        },
        "database readiness query failed",
      );
      return reply.code(503).send({ status: "not_ready" });
    }
  };

  app.get("/ready", readiness);
  app.get("/api/ready", readiness);
}
