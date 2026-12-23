export function resolveApiBaseUrl(
  configuredUrl: string | undefined,
  development: boolean,
): string {
  if (!configuredUrl?.trim()) {
    return development ? "http://localhost:4000" : "";
  }

  const normalized = configuredUrl.replace(/\/+$/, "");
  if (!development) {
    try {
      const hostname = new URL(normalized, "https://same-origin.invalid")
        .hostname.toLowerCase().replace(/\.+$/, "");
      if (
        hostname === "localhost" ||
        hostname.endsWith(".localhost") ||
        hostname === "0.0.0.0" ||
        hostname === "[::1]" ||
        /^127(?:\.\d{1,3}){3}$/.test(hostname)
      ) {
        return "";
      }
    } catch {
      return normalized;
    }
  }

  return normalized;
}
