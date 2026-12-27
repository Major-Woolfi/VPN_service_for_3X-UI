import { safeExternalUrl } from "./safe-next";

function isPublicPanelHost(hostname: string): boolean {
  const host = hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return false;
  }
  // IPv4-mapped IPv6 адреса (== loopback в IPv4) не являются публичными.
  if (/^::ffff:/i.test(host)) {
    return false;
  }

  const octets = host.split(".").map(Number);
  const isIpv4 =
    octets.length === 4 &&
    octets.every((part) => Number.isInteger(part) && part >= 0 && part <= 255);
  if (isIpv4) {
    const [a, b] = octets;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return false;
    }
  }

  if (host.includes(":")) {
    if (host === "::1" || host === "::" || /^(fc|fd|fe8|fe9|fea|feb)/i.test(host)) {
      return false;
    }
  }
  return host.includes(".") || host.includes(":");
}

export function getNodePanelUrl(node: Record<string, unknown> | null | undefined): string {
  if (!node) return "";
  const direct = typeof node.url === "string" ? node.url : "";
  const safe = safeExternalUrl(direct);
  if (!safe) return "";

  try {
    const parsed = new URL(safe);
    if (parsed.search || parsed.hash || !isPublicPanelHost(parsed.hostname)) return "";
    return safe;
  } catch {
    return "";
  }
}
