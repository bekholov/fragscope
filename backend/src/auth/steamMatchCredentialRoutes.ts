import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import {
  getSteamMatchCredentialsStatus,
  revokeSteamMatchCredentials,
  SteamMatchCredentialsError,
  storeSteamMatchCredentials,
} from "./steamMatchCredentials.js";

const credentialsSchema = z.object({
  authenticationCode: z.string()
    .trim()
    .min(1)
    .max(512)
    .refine((value) => !Array.from(value).some((character) => {
      const codePoint = character.charCodeAt(0);
      return codePoint <= 0x1f || codePoint === 0x7f;
    })),
  matchToken: z.string()
    .trim()
    .regex(/^CSGO-[A-Za-z0-9-]{1,507}$/),
}).strict();

type SteamMatchCredentialServices = {
  getStatus: typeof getSteamMatchCredentialsStatus;
  store: typeof storeSteamMatchCredentials;
  revoke: typeof revokeSteamMatchCredentials;
  getEncryptionKey: () => string | undefined;
};

function sendCredentialError(
  request: FastifyRequest,
  reply: FastifyReply,
  error: unknown,
  stage: string,
) {
  if (error instanceof SteamMatchCredentialsError) {
    return reply.code(error.statusCode).send({
      error: error.code === "steam_account_not_linked"
        ? "Link Steam before connecting match history"
        : error.code === "steam_match_credentials_encryption_not_configured"
          ? "Steam match history encryption is not configured"
          : "Steam match history credentials could not be processed",
      code: error.code,
    });
  }
  request.log.error({ stage }, "Steam match history credential request failed");
  return reply.code(500).send({
    error: "Steam match history credentials could not be processed",
    code: "steam_match_credentials_request_failed",
  });
}

export function registerSteamMatchCredentialRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    services?: Partial<SteamMatchCredentialServices>;
  },
): void {
  const services: SteamMatchCredentialServices = {
    getStatus: options.services?.getStatus ?? getSteamMatchCredentialsStatus,
    store: options.services?.store ?? storeSteamMatchCredentials,
    revoke: options.services?.revoke ?? revokeSteamMatchCredentials,
    getEncryptionKey: options.services?.getEncryptionKey ??
      (() => config.STEAM_MATCH_HISTORY_ENCRYPTION_KEY),
  };

  app.get("/api/player/steam/match-history-credentials", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }

    try {
      return reply.send(await services.getStatus(userId));
    } catch (error) {
      return sendCredentialError(
        request,
        reply,
        error,
        "steam_match_credentials_status",
      );
    }
  });

  app.post(
    "/api/player/steam/match-history-credentials",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      const userId = await options.getUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: "Authentication required" });
      }

      const parsed = credentialsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid Steam match history credentials",
          code: "invalid_steam_match_credentials",
        });
      }

      try {
        const status = await services.store(
          userId,
          parsed.data,
          services.getEncryptionKey(),
        );
        return reply.send(status);
      } catch (error) {
        return sendCredentialError(
          request,
          reply,
          error,
          "steam_match_credentials_store",
        );
      }
    },
  );

  app.delete(
    "/api/player/steam/match-history-credentials",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      const userId = await options.getUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: "Authentication required" });
      }

      try {
        return reply.send(await services.revoke(userId));
      } catch (error) {
        return sendCredentialError(
          request,
          reply,
          error,
          "steam_match_credentials_revoke",
        );
      }
    },
  );
}
