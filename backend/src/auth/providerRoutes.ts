import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { deleteAccount } from "./accountDeletion.js";
import { unlinkProviderAccount } from "./providerAccounts.js";

export function registerProviderAccountRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    unlink?: typeof unlinkProviderAccount;
    remove?: (userId: string) => Promise<boolean>;
    endSession?: (reply: FastifyReply) => void;
  },
): void {
  // The whole account with everything kept about the person.
  app.delete("/api/account", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return reply.code(401).send({ error: "Authentication required" });
    try {
      await (options.remove ?? deleteAccount)(userId);
    } catch {
      request.log.error({ stage: "account_deletion" }, "account could not be deleted");
      return reply.code(503).send({
        error: "The account could not be deleted", code: "account_deletion_failed",
      });
    }
    options.endSession?.(reply);
    return reply.send({ deleted: true });
  });

  app.delete("/api/accounts/:provider", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }

    const parsed = z.object({
      provider: z.enum(["telegram", "steam", "faceit"]),
    }).safeParse(request.params);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid provider" });
    }

    const result = await (options.unlink ?? unlinkProviderAccount)(
      userId,
      parsed.data.provider,
    );
    if (!result.ok) {
      return reply.code(result.statusCode).send({
        error: result.code === "cannot_unlink_final_auth_provider"
          ? "Cannot unlink the final authentication provider"
          : result.code === "account_not_found"
            ? "Account not found"
            : "Provider account is not linked",
        code: result.code,
      });
    }
    return reply.send({ unlinked: true });
  });
}
