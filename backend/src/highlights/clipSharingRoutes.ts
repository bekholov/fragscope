import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { findSharedClip, shareClip, unshareClip } from "./clipSharing.js";
import { missingClipPage, pageLanguage, sharedClipPage } from "./sharedClipPage.js";
import { createVideoStorage } from "./r2VideoStorage.js";
import { type ClipFiles, sendClipPicture, sendClipVideo } from "./videoRoutes.js";

const pagePolicy = "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; " +
  "img-src 'self' https://*.r2.cloudflarestorage.com; " +
  "media-src 'self' https://*.r2.cloudflarestorage.com; base-uri 'none'; frame-ancestors 'none'";

export function registerClipSharingRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    origin: string;
    share?: typeof shareClip;
    unshare?: typeof unshareClip;
    find?: typeof findSharedClip;
    storage?: ClipFiles;
  },
): void {
  const storage = options.storage ?? createVideoStorage();
  const find = (request: FastifyRequest) =>
    (options.find ?? findSharedClip)((request.params as { shareId: string }).shareId);

  const address = "/api/player/highlights/videos/:videoId/share";
  const own = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      await reply.code(401).send({ error: "Authentication required" });
      return null;
    }
    const params = z.object({ videoId: z.uuid() }).safeParse(request.params);
    return { userId, videoId: params.success ? params.data.videoId : null };
  };

  app.post(address, async (request, reply) => {
    const clip = await own(request, reply);
    if (!clip) return reply;
    const path = clip.videoId &&
      await (options.share ?? shareClip)(clip.userId, clip.videoId);
    if (!path) return reply.code(404).send({ error: "Video not found" });
    return reply.send({ share_path: path });
  });

  app.delete(address, async (request, reply) => {
    const clip = await own(request, reply);
    if (!clip) return reply;
    const closed = clip.videoId &&
      await (options.unshare ?? unshareClip)(clip.userId, clip.videoId);
    if (!closed) return reply.code(404).send({ error: "Video not found" });
    return reply.send({ share_path: null });
  });

  // Anyone with the link may open these. They are looked up again on every
  // request, so closing the link takes effect at once.
  app.get("/k/:shareId", {
    // The API's own policy allows nothing, this page needs its video and fonts.
    onSend: async (_request, reply, payload) => {
      reply.header("Content-Security-Policy", pagePolicy);
      return payload;
    },
  }, async (request, reply) => {
    const language = pageLanguage(request.headers["accept-language"]);
    const clip = await find(request);
    return reply
      .code(clip ? 200 : 404)
      .type("text/html; charset=utf-8")
      .header("Cache-Control", "private, no-store")
      .header("X-Robots-Tag", "noindex")
      .send(clip ? sharedClipPage(clip, language, options.origin) : missingClipPage(language));
  });

  app.get("/k/:shareId/video", async (request, reply) => {
    const clip = await find(request);
    if (!clip) return reply.code(404).send({ error: "Video not found" });
    return sendClipVideo(request, reply, storage, clip.userId, clip.video, {
      download: false, name: "nishon-klip",
    });
  });

  app.get("/k/:shareId/picture", async (request, reply) => {
    const clip = await find(request);
    if (!clip) return reply.code(404).send({ error: "Thumbnail not found" });
    return sendClipPicture(request, reply, storage, clip.userId, clip.video);
  });
}
