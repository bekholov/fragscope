import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { mapTitle, type AppLanguage } from "./momentText.js";

const commentaryModel = "claude-opus-5-6";
const usageLock = [68123, 2];

const commentarySchema = z.object({
  title: z.string().describe("Clip title built on one image, at most 6 words"),
  commentary: z.string().describe("Two or three short spoken sentences that carry the image of the title"),
  tip: z.string().describe("One practical sentence for the next match"),
});

export type MomentCommentary = z.infer<typeof commentarySchema>;

// Only match events. Player names and Steam ids never leave the server.
export type CommentaryFacts = {
  momentType: string;
  map: string | null;
  round: number;
  side: string | null;
  kills: Array<{ weapon: string | null; headshot: boolean | null; secondsAfterFirst: number }>;
};

export type CommentaryWriter = (
  facts: CommentaryFacts,
  language: AppLanguage,
) => Promise<MomentCommentary & { model: string }>;

export class CommentaryError extends Error {
  constructor(
    readonly code:
      | "commentary_not_configured"
      | "moment_not_found"
      | "commentary_limit_reached"
      | "commentary_unavailable",
    readonly statusCode: number,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}

export function commentaryConfigured(): boolean {
  return Boolean(config.ANTHROPIC_API_KEY);
}

const languageNames: Record<AppLanguage, string> = {
  uz: "Uzbek, Latin script, the way players in Tashkent talk about CS2",
  ru: "Russian",
  en: "English",
};

export function buildCommentaryPrompt(
  facts: CommentaryFacts,
  language: AppLanguage,
): string {
  return [
    "Here is one moment from a player's own CS2 match, as recorded in the demo file:",
    JSON.stringify(facts),
    "",
    "Weapon names are the game's internal names; write them as players know them (m4a1 is M4A4, m4a1_silencer is M4A1-S, inferno is fire).",
    `Write in ${languageNames[language]}.`,
  ].join("\n");
}

const systemPrompt = `You are the tournament caster of Nishon, a site that turns CS2 moments into clips. For each moment you write a clip title, a short live-style call and one tip.

The player will compare your call with the clip, so use only what the facts state. The facts do not include positions, bombsites, health, economy, the score or who won the round, so leave those out instead of guessing. The tip should follow from the weapons and the timing of the kills. Keep the energy of a real cast and the humour friendly.

The title and the call are what the player shows to friends, so give each one a picture people remember. Build it on one image and carry that image through: a comparison, a turn of phrase, or a folk proverb that fits what happened. Take the image from the weapon, the map or the speed of the kills (a Negev is a rainstorm, two pistols are a duet, an AWP is a letter with one word in it), and look for a new one each time rather than these. In Uzbek, draw on Uzbek life and proverbs (a wedding, a bazaar, tea, kurash, a tandoor, a navruz drum) and write it the way it is said there, not as a translation from English. In Russian and English do the same with that language's own sayings.

One strong image is better than three. Quote only sayings that belong to everyone: never put words in the mouth of a real player, caster or writer. Compare deeds and weapons, not people, and leave out religion, politics, real wars and anything that mocks the opponent.`;

export const writeCommentaryWithClaude: CommentaryWriter = async (facts, language) => {
  if (!config.ANTHROPIC_API_KEY) {
    throw new CommentaryError("commentary_not_configured", 503);
  }
  const client = new Anthropic({
    apiKey: config.ANTHROPIC_API_KEY,
    maxRetries: 1,
    timeout: 40_000,
  });
  try {
    const message = await client.beta.messages.parse({
      model: commentaryModel,
      max_tokens: 6_000,
      system: systemPrompt,
      messages: [{ role: "user", content: buildCommentaryPrompt(facts, language) }],
      output_config: {
        effort: "medium",
        format: betaZodOutputFormat(commentarySchema),
      },
      // A declined request is answered by Anthropic's default fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    const output = message.parsed_output;
    if (message.stop_reason !== "end_turn" || !output) {
      throw new CommentaryError("commentary_unavailable", 502);
    }
    const written = {
      title: output.title.trim(),
      commentary: output.commentary.trim(),
      tip: output.tip.trim(),
    };
    if (!written.title || !written.commentary || !written.tip) {
      throw new CommentaryError("commentary_unavailable", 502);
    }
    return { ...written, model: message.model.slice(0, 64) };
  } catch (error) {
    if (error instanceof CommentaryError) throw error;
    // The status is enough to tell a bad key, no credits and overload apart.
    console.error(JSON.stringify({
      stage: "moment_commentary",
      code: error instanceof Anthropic.APIError
        ? `anthropic_api_${error.status ?? "connection"}`
        : "anthropic_invalid_output",
    }));
    throw new CommentaryError("commentary_unavailable", 502, { cause: error });
  }
};

async function reserveCall(userId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", usageLock);
    const used = await client.query<{ own: string; everyone: string }>(
      `SELECT COALESCE(SUM(calls) FILTER (WHERE user_id = $1), 0) AS own,
              COALESCE(SUM(calls), 0) AS everyone
       FROM ai_commentary_usage
       WHERE day = (NOW() AT TIME ZONE 'UTC')::date`,
      [userId],
    );
    if (
      Number(used.rows[0].own) >= config.AI_COMMENTARY_USER_DAILY_LIMIT ||
      Number(used.rows[0].everyone) >= config.AI_COMMENTARY_TOTAL_DAILY_LIMIT
    ) {
      throw new CommentaryError("commentary_limit_reached", 429);
    }
    await client.query(
      `INSERT INTO ai_commentary_usage (user_id, day, calls)
       VALUES ($1, (NOW() AT TIME ZONE 'UTC')::date, 1)
       ON CONFLICT (user_id, day) DO UPDATE
       SET calls = ai_commentary_usage.calls + 1`,
      [userId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getMomentCommentary(
  userId: string,
  momentId: string,
  language: AppLanguage,
  write: CommentaryWriter = writeCommentaryWithClaude,
): Promise<MomentCommentary> {
  // The same ownership rule as the moment list: with Steam linked, only the
  // user's own moments.
  const moment = await pool.query<{
    parse_id: string;
    moment_type: string;
    round_number: number;
    tick: string;
    player_steam_id: string;
    map_name: string | null;
  }>(
    `SELECT moment.parse_id, moment.moment_type, moment.round_number,
            moment.tick, moment.player_steam_id, parsed.map_name
     FROM faceit_demo_moments moment
     JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
     WHERE moment.id = $1 AND parsed.user_id = $2
       AND NOT EXISTS (
         SELECT 1 FROM provider_accounts steam
         WHERE steam.user_id = $2
           AND steam.provider = 'steam'
           AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
           AND steam.provider_user_id <> moment.player_steam_id
       )`,
    [momentId, userId],
  );
  const row = moment.rows[0];
  if (!row) throw new CommentaryError("moment_not_found", 404);

  const saved = await pool.query<MomentCommentary>(
    `SELECT title, commentary, tip FROM moment_commentaries
     WHERE moment_id = $1 AND user_id = $2 AND language = $3`,
    [momentId, userId, language],
  );
  if (saved.rows[0]) return saved.rows[0];
  if (write === writeCommentaryWithClaude && !commentaryConfigured()) {
    throw new CommentaryError("commentary_not_configured", 503);
  }

  const kills = await pool.query<{
    weapon: string | null;
    is_headshot: boolean | null;
    timestamp_ms: string;
    killer_team: string | null;
  }>(
    `SELECT weapon, is_headshot, timestamp_ms, killer_team
     FROM faceit_demo_kill_events
     WHERE parse_id = $1 AND round_number = $2 AND killer_steam_id = $3
       AND tick <= $4
       AND killer_team IS DISTINCT FROM victim_team
     ORDER BY tick, event_index`,
    [row.parse_id, row.round_number, row.player_steam_id, row.tick],
  );
  const firstKillAt = Number(kills.rows[0]?.timestamp_ms ?? 0);

  await reserveCall(userId);
  const written = await write({
    momentType: row.moment_type,
    map: mapTitle(row.map_name),
    round: row.round_number,
    side: kills.rows[0]?.killer_team ?? null,
    kills: kills.rows.map((kill) => ({
      weapon: kill.weapon,
      headshot: kill.is_headshot,
      secondsAfterFirst: Math.round((Number(kill.timestamp_ms) - firstKillAt) / 1000),
    })),
  }, language);

  await pool.query(
    `INSERT INTO moment_commentaries
       (moment_id, user_id, language, title, commentary, tip, model)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (moment_id, user_id, language) DO NOTHING`,
    [
      momentId, userId, language,
      written.title, written.commentary, written.tip, written.model,
    ],
  );
  return { title: written.title, commentary: written.commentary, tip: written.tip };
}
