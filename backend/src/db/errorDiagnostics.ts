const safeErrorNames = new Set([
  "Error", "AggregateError", "TypeError", "RangeError", "DatabaseError", "error",
]);
const safeDatabaseErrorCodes = new Set([
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNABORTED",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENETDOWN",
  "ENETRESET",
  "EAI_AGAIN",
  "EAI_FAIL",
  "EAI_NONAME",
  "ENOTFOUND",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "28P01",
  "3D000",
  "42501",
  "42P01",
  "42601",
  "23505",
  "53300",
  "57P01",
]);
export function getDatabaseErrorDiagnostics(error: unknown): {
  errorName?: string;
  errorCode?: string;
} {
  if (typeof error !== "object" || error === null) return {};

  const details = error as { name?: unknown; code?: unknown };
  const errorName = typeof details.name === "string" && safeErrorNames.has(details.name)
    ? details.name
    : undefined;
  const errorCode = typeof details.code === "string" && safeDatabaseErrorCodes.has(details.code)
    ? details.code
    : undefined;
  return {
    ...(errorName ? { errorName } : {}),
    ...(errorCode ? { errorCode } : {}),
  };
}
