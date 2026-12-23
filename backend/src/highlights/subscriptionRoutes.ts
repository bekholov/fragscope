import type { FastifyInstance, FastifyRequest } from "fastify";
import { getSubscriptionOverview } from "./subscriptions.js";

export function registerSubscriptionRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    getOverview?: typeof getSubscriptionOverview;
  },
): void {
  app.get("/api/player/subscription", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }
    return reply.send(
      await (options.getOverview ?? getSubscriptionOverview)(userId),
    );
  });
}
