import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  cancelDemoUpload, DemoUploadError, finishDemoUpload, latestDemoUpload,
  saveDemoUploadPart, startDemoUpload,
} from "./demoUploads.js";
import { createDemoPartStore, uploadPartBytes, type DemoPartStore } from "./demoUploadParts.js";

const uploadParams = z.object({ uploadId: z.uuid() });
const partParams = uploadParams.extend({ part: z.coerce.number().int().min(0).max(100_000) });

export function registerDemoUploadRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    store?: DemoPartStore;
  },
): void {
  const store = options.store ?? createDemoPartStore();

  const answer = async (
    request: FastifyRequest,
    reply: FastifyReply,
    work: (userId: string) => Promise<unknown>,
  ) => {
    const userId = await options.getUserId(request);
    if (!userId) return reply.code(401).send({ error: "Authentication required" });
    try {
      return reply.send(await work(userId));
    } catch (error) {
      if (error instanceof DemoUploadError) {
        return reply.code(error.statusCode).send({ error: "Demo upload refused", code: error.code });
      }
      if (error instanceof z.ZodError) {
        return reply.code(400).send({ error: "Invalid demo upload" });
      }
      throw error;
    }
  };

  app.addContentTypeParser(
    "application/octet-stream",
    { parseAs: "buffer", bodyLimit: uploadPartBytes },
    (_request, body, done) => done(null, body),
  );

  app.get("/api/player/demo-uploads/latest", (request, reply) =>
    answer(request, reply, async (userId) => ({ upload: await latestDemoUpload(userId) })));

  app.post("/api/player/demo-uploads", (request, reply) =>
    answer(request, reply, async (userId) => {
      const { size } = z.object({ size: z.number().int().min(1024) }).parse(request.body);
      return { upload: await startDemoUpload(userId, size, store) };
    }));

  app.post(
    "/api/player/demo-uploads/:uploadId/parts/:part",
    { bodyLimit: uploadPartBytes },
    (request, reply) => answer(request, reply, async (userId) => {
      const { uploadId, part } = partParams.parse(request.params);
      const bytes = z.instanceof(Buffer).parse(request.body);
      await saveDemoUploadPart(userId, uploadId, part, bytes, store);
      return { received: part };
    }),
  );

  app.post("/api/player/demo-uploads/:uploadId/complete", (request, reply) =>
    answer(request, reply, async (userId) => ({
      upload: await finishDemoUpload(userId, uploadParams.parse(request.params).uploadId),
    })));

  app.delete("/api/player/demo-uploads/:uploadId", (request, reply) =>
    answer(request, reply, async (userId) => {
      await cancelDemoUpload(userId, uploadParams.parse(request.params).uploadId, store);
      return { cancelled: true };
    }));
}
