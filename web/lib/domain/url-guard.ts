import { isIP } from "node:net";

const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|\[.*\])$/i;
const ALLOWED_PORTS = new Set(["", "80", "443"]);

const v4Private = (a: number[]): boolean =>
  a[0] === 0 || a[0] === 10 || a[0] === 127 || a[0] >= 224 ||
  (a[0] === 100 && a[1] >= 64 && a[1] <= 127) || (a[0] === 169 && a[1] === 254) ||
  (a[0] === 172 && a[1] >= 16 && a[1] <= 31) || (a[0] === 192 && (a[1] === 168 || (a[1] === 0 && a[2] === 0))) ||
  (a[0] === 198 && (a[1] === 18 || a[1] === 19));

export const isPrivateIp = (ip: string): boolean => {
  const kind = isIP(ip);
  if (kind === 4) return v4Private(ip.split(".").map(Number));
  if (kind !== 6) return true;
  const h = ip.toLowerCase();
  const mapped = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return v4Private(mapped[1].split(".").map(Number));
  if (h.startsWith("::ffff:") || h.startsWith("64:ff9b:")) return true; // hex-form mapped / NAT64: refuse
  return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith("ff");
};

// Syntax-only check; the DNS check happens in lib/server/safe-fetch.ts.
export const isPublicHttpUrl = (u: URL): boolean =>
  (u.protocol === "https:" || u.protocol === "http:") && ALLOWED_PORTS.has(u.port) && !u.username && !u.password &&
  !PRIVATE_HOST.test(u.hostname) && !(isIP(u.hostname) && isPrivateIp(u.hostname));

export const parseUrl = (raw: string): URL | null => {
  try {
    return new URL(raw.trim());
  } catch {
    return null;
  }
};
