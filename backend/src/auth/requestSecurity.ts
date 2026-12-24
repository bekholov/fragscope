const mutationMethods = new Set(["POST", "DELETE", "PUT", "PATCH"]);

export function getMutationSecurityError(
  request: {
    method: string;
    url: string;
    origin?: string;
    csrfHeader?: string | string[];
    csrfCookie?: string;
  },
  allowedOrigin: string,
): "Invalid request origin" | "Invalid CSRF token" | null {
  if (!mutationMethods.has(request.method)) return null;
  if (request.origin && request.origin !== allowedOrigin) {
    return "Invalid request origin";
  }
  if (request.url === "/api/auth/telegram") return null;
  // The mini apps read no cookie. They are opened by an Authorization header,
  // which another site cannot make the browser send.
  if (/^\/api\/(admin|app)\//.test(request.url)) return null;
  if (
    typeof request.csrfHeader !== "string" ||
    !request.csrfCookie ||
    request.csrfHeader !== request.csrfCookie
  ) {
    return "Invalid CSRF token";
  }
  return null;
}
