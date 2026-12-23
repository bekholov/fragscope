function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function serializeRequestForLog(request: unknown) {
  if (!isRecord(request)) return {};

  const headers = isRecord(request.headers) ? request.headers : {};
  const socket = isRecord(request.socket) ? request.socket : {};
  const url = typeof request.url === "string"
    ? request.url.split(/[?#]/, 1)[0]
    : undefined;

  return {
    method: typeof request.method === "string" ? request.method : undefined,
    url,
    hostname: typeof headers.host === "string" ? headers.host : undefined,
    remoteAddress:
      typeof socket.remoteAddress === "string"
        ? socket.remoteAddress
        : undefined,
  };
}

export function serializeErrorForLog(error: unknown) {
  if (!(error instanceof Error)) {
    return {
      type: "Error",
      message: "[REDACTED]",
      stack: "[REDACTED]",
    };
  }

  const value = error as Error & {
    code?: unknown;
    statusCode?: unknown;
  };
  const code =
    typeof value.code === "string" &&
    /^[A-Z][A-Z0-9_]{0,63}$/.test(value.code)
      ? value.code
      : undefined;
  const statusCode =
    typeof value.statusCode === "number" &&
    Number.isInteger(value.statusCode) &&
    value.statusCode >= 100 &&
    value.statusCode <= 599
      ? value.statusCode
      : undefined;

  return {
    type: error.name,
    message: "[REDACTED]",
    stack: "[REDACTED]",
    code,
    statusCode,
  };
}

export const sensitiveLogPaths = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['set-cookie']",
  "req.headers['x-fragscope-csrf']",
  "res.headers['set-cookie']",
  "authorization",
  "cookie",
  "set-cookie",
  "password",
  "token",
  "access_token",
  "refresh_token",
  "api_key",
  "apiKey",
  "secret",
  "authenticationCode",
  "matchToken",
];
