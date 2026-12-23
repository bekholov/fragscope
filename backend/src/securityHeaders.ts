import type { FastifyInstance } from "fastify";

export function registerSecurityHeaders(
  app: FastifyInstance,
  production: boolean,
): void {
  app.addHook("onSend", async (_request, reply, payload) => {
    reply
      .header("X-Content-Type-Options", "nosniff")
      .header("X-Frame-Options", "DENY")
      .header("Referrer-Policy", "no-referrer")
      .header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (![301, 302, 303, 307, 308].includes(reply.statusCode)) {
      reply.header(
        "Content-Security-Policy",
        "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      );
    }
    if (production) {
      reply.header("Strict-Transport-Security", "max-age=31536000");
    }
    return payload;
  });
}
