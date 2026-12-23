import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { getDatabaseErrorDiagnostics } from "./db/errorDiagnostics.js";
import { pool } from "./db/pool.js";

type ReadinessDatabase = {
  query: (query: { text: string; query_timeout: number }) => Promise<unknown>;
};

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
