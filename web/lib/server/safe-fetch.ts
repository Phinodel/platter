import "server-only";
import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import zlib from "node:zlib";
import { isPrivateIp, isPublicHttpUrl } from "@/lib/domain/url-guard";

const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;

// Resolve, then refuse private addresses. The address checked is the address connected to (no rebinding window).
const guardedLookup: typeof dns.lookup = ((host: string, opts: dns.LookupOptions, cb: (...a: unknown[]) => void) => {
  dns.lookup(host, { ...opts, all: true }, (err, addrs) => {
    if (err) return cb(err);
    const list = addrs as dns.LookupAddress[];
    if (!list.length || list.some((a) => isPrivateIp(a.address))) return cb(new Error("blocked address"));
    return opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  });
}) as typeof dns.lookup;

const once = (u: URL): Promise<{ status: number; location: string | null; html: string }> =>
  new Promise((resolve, reject) => {
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(u, { lookup: guardedLookup, timeout: TIMEOUT_MS, headers: { "user-agent": "platter-import", accept: "text/html,application/xhtml+xml", "accept-encoding": "gzip, deflate, br" } }, (res) => {
      const status = res.statusCode ?? 0;
      const location = typeof res.headers.location === "string" ? res.headers.location : null;
      if (status >= 300 && status < 400) { res.resume(); return resolve({ status, location, html: "" }); }
      const enc = res.headers["content-encoding"];
      const body = enc === "gzip" ? res.pipe(zlib.createGunzip()) : enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : enc === "deflate" ? res.pipe(zlib.createInflate()) : res;
      const chunks: Buffer[] = [];
      let size = 0;
      body.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX_BYTES) { req.destroy(); return resolve({ status, location: null, html: Buffer.concat(chunks).toString("utf8") }); }
        chunks.push(c);
      });
      body.on("end", () => resolve({ status, location: null, html: Buffer.concat(chunks).toString("utf8") }));
      body.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });

export const safeFetchHtml = async (start: URL): Promise<{ error: string } | { html: string }> => {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicHttpUrl(url)) return { error: "Only public web links work here." };
    try {
      const r = await once(url);
      if (r.status >= 300 && r.status < 400 && r.location) { url = new URL(r.location, url); continue; }
      return r.status >= 200 && r.status < 300 ? { html: r.html } : { error: "Couldn’t read that page. Paste the recipe in by hand?" };
    } catch {
      return { error: "Couldn’t read that page. Paste the recipe in by hand?" };
    }
  }
  return { error: "Couldn’t read that page. Paste the recipe in by hand?" };
};
