import { BlockList, isIP } from "node:net";
import { domainToASCII } from "node:url";

export class DemoUrlError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "DemoUrlError";
  }
}

const blockedAddresses = new BlockList();

for (const [subnet, prefix, type] of [
  ["0.0.0.0", 8, "ipv4"],
  ["10.0.0.0", 8, "ipv4"],
  ["100.64.0.0", 10, "ipv4"],
  ["127.0.0.0", 8, "ipv4"],
  ["169.254.0.0", 16, "ipv4"],
  ["172.16.0.0", 12, "ipv4"],
  ["192.0.0.0", 24, "ipv4"],
  ["192.0.2.0", 24, "ipv4"],
  ["192.88.99.0", 24, "ipv4"],
  ["192.168.0.0", 16, "ipv4"],
  ["198.18.0.0", 15, "ipv4"],
  ["198.51.100.0", 24, "ipv4"],
  ["203.0.113.0", 24, "ipv4"],
  ["224.0.0.0", 4, "ipv4"],
  ["240.0.0.0", 4, "ipv4"],
  ["::", 128, "ipv6"],
  ["::1", 128, "ipv6"],
  ["64:ff9b::", 96, "ipv6"],
  ["64:ff9b:1::", 48, "ipv6"],
  ["100::", 64, "ipv6"],
  ["2001::", 23, "ipv6"],
  ["2001:db8::", 32, "ipv6"],
  ["fc00::", 7, "ipv6"],
  ["fe80::", 10, "ipv6"],
  ["ff00::", 8, "ipv6"],
] as const) {
  blockedAddresses.addSubnet(
    subnet,
    prefix,
    type === "ipv4" ? "ipv4" : "ipv6",
  );
}

function normalizeHost(host: string): string {
  const ascii = domainToASCII(host.trim().replace(/\.$/, "").toLowerCase());
  if (
    !ascii ||
    ascii.length > 253 ||
    isIP(ascii) !== 0 ||
    ascii.split(".").some(
      (label) =>
        label.length === 0 ||
        label.length > 63 ||
        !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
    )
  ) {
    throw new DemoUrlError("invalid_host_configuration");
  }
  return ascii;
}

export function parseAllowedDemoHosts(value: string): ReadonlySet<string> {
  const hosts = value
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean)
    .map(normalizeHost);
  return new Set(hosts);
}

export function validateFaceitDemoUrl(
  value: unknown,
  allowedHosts: ReadonlySet<string>,
): URL {
  if (allowedHosts.size === 0) {
    throw new DemoUrlError("demo_hosts_not_configured");
  }
  if (typeof value !== "string" || value.length > 8192) {
    throw new DemoUrlError("invalid_demo_url");
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new DemoUrlError("invalid_demo_url");
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hash ||
    url.hostname.endsWith(".") ||
    (url.port !== "" && url.port !== "443") ||
    isIP(url.hostname) !== 0 ||
    !allowedHosts.has(url.hostname.toLowerCase())
  ) {
    throw new DemoUrlError("demo_url_not_allowed");
  }

  return url;
}

export function assertPublicIpAddress(address: string): void {
  const family = isIP(address);
  const type = family === 4 ? "ipv4" : family === 6 ? "ipv6" : null;
  if (
    !type ||
    (family === 6 && address.toLowerCase().startsWith("::ffff:")) ||
    blockedAddresses.check(address, type)
  ) {
    throw new DemoUrlError("unsafe_demo_host_address");
  }
}

export function getAllowedDemoUrls(
  values: unknown,
  allowedHosts: ReadonlySet<string>,
): URL[] {
  if (!Array.isArray(values)) return [];

  const urls: URL[] = [];
  for (const value of values) {
    try {
      urls.push(validateFaceitDemoUrl(value, allowedHosts));
    } catch (error) {
      if (
        error instanceof DemoUrlError &&
        error.code === "demo_hosts_not_configured"
      ) {
        return [];
      }
    }
  }
  return urls;
}

export function hasSecureDemoUrlCandidate(values: unknown): boolean {
  if (!Array.isArray(values)) return false;
  return values.some((value) => {
    if (typeof value !== "string" || value.length > 8192) return false;
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.hash &&
        !url.hostname.endsWith(".") &&
        (url.port === "" || url.port === "443") &&
        normalizeHost(url.hostname) === url.hostname.toLowerCase()
      );
    } catch {
      return false;
    }
  });
}
