import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { telegramUserFromHeader } from "../auth/telegram.js";
import { getMutationSecurityError } from "../auth/requestSecurity.js";
import { problemKinds } from "./adminActions.js";
import { siteSwitches } from "./siteSwitches.js";
import { adminPanelStore, userGroups, type AdminPanelStore } from "./adminPanelStore.js";

// Telegram signs new data each time the panel is opened.
const maxAgeSeconds = 60 * 60;
const pageSize = 20;

declare module "fastify" {
  interface FastifyRequest {
    adminId: string;
  }
}

// Inside Telegram the panel has no session: every request carries the data
// Telegram signed for the person who opened it, checked against the owners.
export function getAdminError(
  authorization: string | undefined,
  options: { botToken: string | undefined; adminIds: readonly string[] },
): { statusCode: 401 | 403 | 503; code: string } | null {
  if (!options.botToken || options.adminIds.length === 0) {
    return { statusCode: 503, code: "admin_panel_not_configured" };
  }
  const user = telegramUserFromHeader(authorization, options.botToken, maxAgeSeconds);
  if (!user) return { statusCode: 401, code: "telegram_sign_in_required" };
  return options.adminIds.includes(String(user.id))
    ? null
    : { statusCode: 403, code: "not_an_admin" };
}

export function registerAdminRoutes(
  app: FastifyInstance,
  options: {
    botToken: string | undefined;
    adminIds: readonly string[];
    // The site's address, and the owner's Telegram id behind a site session.
    // Without them the panel opens only inside Telegram.
    site?: {
      origin: string;
      owner: (request: FastifyRequest) => Promise<"signed_out" | string | null>;
    };
    store?: AdminPanelStore;
  },
): void {
  const store = options.store ?? adminPanelStore;

  void app.register(async (admin) => {
    admin.decorateRequest("adminId", "");

    admin.addHook("onRequest", async (request: FastifyRequest, reply: FastifyReply) => {
      reply.header("cache-control", "no-store");
      const refuse = (statusCode: number, code: string) =>
        reply.code(statusCode).send({ error: "Admin access required", code });
      if (request.headers.authorization || !options.site) {
        const error = getAdminError(request.headers.authorization, options);
        if (error) return refuse(error.statusCode, error.code);
        request.adminId = String(
          telegramUserFromHeader(request.headers.authorization, options.botToken!, maxAgeSeconds)!.id,
        );
        return;
      }
      if (options.adminIds.length === 0) return refuse(503, "admin_panel_not_configured");
      const owner = await options.site.owner(request);
      if (owner === "signed_out") return refuse(401, "sign_in_required");
      if (!owner) return refuse(403, "not_an_admin");
      // A session cookie travels by itself, so changes also need the site's own token.
      const forged = getMutationSecurityError({
        method: request.method,
        url: "",
        origin: request.headers.origin,
        csrfHeader: request.headers["x-nishon-csrf"],
        csrfCookie: request.cookies?.nishon_csrf,
      }, options.site.origin);
      if (forged) return refuse(403, "csrf");
      request.adminId = owner;
    });

    // Answers with the reason an action failed, or writes it into the log.
    const finish = async (
      request: FastifyRequest,
      reply: FastifyReply,
      code: string | null,
      action: string,
      subject: string | null,
    ) => {
      if (code) {
        return reply.code(code.endsWith("_not_found") ? 404 : 409)
          .send({ error: "Action was not done", code });
      }
      await store.record(request.adminId, action, subject);
      return reply.send({ ok: true });
    };
    const invalid = (reply: FastifyReply) =>
      reply.code(400).send({ error: "Invalid request", code: "invalid_request" });

    admin.get("/overview", async () => {
      const [overview, days, services, system] = await Promise.all([
        store.overview(), store.days(), store.services(), store.system(),
      ]);
      return { overview, days, services, system };
    });

    admin.get("/problems", async () => {
      const [problems, queue] = await Promise.all([store.problems(null), store.queue()]);
      return { problems, queue };
    });

    admin.post("/problems/:kind/:id/:action", async (request, reply) => {
      const params = z.object({
        kind: z.enum(problemKinds), id: z.uuid(), action: z.enum(["retry", "hide"]),
      }).safeParse(request.params);
      if (!params.success) return invalid(reply);
      const { kind, id, action } = params.data;
      if (action === "hide") {
        await store.hide(kind, id);
        return finish(request, reply, null, "problem_hidden", kind);
      }
      return finish(request, reply, await store.retry(kind, id), "problem_retried", kind);
    });

    admin.post("/queue/:id/cancel", async (request, reply) => {
      const params = z.object({ id: z.uuid() }).safeParse(request.params);
      if (!params.success) return invalid(reply);
      return finish(request, reply, await store.cancelClip(params.data.id), "clip_cancelled", null);
    });

    admin.post("/users/:id/blocked", async (request, reply) => {
      const params = z.object({ id: z.uuid() }).safeParse(request.params);
      const body = z.strictObject({ blocked: z.boolean() }).safeParse(request.body);
      if (!params.success || !body.success) return invalid(reply);
      const name = await store.userName(params.data.id);
      return finish(
        request, reply, await store.setBlocked(params.data.id, body.data.blocked),
        body.data.blocked ? "user_blocked" : "user_unblocked", name,
      );
    });

    admin.post("/users/:id/plan", async (request, reply) => {
      const params = z.object({ id: z.uuid() }).safeParse(request.params);
      const body = z.strictObject({ plan: z.string().min(1).max(32) }).safeParse(request.body);
      if (!params.success || !body.success) return invalid(reply);
      const name = await store.userName(params.data.id);
      return finish(
        request, reply, await store.setPlan(params.data.id, body.data.plan),
        "plan_changed", `${name ?? "?"}: ${body.data.plan}`,
      );
    });

    admin.post("/users/:id/bonus", async (request, reply) => {
      const params = z.object({ id: z.uuid() }).safeParse(request.params);
      const body = z.strictObject({ clips: z.number().int().min(1).max(100) })
        .safeParse(request.body);
      if (!params.success || !body.success) return invalid(reply);
      const name = await store.userName(params.data.id);
      return finish(
        request, reply, await store.addBonus(params.data.id, body.data.clips),
        "bonus_added", `${name ?? "?"}: +${body.data.clips}`,
      );
    });

    admin.get("/settings", async () => {
      const [switches, notice] = await Promise.all([store.switches(), store.notice()]);
      return { switches, notice };
    });

    admin.post("/settings/switches/:name", async (request, reply) => {
      const params = z.object({ name: z.enum(siteSwitches) }).safeParse(request.params);
      const body = z.strictObject({ enabled: z.boolean() }).safeParse(request.body);
      if (!params.success || !body.success) return invalid(reply);
      await store.setSwitch(params.data.name, body.data.enabled);
      return finish(
        request, reply, null,
        body.data.enabled ? "switched_on" : "switched_off", params.data.name,
      );
    });

    admin.post("/settings/notice", async (request, reply) => {
      const text = z.string().trim().max(300);
      const body = z.strictObject({ enabled: z.boolean(), uz: text, ru: text, en: text })
        .refine((notice) => !notice.enabled || (notice.uz && notice.ru && notice.en))
        .safeParse(request.body);
      if (!body.success) return invalid(reply);
      await store.setNotice(body.data);
      return finish(
        request, reply, null,
        body.data.enabled ? "notice_shown" : "notice_hidden", body.data.uz,
      );
    });

    admin.get("/log", async (request, reply) => {
      const query = z.object({ before: z.string().regex(/^\d{1,18}$/).optional() })
        .safeParse(request.query);
      if (!query.success) return invalid(reply);
      const entries = await store.log(query.data.before ?? null, pageSize + 1);
      return { entries: entries.slice(0, pageSize), hasNext: entries.length > pageSize };
    });

    admin.get("/users", async (request, reply) => {
      const query = z.object({
        search: z.string().trim().max(100).default(""),
        group: z.enum(userGroups).default("all"),
        page: z.coerce.number().int().min(0).max(10_000).default(0),
      }).safeParse(request.query);
      if (!query.success) return reply.code(400).send({ error: "Invalid search" });
      const { search, group, page } = query.data;
      const [users, counts] = await Promise.all([
        store.users(search, group, pageSize + 1, page * pageSize),
        store.countUsers(search),
      ]);
      return { users: users.slice(0, pageSize), hasNext: users.length > pageSize, counts };
    });

    admin.get("/users/:id", async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).safeParse(request.params);
      const user = params.success ? await store.user(params.data.id) : null;
      return user ? { user } : reply.code(404).send({ error: "User not found" });
    });
  }, { prefix: "/api/admin" });
}
