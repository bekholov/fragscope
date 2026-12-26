import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { killTags, type DemoParserOutput } from "./demoEventModel.js";

const teamSchema = z.enum(["CT", "TERRORIST"]).nullable();
const outputSchema: z.ZodType<DemoParserOutput> = z.object({
  mapName: z.string().nullable(),
  tickRate: z.number().int().positive().nullable(),
  matchStartTick: z.number().int().nonnegative(),
  totalTicks: z.number().int().positive().nullable(),
  players: z.array(z.object({
    steamId: z.string().regex(/^[0-9]{17}$/),
    name: z.string().nullable(),
    teamNumber: z.number().int().nullable(),
    stats: z.object({
      kills: z.number().int().nonnegative(),
      deaths: z.number().int().nonnegative(),
      damage: z.number().int().nonnegative().nullable(),
      roundsWon: z.number().int().nonnegative().nullable(),
      assists: z.number().int().nonnegative(),
      kastRounds: z.number().int().nonnegative().nullable(),
    }).optional(),
  })),
  rounds: z.array(z.object({
    roundNumber: z.number().int().positive(),
    startTick: z.number().int().nonnegative(),
    endTick: z.number().int().nonnegative().nullable(),
    winnerTeam: teamSchema,
  })),
  kills: z.array(z.object({
    eventIndex: z.number().int().nonnegative(),
    roundNumber: z.number().int().positive().nullable(),
    tick: z.number().int().nonnegative(),
    timestampMs: z.number().int().nonnegative().nullable(),
    killerSteamId: z.string().regex(/^[0-9]{17}$/).nullable(),
    killerName: z.string().nullable(),
    victimSteamId: z.string().regex(/^[0-9]{17}$/).nullable(),
    victimName: z.string().nullable(),
    assisterSteamId: z.string().regex(/^[0-9]{17}$/).nullable(),
    killerTeam: teamSchema,
    victimTeam: teamSchema,
    weapon: z.string().nullable(),
    isHeadshot: z.boolean().nullable(),
    tags: z.array(z.enum(killTags)).optional(),
  })),
  aliveSnapshots: z.array(z.object({
    roundNumber: z.number().int().positive(),
    tick: z.number().int().nonnegative(),
    complete: z.boolean(),
    players: z.array(z.object({
      steamId: z.string().regex(/^[0-9]{17}$/).nullable(),
      name: z.string().nullable(),
      team: teamSchema,
      isAlive: z.boolean().nullable(),
    })),
  })),
  saves: z.array(z.object({
    eventIndex: z.number().int().nonnegative(),
    roundNumber: z.number().int().positive(),
    saverSteamId: z.string().regex(/^[0-9]{17}$/),
    savedSteamId: z.string().regex(/^[0-9]{17}$/),
    healthLeft: z.number().int().positive(),
    reactionMs: z.number().int().nonnegative(),
  })).nullable().optional(),
});

export class DemoParserProcessError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(code);
    this.name = "DemoParserProcessError";
  }
}

function isParserEnvelope(
  value: unknown,
): value is { ok: true; result: unknown } | { ok: false; code: string } {
  if (typeof value !== "object" || value === null) return false;
  const envelope = value as { ok?: unknown; code?: unknown };
  if (envelope.ok === true) return "result" in value;
  return envelope.ok === false && typeof envelope.code === "string";
}

export async function parseDemoInChildProcess(
  filePath: string,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<DemoParserOutput> {
  const scriptPath = fileURLToPath(
    new URL("./parserChild.ts", import.meta.url),
  );
  const child = spawn(
    process.execPath,
    [...process.execArgv, scriptPath],
    {
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
    },
  );

  return new Promise((resolve, reject) => {
    const output: Buffer[] = [];
    let outputBytes = 0;
    let outputTooLarge = false;
    let settled = false;

    const finish = (error?: Error, result?: DemoParserOutput) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      if (error) reject(error);
      else if (result) resolve(result);
      else reject(new DemoParserProcessError("parser_process_failed", false));
    };
    const abort = () => {
      child.kill();
      finish(new DemoParserProcessError("parser_cancelled", true));
    };
    const timeout = setTimeout(() => {
      child.kill();
      finish(new DemoParserProcessError("parser_timeout", true));
    }, timeoutMs);

    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });

    child.once("error", () => {
      finish(new DemoParserProcessError("parser_process_start_failed", true));
    });
    child.stdin.once("error", () => {
      finish(new DemoParserProcessError("parser_process_input_failed", true));
    });
    child.stdout.on("data", (chunk: Buffer) => {
      outputBytes += chunk.length;
      if (outputBytes > 64 * 1024 * 1024) {
        outputTooLarge = true;
        child.kill();
        return;
      }
      output.push(chunk);
    });
    child.once("close", (code) => {
      if (outputTooLarge) {
        finish(new DemoParserProcessError("parser_output_too_large", false));
        return;
      }
      if (code !== 0) {
        finish(new DemoParserProcessError("parser_process_crashed", true));
        return;
      }

      let envelope: unknown;
      try {
        envelope = JSON.parse(Buffer.concat(output).toString("utf8")) as unknown;
      } catch {
        finish(new DemoParserProcessError("parser_output_invalid", false));
        return;
      }
      if (!isParserEnvelope(envelope)) {
        finish(new DemoParserProcessError("parser_output_invalid", false));
        return;
      }
      if (!envelope.ok) {
        finish(new DemoParserProcessError(envelope.code, false));
        return;
      }
      const parsed = outputSchema.safeParse(envelope.result);
      if (!parsed.success) {
        finish(new DemoParserProcessError("parser_output_invalid", false));
        return;
      }
      finish(undefined, parsed.data);
    });

    child.stdin.end(JSON.stringify({ filePath }));
  });
}
