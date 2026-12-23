import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  DemoApiError,
  getFaceitDemoAcquisitionStatus,
  listUserDemoAcquisitions,
  listUserDownloadedDemos,
  requestFaceitDemoAcquisition,
} from "./demoAcquisitions.js";

type DemoRouteServices = {
  request: typeof requestFaceitDemoAcquisition;
  getStatus: typeof getFaceitDemoAcquisitionStatus;
  list: typeof listUserDemoAcquisitions;
  listDownloaded: typeof listUserDownloadedDemos;
};

type DemoRoutesOptions = {
  getUserId: (request: FastifyRequest) => Promise<string | null>;
  allowedHosts: ReadonlySet<string>;
  maxAttempts: number;
  services?: DemoRouteServices;
};

export function registerDemoRoutes(
  app: FastifyInstance,
  options: DemoRoutesOptions,
): void {
  const services = options.services ?? {
    request: requestFaceitDemoAcquisition,
    getStatus: getFaceitDemoAcquisitionStatus,
    list: listUserDemoAcquisitions,
    listDownloaded: listUserDownloadedDemos,
  };

  app.post("/api/player/matches/:matchId/demo-acquisition", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }

    const params = z.object({
      matchId: z.string().min(1).max(255),
    }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: "Invalid FACEIT match ID" });
    }

    try {
      const status = await services.request(
        userId,
        params.data.matchId,
        options.allowedHosts,
        options.maxAttempts,
      );
      return reply.code(status === "waiting_for_download" ? 202 : 200).send({
        match_id: params.data.matchId,
        status,
      });
    } catch (error) {
      if (error instanceof DemoApiError) {
        request.log.warn(
          { stage: "faceit_demo_acquisition_request", code: error.code },
          "FACEIT demo acquisition request rejected",
        );
        return reply.code(error.statusCode).send({
          error: error.code === "FACEIT_DEMO_HOSTS_NOT_CONFIGURED"
            ? "FACEIT demo acquisition is not configured"
            : error.code === "FACEIT_DEMO_UNAVAILABLE"
              ? "No valid FACEIT demo is available for this match"
              : "FACEIT match not found",
          code: error.code,
        });
      }
      request.log.error(
        { stage: "faceit_demo_acquisition_request" },
        "FACEIT demo acquisition request failed",
      );
      return reply.code(500).send({ error: "Demo acquisition request failed" });
    }
  });

  app.get("/api/player/matches/:matchId/demo-acquisition", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }

    const params = z.object({
      matchId: z.string().min(1).max(255),
    }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: "Invalid FACEIT match ID" });
    }

    try {
      return reply.send({
        match_id: params.data.matchId,
        status: await services.getStatus(
          userId,
          params.data.matchId,
          options.allowedHosts,
        ),
      });
    } catch (error) {
      if (error instanceof DemoApiError) {
        return reply.code(error.statusCode).send({
          error: "FACEIT match not found",
          code: error.code,
        });
      }
      throw error;
    }
  });

  app.get("/api/player/demo-acquisitions", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }
    return reply.send({
      acquisitions: await services.list(userId, options.allowedHosts),
    });
  });

  app.get("/api/player/demos", async (request, reply) => {
    const userId = await options.getUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: "Authentication required" });
    }
    return reply.send({
      demos: await services.listDownloaded(userId),
    });
  });
}
