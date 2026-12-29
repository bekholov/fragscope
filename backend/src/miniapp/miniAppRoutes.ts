import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { telegramUserFromHeader } from "../auth/telegram.js";
import { registerDemoUploadRoutes } from "../highlights/demoUploadRoutes.js";
import { listUserFaceitDemoMoments } from "../highlights/momentService.js";
import {
  appLanguages,
  mapTitle,
  momentTitle,
  type AppLanguage,
} from "../highlights/momentText.js";
import { readClipChoices, roundParams } from "../highlights/renderRoutes.js";
import { isChannelMember, notInChannel } from "../highlights/channelMembership.js";
import type { TelegramApiMethod, TelegramUpload } from "../highlights/telegramApi.js";
import {
  clipCaption,
  clipKeyboard,
  detectLanguage,
  failureReason,
  finalFailures,
  otherCopy,
} from "../highlights/telegramBot.js";
import { botCopy } from "../highlights/telegramBotCopy.js";
import {
  telegramBotStore,
  type BotAccount,
  type TelegramBotStore,
} from "../highlights/telegramBotStore.js";
import { listUserHighlightVideos } from "../highlights/videoService.js";
import { renderAchievementsImage, renderFriendsImage } from "../statistics/friendsImage.js";
import { drillChoice } from "../statistics/friendRoutes.js";
import { friendsText } from "../statistics/friendsText.js";
import { createClipKey } from "./clipKey.js";

const matchLimit = 30;

type Person = { telegramUserId: string; language: AppLanguage; newsEnabled: boolean; paperEnabled: boolean };

declare module "fastify" {
  interface FastifyRequest {
    miniAppPerson: Person | null;
  }
}

const settingsSchema = z.strictObject({
  language: z.enum(appLanguages as [AppLanguage, ...AppLanguage[]]),
  delivery: z.boolean(),
  news: z.boolean(),
  paper: z.boolean(),
}).partial();

function createError(code: string, language: AppLanguage): string {
  const messages: Record<string, string> = botCopy[language].createErrors;
  return messages[code] ?? messages.other;
}

// The bot's mini app. Like the owner's panel it has no session: every request
// carries what Telegram signed, and only that person's own account is used.
export function registerMiniAppRoutes(
  app: FastifyInstance,
  options: {
    botToken: string | undefined;
    siteUrl: string | null;
    call: (
      method: TelegramApiMethod,
      payload: Record<string, unknown>,
      upload?: TelegramUpload,
    ) => Promise<unknown>;
    store?: TelegramBotStore;
    listMatches?: typeof listUserFaceitDemoMoments;
    listVideos?: typeof listUserHighlightVideos;
  },
): void {
  const store = options.store ?? telegramBotStore;
  const listMatches = options.listMatches ?? listUserFaceitDemoMoments;
  const listVideos = options.listVideos ?? listUserHighlightVideos;

  void app.register(async (mini) => {
    mini.decorateRequest("miniAppPerson", null);

    mini.addHook("onRequest", async (request, reply) => {
      reply.header("cache-control", "no-store");
      if (!options.botToken) {
        return reply.code(503).send({ error: "Mini app is off", code: "mini_app_not_configured" });
      }
      const user = telegramUserFromHeader(request.headers.authorization, options.botToken);
      if (!user) {
        return reply.code(401).send({
          error: "Open from Telegram",
          code: "telegram_sign_in_required",
        });
      }
      const telegramUserId = String(user.id);
      const known = await store.user(telegramUserId, detectLanguage(user.language_code));
      request.miniAppPerson = {
        telegramUserId, language: known.language, newsEnabled: known.newsEnabled,
        paperEnabled: known.paperEnabled,
      };
    });

    const person = (request: FastifyRequest) => request.miniAppPerson!;
    const account = (request: FastifyRequest): Promise<BotAccount | null> =>
      store.account(person(request).telegramUserId);
    const notLinked = { error: "Account is not connected", code: "not_linked" };
    const idSchema = z.object({ id: z.uuid() });

    registerDemoUploadRoutes(mini, {
      prefix: "/demo-uploads",
      getUserId: async (request) => (await account(request))?.userId ?? null,
    });

    mini.get("/me", async (request) => {
      const { language, newsEnabled, paperEnabled } = person(request);
      const linked = await account(request);
      return {
        language,
        newsEnabled,
        paperEnabled,
        account: linked && {
          steamName: linked.steamName,
          steamLinked: linked.steamLinked,
          matchCodesSaved: linked.matchCodesSaved,
          delivery: linked.notificationsEnabled,
          clipsUsed: linked.clipsUsed,
          clipLimit: linked.clipLimit,
          clipDays: linked.clipDays,
          nextClipDay: linked.nextClipDay,
          storage: linked.storage,
        },
      };
    });

    mini.get("/matches", async (request, reply) => {
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      const { language } = person(request);
      const { processing, moments } = await listMatches(linked.userId);
      return {
        matches: processing.slice(0, matchLimit).map((match) => {
          const own = moments.filter((item) => item.provider_match_id === match.provider_match_id);
          // Recording a clip reuses the match's job, so only a finished parse
          // tells whether the match itself is ready.
          const ready = match.parsed_at !== null;
          return {
            id: match.provider_match_id,
            state: ready ? "ready" : match.status === "failed" ? "failed" : "waiting",
            map: mapTitle(match.map_name),
            rounds: match.round_count,
            player: match.player,
            canClip: match.demo_available,
            hasVoices: match.is_faceit,
            playedAt: match.played_at,
            foundAt: match.parsed_at ?? (match.status === "failed" ? match.found_at : null),
            moments: own
              .sort((left, right) => (right.score ?? 0) - (left.score ?? 0))
              .map((moment) => {
                const failed = moment.render_status === "failed" || moment.render_status === "blocked";
                const open = moment.render_status === null || moment.render_status === "cancelled" ||
                  (failed && !finalFailures.has(moment.render_error_code ?? ""));
                return {
                  id: moment.moment_id,
                  type: moment.moment_type,
                  title: momentTitle(moment.moment_type, language),
                  round: moment.round_number,
                  kills: moment.kill_count,
                  headshots: moment.headshot_count,
                  weapon: moment.weapon,
                  score: moment.score,
                  clip: moment.render_status,
                  progress: moment.clip_progress,
                  problem: failed ? failureReason(moment.render_error_code, language) : null,
                  canCreate: open && moment.demo_available,
                };
              }),
          };
        }),
      };
    });

    const answerCreated = (request: FastifyRequest, reply: FastifyReply, code: string | null) => {
      if (!code) return reply.code(202).send({ status: "queued" });
      return reply.code(code === "moment_not_found" ? 404 : 409).send({
        error: "Clip could not be created",
        code,
        message: createError(code, person(request).language),
      });
    };

    mini.post("/matches/:matchId/rounds/:round/clip", async (request, reply) => {
      const params = roundParams.safeParse(request.params);
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      return answerCreated(request, reply, params.success
        ? await store.createRoundClip(linked.userId, params.data.matchId, params.data.round, readClipChoices(request.body))
        : "moment_not_found");
    });

    mini.post("/moments/:id/clip", async (request, reply) => {
      const params = idSchema.safeParse(request.params);
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      return answerCreated(request, reply, params.success
        ? await store.createClip(linked.userId, params.data.id, readClipChoices(request.body))
        : "moment_not_found");
    });

    mini.get("/clips", async (request, reply) => {
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      const { language } = person(request);
      const videos = await listVideos(linked.userId);
      return {
        clips: videos
          .sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at))
          .map((video) => {
            const key = `?key=${encodeURIComponent(createClipKey(video.video_id, linked.userId))}`;
            return {
              id: video.video_id,
              momentId: video.moment_id,
              type: video.moment_type,
              title: momentTitle(video.moment_type, language),
              map: mapTitle(video.map_name),
              round: video.round_number,
              kills: video.kill_count,
              headshots: video.headshot_count,
              weapon: video.weapon,
              hasVertical: video.vertical_file_size_bytes !== null,
              isVertical: video.height > video.width,
              seconds: Math.round(video.duration_ms / 1000),
              createdAt: video.created_at,
              sharePath: video.share_path,
              kept: video.is_kept,
              video: `${video.stream_url}${key}`,
              picture: video.thumbnail_url && `${video.thumbnail_url}${key}`,
            };
          }),
      };
    });

    // Puts the clip into the chat with the bot, where it can be forwarded.
    mini.post("/clips/:id/send", async (request, reply) => {
      const params = idSchema.safeParse(request.params);
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      const { language, telegramUserId } = person(request);
      const clip = params.success ? await store.clip(linked.userId, params.data.id) : null;
      if (!clip) {
        return reply.code(404).send({
          error: "Clip not found", code: "clip_not_found", message: botCopy[language].clipMissing,
        });
      }
      const vertical = z.object({ vertical: z.literal(true) }).safeParse(request.body).success;
      if (vertical && !clip.hasVertical) {
        return reply.code(404).send({
          error: "Clip not found", code: "clip_not_found", message: botCopy[language].clipMissing,
        });
      }
      if (!await isChannelMember(options.call, telegramUserId, () =>
        request.log.warn({ stage: "mini_app_channel_check_failed" }))) {
        return reply.code(403).send({
          error: "Not in the channel", code: notInChannel, message: botCopy[language].channel.send,
        });
      }
      const fileId = vertical ? clip.verticalFileId : clip.fileId;
      if (fileId) {
        try {
          await options.call("sendVideo", {
            chat_id: telegramUserId,
            video: fileId,
            supports_streaming: true,
            caption: clipCaption(clip, language, null),
            parse_mode: "HTML",
            reply_markup: clipKeyboard(
              language, options.siteUrl, clip.videoId, otherCopy(clip, vertical),
            ),
          });
          return { status: "sent" };
        } catch {
          // Telegram may have dropped the file; the worker uploads it again.
          request.log.warn({ stage: "mini_app_clip_resend_failed" });
        }
      }
      if (!linked.notificationsEnabled) {
        return reply.code(409).send({
          error: "Clip delivery is off",
          code: "delivery_off",
          message: botCopy[language].clipNeedsDelivery,
        });
      }
      const queued = await store.queueClip(linked.userId, clip.videoId, vertical);
      if (!queued && clip.hasVertical) {
        // The other copy may be on its way; this one has to be asked for again.
        return reply.code(409).send({
          error: "Clip is already being sent",
          code: "already_sending",
          message: botCopy[language].clipInQueue,
        });
      }
      return reply.code(202).send({ status: "queued" });
    });

    mini.post("/clips/:id/delete", async (request, reply) => {
      const params = idSchema.safeParse(request.params);
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      if (!params.success || !await store.deleteClip(linked.userId, params.data.id)) {
        return reply.code(404).send({
          error: "Clip not found",
          code: "clip_not_found",
          message: botCopy[person(request).language].clipMissing,
        });
      }
      return { status: "deleted" };
    });

    mini.post("/clips/:id/keep", async (request, reply) => {
      const params = idSchema.safeParse(request.params);
      const body = z.object({ keep: z.boolean() }).safeParse(request.body);
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      if (!body.success) return reply.code(400).send({ error: "Invalid request", code: "invalid" });
      if (!params.success || !await store.keepClip(linked.userId, params.data.id, body.data.keep)) {
        return reply.code(404).send({
          error: "Clip not found",
          code: "clip_not_found",
          message: botCopy[person(request).language].clipMissing,
        });
      }
      return { kept: body.data.keep };
    });

    mini.post("/clips/:id/share", async (request, reply) => {
      const params = idSchema.safeParse(request.params);
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      const body = z.object({ open: z.boolean() }).safeParse(request.body);
      if (!body.success) return reply.code(400).send({ error: "Invalid request", code: "invalid" });
      const { open } = body.data;
      const path = !params.success
        ? null
        : open
          ? await store.shareClip(linked.userId, params.data.id)
          : await store.unshareClip(linked.userId, params.data.id);
      if (!path) {
        return reply.code(404).send({
          error: "Clip not found",
          code: "clip_not_found",
          message: botCopy[person(request).language].clipMissing,
        });
      }
      return { sharePath: open ? path : null };
    });

    mini.get("/achievements", async (request, reply) => {
      const linked = await account(request);
      return linked ? store.achievements(linked.userId) : reply.code(409).send(notLinked);
    });

    mini.get("/saves", async (request, reply) => {
      const linked = await account(request);
      return linked ? store.saves(linked.userId) : reply.code(409).send(notLinked);
    });

    mini.get("/coach", async (request, reply) => {
      const linked = await account(request);
      return linked ? store.coach(linked.userId) : reply.code(409).send(notLinked);
    });

    mini.post("/coach", async (request, reply) => {
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      const body = drillChoice.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ error: "Invalid request", code: "invalid" });
      return store.startDrill(linked.userId, body.data.kind);
    });

    mini.get("/growth", async (request, reply) => {
      const linked = await account(request);
      return linked ? store.growth(linked.userId) : reply.code(409).send(notLinked);
    });

    mini.get("/friends", async (request, reply) => {
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      return store.friends(linked.userId);
    });

    mini.get("/invite", async (request, reply) => {
      const linked = await account(request);
      return linked ? store.invite(linked.userId) : reply.code(409).send(notLinked);
    });

    // A web page inside Telegram cannot share a file everywhere, but a picture
    // in the bot's chat can always be forwarded.
    const sendPicture = async (request: FastifyRequest, picture: Uint8Array | null) => {
      const failed = { error: "Picture was not sent", code: "picture_not_sent" };
      if (!picture) return { status: 404, body: failed };
      const { language, telegramUserId } = person(request);
      try {
        await options.call("sendPhoto", { chat_id: telegramUserId }, {
          field: "photo", type: "image/png", data: picture, name: "nishon.png",
        });
        return { status: 200, body: { status: "sent" } };
      } catch {
        request.log.warn({ stage: "mini_app_picture_failed" });
        return {
          status: 502, body: { ...failed, message: friendsText[language].friendsPictureError },
        };
      }
    };

    mini.post("/achievements/send", async (request, reply) => {
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      const achievements = await store.achievements(linked.userId);
      const { status, body } = await sendPicture(request, achievements.matches === 0
        ? null
        : await renderAchievementsImage(achievements, person(request).language));
      return reply.code(status).send(body);
    });

    mini.post("/friends/:steamId/send", async (request, reply) => {
      const linked = await account(request);
      if (!linked) return reply.code(409).send(notLinked);
      const { steamId } = request.params as { steamId: string };
      const friend = (await store.friends(linked.userId)).friends.find((item) => item.steamId === steamId);
      const { status, body } = await sendPicture(request, friend
        ? await renderFriendsImage(friend, person(request).language)
        : null);
      return reply.code(status).send(body);
    });

    mini.post("/settings", async (request, reply) => {
      const body = settingsSchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ error: "Invalid settings", code: "invalid" });
      const { telegramUserId } = person(request);
      const { language, news, paper, delivery } = body.data;
      if (language !== undefined) await store.setLanguage(telegramUserId, language);
      if (news !== undefined) await store.setNews(telegramUserId, news);
      if (paper !== undefined) await store.setPaper(telegramUserId, paper);
      if (delivery !== undefined) {
        const linked = await account(request);
        if (!linked) return reply.code(409).send(notLinked);
        await store.setNotifications(linked.userId, delivery);
      }
      return { status: "saved" };
    });
  }, { prefix: "/api/app" });
}
