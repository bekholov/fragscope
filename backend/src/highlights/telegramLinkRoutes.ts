import type { FastifyInstance, FastifyRequest } from "fastify";
import { config } from "../config.js";
import {
  createTelegramLinkCode,
  type TelegramLinkCode,
} from "./telegramLinking.js";

export function registerTelegramLinkRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    createCode?: typeof createTelegramLinkCode;
    isBotConfigured?: () => boolean;
  },
): void {
  app.post(
    "/api/player/telegram/link-code",
    {
      config: {
        rateLimit: { max: 3, timeWindow: "15 minutes" },
      },
    },
    async (request, reply) => {
      const userId = await options.getUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: "Authentication required" });
      }
      if (!(options.isBotConfigured?.() ?? Boolean(config.TELEGRAM_BOT_TOKEN))) {
        return reply.code(503).send({
          error: "Telegram linking is not configured",
          code: "telegram_bot_not_configured",
        });
      }

      try {
        const result: TelegramLinkCode = await (
          options.createCode ?? createTelegramLinkCode
        )(userId);
        return reply.send(result);
      } catch (error) {
        if (error instanceof Error && error.message === "account_not_found") {
          return reply.code(404).send({ error: "Account not found" });
        }
        throw error;
      }
    },
  );
}
