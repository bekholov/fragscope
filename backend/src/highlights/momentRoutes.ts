import type { FastifyInstance, FastifyRequest } from "fastify";
import { listUserFaceitDemoMoments } from "./momentService.js";

export function registerHighlightMomentRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    list?: typeof listUserFaceitDemoMoments;
  },
): void {
  app.get("/api/player/highlights/moments", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }
    return reply.send(await (options.list ?? listUserFaceitDemoMoments)(userId));
  });
}
