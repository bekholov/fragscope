import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  commentaryConfigured,
  CommentaryError,
  getMomentCommentary,
} from "./momentCaster.js";
import { listUserFaceitDemoMoments } from "./momentService.js";

const commentaryParams = z.object({ momentId: z.uuid() });
const commentaryBody = z.object({ language: z.enum(["uz", "ru", "en"]) }).strict();

export function registerHighlightMomentRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    list?: typeof listUserFaceitDemoMoments;
    commentary?: typeof getMomentCommentary;
    commentaryAvailable?: () => boolean;
  },
): void {
  app.get("/api/player/highlights/moments", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }
    return reply.send({
      ...await (options.list ?? listUserFaceitDemoMoments)(userId),
      ai_caster: (options.commentaryAvailable ?? commentaryConfigured)(),
    });
  });

  app.post("/api/player/highlights/moments/:momentId/commentary", {
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
  }, async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }
    const params = commentaryParams.safeParse(request.params);
    const body = commentaryBody.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: "Invalid commentary request" });
    }
    try {
      return reply.send(await (options.commentary ?? getMomentCommentary)(
        userId,
        params.data.momentId,
        body.data.language,
      ));
    } catch (error) {
      if (!(error instanceof CommentaryError)) throw error;
      return reply.code(error.statusCode).send({
        error: "Commentary is unavailable",
        code: error.code,
      });
    }
  });
}
