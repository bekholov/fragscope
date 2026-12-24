import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { validateTelegramInitData } from "../auth/telegram.js";
import { adminPanelStore, type AdminPanelStore } from "./adminPanelStore.js";

// Telegram signs new data each time the panel is opened.
const maxAgeSeconds = 60 * 60;
const pageSize = 20;

// The panel has no session: every request carries the data Telegram signed for
// the person who opened it, and is checked against the list of owners.
export function getAdminError(
  authorization: string | undefined,
  options: { botToken: string | undefined; adminIds: readonly string[] },
): { statusCode: 401 | 403 | 503; code: string } | null {
  if (!options.botToken || options.adminIds.length === 0) {
    return { statusCode: 503, code: "admin_panel_not_configured" };
  }
  const initData = authorization?.startsWith("tma ") ? authorization.slice(4) : "";
  const telegram = initData && initData.length <= 8192
    ? validateTelegramInitData(initData, options.botToken, maxAgeSeconds)
    : null;
  if (!telegram) return { statusCode: 401, code: "telegram_sign_in_required" };
  return options.adminIds.includes(String(telegram.user.id))
    ? null
    : { statusCode: 403, code: "not_an_admin" };
}

export function registerAdminRoutes(
  app: FastifyInstance,
  options: {
    botToken: string | undefined;
    adminIds: readonly string[];
    store?: AdminPanelStore;
  },
): void {
  const store = options.store ?? adminPanelStore;

  void app.register(async (admin) => {
    admin.addHook("onRequest", async (request: FastifyRequest, reply: FastifyReply) => {
      reply.header("cache-control", "no-store");
      const error = getAdminError(request.headers.authorization, options);
      if (error) {
        return reply.code(error.statusCode).send({
          error: "Admin access required",
          code: error.code,
        });
      }
    });

    admin.get("/overview", async () => {
      const [overview, days] = await Promise.all([store.overview(), store.days()]);
      return { overview, days };
    });

    admin.get("/problems", async () => {
      const [errors, clips] = await Promise.all([store.errors(), store.failedClips()]);
      return { errors, clips };
    });

    admin.post("/clips/:id/retry", async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).safeParse(request.params);
      if (!params.success) {
        return reply.code(404).send({ error: "Clip not found", code: "render_job_not_found" });
      }
      const code = await store.retryClip(params.data.id);
      if (code) {
        return reply.code(code === "render_job_not_found" ? 404 : 409)
          .send({ error: "Clip could not be retried", code });
      }
      return reply.code(202).send({ status: "queued" });
    });

    admin.get("/users", async (request, reply) => {
      const query = z.object({
        search: z.string().trim().max(100).default(""),
        page: z.coerce.number().int().min(0).max(10_000).default(0),
      }).safeParse(request.query);
      if (!query.success) return reply.code(400).send({ error: "Invalid search" });
      const users = await store.users(
        query.data.search,
        pageSize + 1,
        query.data.page * pageSize,
      );
      return { users: users.slice(0, pageSize), hasNext: users.length > pageSize };
    });

    admin.get("/users/:id", async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).safeParse(request.params);
      const user = params.success ? await store.user(params.data.id) : null;
      return user ? { user } : reply.code(404).send({ error: "User not found" });
    });
  }, { prefix: "/api/admin" });
}
