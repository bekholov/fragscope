import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { getAchievements } from "./achievements.js";
import { listFriends, matchesToCompare } from "./friends.js";
import { getInvite } from "./invites.js";
import { renderFriendsImage } from "./friendsImage.js";

const pictureOf = z.object({ steamId: z.string().regex(/^\d{17}$/) });
const pictureIn = z.object({ language: z.enum(["uz", "ru", "en"]).default("uz") });

export function registerFriendRoutes(
  app: FastifyInstance,
  options: {
    getUserId: (request: FastifyRequest) => Promise<string | null>;
    achievements?: typeof getAchievements;
    friends?: typeof listFriends;
    invite?: typeof getInvite;
  },
): void {
  const achievements = options.achievements ?? getAchievements;
  const friends = options.friends ?? listFriends;
  const signIn = (reply: FastifyReply) =>
    reply.code(401).send({ error: "Authentication required" });

  app.get("/api/player/achievements", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return signIn(reply);
    return reply.header("cache-control", "no-store").send(await achievements(userId));
  });

  app.get("/api/player/invite", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return signIn(reply);
    return reply.header("cache-control", "no-store")
      .send(await (options.invite ?? getInvite)(userId));
  });

  app.get("/api/player/friends", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return signIn(reply);
    return reply.header("cache-control", "no-store")
      .send({ matchesToCompare, friends: await friends(userId) });
  });

  app.get("/api/player/friends/:steamId/picture", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) return signIn(reply);
    const params = pictureOf.safeParse(request.params);
    const query = pictureIn.safeParse(request.query);
    if (!params.success || !query.success) {
      return reply.code(400).send({ error: "Invalid request" });
    }
    // Only someone the user played with, never any Steam ID.
    const friend = (await friends(userId))
      .find(({ steamId }) => steamId === params.data.steamId);
    if (!friend?.comparison) return reply.code(404).send({ error: "Comparison not found" });
    return reply.header("cache-control", "no-store").type("image/png")
      .send(await renderFriendsImage(friend, query.data.language));
  });
}
