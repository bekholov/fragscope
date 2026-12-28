import { createReadStream } from "node:fs";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { keepClip } from "./clipStorage.js";
import { deleteUserHighlightVideo } from "./videoDeletion.js";
import { findUserHighlightVideo, listUserHighlightVideos } from "./videoService.js";
import { createVideoStorage, type R2VideoStorage } from "./r2VideoStorage.js";
import type { LocalPrivateVideoStorage } from "./videoStorage.js";

export function parseByteRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null | "invalid" {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return "invalid";
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return "invalid";
    return {
      start: Math.max(0, size - suffixLength),
      end: size - 1,
    };
  }
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : size - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end < start ||
    start >= size
  ) {
    return "invalid";
  }
  return { start, end: Math.min(end, size - 1) };
}

type Video = NonNullable<Awaited<ReturnType<typeof findUserHighlightVideo>>>;

export type ClipFiles =
  | Pick<LocalPrivateVideoStorage, "resolveVerifiedFile" | "resolveVerifiedThumbnail">
  | Pick<R2VideoStorage, "videoLink" | "thumbnailLink">;

/** The caller has already checked that this person may see the clip. */
export async function sendClipPicture(
  request: FastifyRequest,
  reply: FastifyReply,
  storage: ClipFiles,
  userId: string,
  video: Video,
) {
  if (
    !video.thumbnailStorageId ||
    !video.thumbnailFileSizeBytes ||
    !video.thumbnailSha256
  ) {
    return reply.code(404).send({ error: "Thumbnail not found" });
  }
  if ("thumbnailLink" in storage) {
    return reply
      .header("Cache-Control", "private, no-store")
      .redirect(await storage.thumbnailLink(userId, video.thumbnailStorageId));
  }
  let path: string;
  try {
    path = await storage.resolveVerifiedThumbnail(
      userId,
      video.thumbnailStorageId,
      video.thumbnailFileSizeBytes,
      video.thumbnailSha256,
    );
  } catch {
    request.log.error({ stage: "highlight_thumbnail_integrity_failed" });
    return reply.code(503).send({ error: "Thumbnail is temporarily unavailable" });
  }
  reply
    .header("Content-Type", "image/jpeg")
    .header("Content-Length", String(video.thumbnailFileSizeBytes))
    .header("Cache-Control", "private, no-store");
  return reply.send(createReadStream(path));
}

/** The caller has already checked that this person may see the clip. */
export async function sendClipVideo(
  request: FastifyRequest,
  reply: FastifyReply,
  storage: ClipFiles,
  userId: string,
  file: Pick<Video, "storageId" | "fileSizeBytes" | "sha256">,
  options: { download: boolean; name: string },
) {
  const disposition = `${options.download ? "attachment" : "inline"}; filename="${options.name}.mp4"`;
  // The browser takes the clip straight from the bucket, so watching costs
  // this server no traffic.
  if ("videoLink" in storage) {
    return reply
      .header("Cache-Control", "private, no-store")
      .redirect(await storage.videoLink(userId, file.storageId, disposition));
  }

  let path: string;
  try {
    path = await storage.resolveVerifiedFile(
      userId,
      file.storageId,
      file.fileSizeBytes,
      file.sha256,
    );
  } catch {
    request.log.error({ stage: "highlight_video_integrity_failed" });
    return reply.code(503).send({ error: "Video is temporarily unavailable" });
  }

  const range = parseByteRange(
    request.headers.range,
    file.fileSizeBytes,
  );
  if (range === "invalid") {
    reply.header("Content-Range", `bytes */${file.fileSizeBytes}`);
    return reply.code(416).send();
  }
  const start = range?.start ?? 0;
  const end = range?.end ?? file.fileSizeBytes - 1;
  reply
    .header("Accept-Ranges", "bytes")
    .header("Content-Type", "video/mp4")
    .header("Content-Length", String(end - start + 1))
    .header("Cache-Control", "private, no-store")
    .header("Content-Disposition", disposition);
  if (range) {
    reply
      .code(206)
      .header("Content-Range", `bytes ${start}-${end}/${file.fileSizeBytes}`);
  }
  return reply.send(createReadStream(path, { start, end }));
}

export function registerHighlightVideoRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    listVideos?: typeof listUserHighlightVideos;
    findVideo?: typeof findUserHighlightVideo;
    deleteVideo?: typeof deleteUserHighlightVideo;
    keepVideo?: typeof keepClip;
    storage?: ClipFiles;
  },
): void {
  const storage = options.storage ?? createVideoStorage();

  app.get("/api/player/highlights/library", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return reply.code(401).send({ error: "Authentication required" });
    const videos = await (options.listVideos ?? listUserHighlightVideos)(userId);
    return reply.send({ videos });
  });

  app.delete("/api/player/highlights/videos/:videoId", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return reply.code(401).send({ error: "Authentication required" });
    const params = z.object({ videoId: z.string().uuid() }).safeParse(request.params);
    const deleted = params.success &&
      await (options.deleteVideo ?? deleteUserHighlightVideo)(userId, params.data.videoId);
    if (!deleted) return reply.code(404).send({ error: "Video not found" });
    return reply.send({ status: "deleted" });
  });

  // POST marks the clip, DELETE takes the mark off.
  for (const [method, keep] of [["POST", true], ["DELETE", false]] as const) {
    app.route({
      method,
      url: "/api/player/highlights/videos/:videoId/keep",
      handler: async (request, reply) => {
        const userId = await options.getUserId(request);
        if (!userId) return reply.code(401).send({ error: "Authentication required" });
        const params = z.object({ videoId: z.string().uuid() }).safeParse(request.params);
        const changed = params.success &&
          await (options.keepVideo ?? keepClip)(userId, params.data.videoId, keep);
        if (!changed) return reply.code(404).send({ error: "Video not found" });
        return reply.send({ is_kept: keep });
      },
    });
  }

  app.get("/api/player/highlights/videos/:videoId/thumbnail", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return reply.code(401).send({ error: "Authentication required" });
    const params = z.object({ videoId: z.string().uuid() }).safeParse(request.params);
    if (!params.success) return reply.code(404).send({ error: "Thumbnail not found" });
    const video = await (options.findVideo ?? findUserHighlightVideo)(
      userId,
      params.data.videoId,
    );
    if (!video) return reply.code(404).send({ error: "Thumbnail not found" });
    return sendClipPicture(request, reply, storage, userId, video);
  });

  app.get("/api/player/highlights/videos/:videoId", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return reply.code(401).send({ error: "Authentication required" });
    const params = z.object({ videoId: z.string().uuid() }).safeParse(request.params);
    if (!params.success) return reply.code(404).send({ error: "Video not found" });
    const video = await (options.findVideo ?? findUserHighlightVideo)(
      userId,
      params.data.videoId,
    );
    if (!video) return reply.code(404).send({ error: "Video not found" });

    const query = request.query as Record<string, unknown> | undefined;
    const vertical = query?.format === "vertical";
    const file = vertical ? video.vertical : video;
    if (!file) return reply.code(404).send({ error: "Video not found" });
    return sendClipVideo(request, reply, storage, userId, file, {
      download: query?.download === "1",
      name: `nishon-${video.videoId}${vertical ? "-vertical" : ""}`,
    });
  });
}
