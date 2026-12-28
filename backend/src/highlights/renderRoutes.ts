import { clipRefusal } from "../admin/siteSwitches.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { takeWelcomeClip } from "../db/welcomeClips.js";
import { hasRoomForClips } from "./clipStorage.js";
import {
  lockActiveSubscriptionPlan,
  reserveClips,
} from "./subscriptions.js";

export const roundParams = z.object({
  matchId: z.string().min(1).max(128),
  round: z.coerce.number().int().min(1).max(200),
});

export type RenderRetryResult =
  | { ok: true }
  | {
      ok: false;
      statusCode: 404 | 409 | 503;
      code: string;
    };

export type CreateClipResult =
  | { ok: true; renderJobId: string; status: "queued" }
  | { ok: false; statusCode: 404 | 409 | 503; code: string };

export type ClipChoices = {
  gift?: boolean;
  /** Teammates' voices, which only FACEIT recordings hold. */
  voices?: boolean;
  format?: ClipFormat;
};

/** 16:9, 9:16 for TikTok, or both, which counts as two clips. */
export const clipFormats = ["wide", "vertical", "both"] as const;
export type ClipFormat = typeof clipFormats[number];

const choicesSchema = z.object({
  voices: z.boolean().catch(false),
  format: z.enum(clipFormats).catch("wide"),
});

/** What the person chose before asking for a clip; without a word, one 16:9 clip and no voices. */
export function readClipChoices(body: unknown): Required<Omit<ClipChoices, "gift">> {
  const choices = choicesSchema.safeParse(body);
  return choices.success ? choices.data : { voices: false, format: "wide" };
}

export async function createUserClipJob(
  userId: string,
  momentId: string,
  { gift = false, voices = false, format = gift ? "both" : "wide" }: ClipChoices = {},
): Promise<CreateClipResult> {
  // The gift is one clip, and its second copy comes with it.
  const cost = format === "both" && !gift ? 2 : 1;
  const refusal = await clipRefusal(userId);
  if (refusal) return { ok: false, statusCode: 409, code: refusal };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{
      highlight_job_id: string;
      source_provider: string;
      parse_id: string;
      clip_start_tick: string | number | null;
      clip_end_tick: string | number | null;
      tick_rate: number | null;
      existing_render_id: string | null;
      existing_status: string | null;
    }>(
      `SELECT moment.id, highlight.id AS highlight_job_id,
              highlight.source_provider,
              moment.parse_id, moment.clip_start_tick, moment.clip_end_tick,
              parsed.tick_rate,
              render.id AS existing_render_id, render.status AS existing_status
       FROM faceit_demo_moments moment
       JOIN faceit_demo_parses parsed
         ON parsed.id = moment.parse_id
        AND parsed.user_id = $2
       JOIN highlight_jobs highlight
         ON highlight.id = parsed.highlight_job_id
        AND highlight.user_id = $2
       JOIN matches match
         ON match.id = highlight.match_id
        AND match.provider = highlight.source_provider
       JOIN match_players match_player
         ON match_player.match_id = match.id
        AND match_player.provider = match.provider
       JOIN provider_accounts account
         ON account.user_id = $2
        AND account.provider = match.provider
        AND account.provider_user_id = match_player.provider_player_id
        AND (account.linkage_status = 'verified'
          OR (account.provider = 'steam' AND account.verified_at IS NOT NULL))
       LEFT JOIN highlight_render_jobs render
         ON render.moment_id = moment.id
        AND render.user_id = $2
       WHERE moment.id = $1
       FOR UPDATE OF moment`,
      [momentId, userId],
    );
    const job = result.rows[0];
    if (!job) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 404, code: "moment_not_found" };
    }
    if (job.existing_render_id) {
      await client.query("ROLLBACK");
      if (job.existing_status === "completed") {
        return { ok: false, statusCode: 409, code: "clip_already_created" };
      }
      return { ok: false, statusCode: 409, code: "clip_already_requested" };
    }
    if (!config.CS2_CAPTURE_ADAPTER || !config.CS2_CAPTURE_ADAPTER_VERSION) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 503, code: "capture_adapter_not_configured" };
    }
    if (
      job.clip_start_tick === null ||
      job.clip_end_tick === null ||
      Number(job.clip_end_tick) <= Number(job.clip_start_tick) ||
      !job.tick_rate ||
      job.tick_rate <= 0
    ) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "clip_boundaries_unavailable" };
    }

    const plan = await lockActiveSubscriptionPlan(client, userId);
    if (!plan) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "subscription_required" };
    }
    if (plan.maxConcurrentRenders <= 0) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "rendering_disabled" };
    }
    if (!(await hasRoomForClips(client, userId, plan, cost))) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "video_storage_limit_reached" };
    }
    if (gift && !(await takeWelcomeClip(client, userId))) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "welcome_clip_taken" };
    }
    const reserved = await reserveClips(client, userId, plan, cost);
    if ("code" in reserved) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: reserved.code };
    }

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO highlight_render_jobs
         (highlight_job_id, moment_id, parse_id, user_id, status, stage,
          entitlement_reserved, quota_period_start, source_provider, is_automatic, with_voices,
          video_format, clip_cost, quota_day, bonus_clips)
       VALUES ($1, $2, $3, $4, 'queued', 'capture', TRUE, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (moment_id) DO NOTHING
       RETURNING id`,
      [
        job.highlight_job_id,
        momentId,
        job.parse_id,
        userId,
        reserved.periodStart,
        job.source_provider,
        gift,
        voices,
        format,
        cost,
        reserved.day,
        reserved.bonus,
      ],
    );
    if (!inserted.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "clip_already_requested" };
    }
    await client.query(
      `UPDATE highlight_jobs
       SET status = 'queued', stage = 'rendering', progress = 0,
           error_code = NULL, completed_at = NULL, updated_at = NOW()
       WHERE id = $1 AND user_id = $2`,
      [job.highlight_job_id, userId],
    );
    await client.query("COMMIT");
    return { ok: true, renderJobId: inserted.rows[0].id, status: "queued" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function retryUserRenderJob(
  userId: string,
  renderJobId: string,
): Promise<RenderRetryResult> {
  const refusal = await clipRefusal(userId);
  if (refusal) return { ok: false, statusCode: 409, code: refusal };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{
      highlight_job_id: string;
      status: string;
      clip_cost: number;
      clip_start_tick: string | number | null;
      clip_end_tick: string | number | null;
      tick_rate: number | null;
    }>(
      `SELECT render.highlight_job_id, render.status, render.clip_cost,
              moment.clip_start_tick, moment.clip_end_tick, parsed.tick_rate
       FROM highlight_render_jobs render
       JOIN faceit_demo_moments moment ON moment.id = render.moment_id
       JOIN faceit_demo_parses parsed
         ON parsed.id = render.parse_id AND parsed.user_id = render.user_id
       JOIN highlight_jobs highlight
         ON highlight.id = render.highlight_job_id
        AND highlight.user_id = render.user_id
       JOIN matches match
         ON match.id = highlight.match_id AND match.provider = highlight.source_provider
       JOIN match_players match_player
         ON match_player.match_id = match.id AND match_player.provider = match.provider
       JOIN provider_accounts account
         ON account.user_id = render.user_id
        AND account.provider = match.provider
        AND account.provider_user_id = match_player.provider_player_id
        AND (account.linkage_status = 'verified'
          OR (account.provider = 'steam' AND account.verified_at IS NOT NULL))
       WHERE render.id = $1 AND render.user_id = $2
       FOR UPDATE OF render`,
      [renderJobId, userId],
    );
    const job = result.rows[0];
    if (!job) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 404, code: "render_job_not_found" };
    }
    if (job.status !== "failed" && job.status !== "blocked") {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "render_job_not_retryable" };
    }
    if (!config.CS2_CAPTURE_ADAPTER || !config.CS2_CAPTURE_ADAPTER_VERSION) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        statusCode: 503,
        code: "capture_adapter_not_configured",
      };
    }
    if (
      job.clip_start_tick === null ||
      job.clip_end_tick === null ||
      Number(job.clip_end_tick) <= Number(job.clip_start_tick) ||
      !job.tick_rate ||
      job.tick_rate <= 0
    ) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "clip_boundaries_unavailable" };
    }

    const plan = await lockActiveSubscriptionPlan(client, userId);
    if (!plan) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "subscription_required" };
    }
    if (plan.maxConcurrentRenders <= 0) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "rendering_disabled" };
    }
    if (!(await hasRoomForClips(client, userId, plan, job.clip_cost))) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: "video_storage_limit_reached" };
    }
    const reserved = await reserveClips(client, userId, plan, job.clip_cost);
    if ("code" in reserved) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 409, code: reserved.code };
    }

    await client.query(
      `UPDATE highlight_render_jobs
       SET status = 'queued', stage = 'capture', progress = 0,
           attempts = 0, next_run_at = NOW(), error_code = NULL,
           entitlement_error_code = NULL, entitlement_reserved = TRUE,
           quota_period_start = $2, quota_day = $4, bonus_clips = $5, locked_at = NULL,
           lease_expires_at = NULL, locked_by = NULL,
           completed_at = NULL, updated_at = NOW(),
           is_automatic = FALSE, failure_notified_at = NULL
       WHERE id = $1 AND user_id = $3`,
      [renderJobId, reserved.periodStart, userId, reserved.day, reserved.bonus],
    );
    await client.query(
      `UPDATE highlight_jobs
       SET status = 'queued', stage = 'rendering', progress = 0,
           error_code = NULL, completed_at = NULL, updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status IN ('failed', 'blocked')`,
      [job.highlight_job_id, userId],
    );
    await client.query("COMMIT");
    return { ok: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function registerHighlightRenderRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    retry?: typeof retryUserRenderJob;
    create?: typeof createUserClipJob;
    createRound?: (
      userId: string, providerMatchId: string, roundNumber: number, choices?: ClipChoices,
    ) => Promise<CreateClipResult>;
  },
): void {
  app.post(
    "/api/player/highlights/moments/:momentId/create",
    async (request, reply) => {
      const userId = await options.getUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: "Authentication required" });
      }
      const params = z.object({ momentId: z.string().uuid() })
        .safeParse(request.params);
      if (!params.success) {
        return reply.code(404).send({ error: "Moment not found" });
      }
      const result = await (options.create ?? createUserClipJob)(
        userId,
        params.data.momentId,
        readClipChoices(request.body),
      );
      if (!result.ok) {
        return reply.code(result.statusCode).send({
          error: "Clip could not be created",
          code: result.code,
        });
      }
      return reply.code(202).send({
        status: "queued",
        render_job_id: result.renderJobId,
      });
    },
  );
  app.post(
    "/api/player/highlights/matches/:matchId/rounds/:round/create",
    async (request, reply) => {
      const userId = await options.getUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: "Authentication required" });
      }
      const params = roundParams.safeParse(request.params);
      if (!params.success || !options.createRound) {
        return reply.code(404).send({ error: "Round not found" });
      }
      const result = await options.createRound(
        userId, params.data.matchId, params.data.round, readClipChoices(request.body),
      );
      if (!result.ok) {
        return reply.code(result.statusCode).send({
          error: "Clip could not be created",
          code: result.code,
        });
      }
      return reply.code(202).send({ status: "queued", render_job_id: result.renderJobId });
    },
  );
  app.post(
    "/api/player/highlights/render-jobs/:renderJobId/retry",
    async (request, reply) => {
      const userId = await options.getUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: "Authentication required" });
      }
      const params = z.object({ renderJobId: z.string().uuid() })
        .safeParse(request.params);
      if (!params.success) {
        return reply.code(404).send({ error: "Render job not found" });
      }
      const result = await (options.retry ?? retryUserRenderJob)(
        userId,
        params.data.renderJobId,
      );
      if (!result.ok) {
        return reply.code(result.statusCode).send({
          error: "Render job could not be retried",
          code: result.code,
        });
      }
      return reply.code(202).send({ status: "queued" });
    },
  );
}
