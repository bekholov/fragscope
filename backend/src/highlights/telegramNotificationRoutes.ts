import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  getTelegramNotificationSettings,
  setTelegramClipNotifications,
  TelegramDeliveryError,
} from "./telegramNotifications.js";

export function registerTelegramNotificationRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    getSettings?: typeof getTelegramNotificationSettings;
    setEnabled?: typeof setTelegramClipNotifications;
  },
): void {
  app.get("/api/player/telegram/notifications", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return reply.code(401).send({ error: "Authentication required" });
    return reply.send(await (options.getSettings ?? getTelegramNotificationSettings)(userId));
  });

  app.post("/api/player/telegram/notifications", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return reply.code(401).send({ error: "Authentication required" });
    const body = z.object({ enabled: z.boolean() }).safeParse(request.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Invalid notification preference" });
    }
    try {
      return reply.send(
        await (options.setEnabled ?? setTelegramClipNotifications)(
          userId,
          body.data.enabled,
        ),
      );
    } catch (error) {
      if (error instanceof TelegramDeliveryError) {
        const statusCode = error.code === "telegram_account_not_linked"
          ? 409
          : error.code === "telegram_bot_not_configured"
            ? 503
            : 400;
        return reply.code(statusCode).send({
          error: "Telegram notifications could not be updated",
          code: error.code,
        });
      }
      throw error;
    }
  });
}
