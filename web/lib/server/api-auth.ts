import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { apiTokens, profiles } from "@/lib/db/schema";

export type ApiViewer = { userId: string; familyId: string; name: string; tokenId: string };

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
export const MAX_TOKENS = 5;

export const createToken = async (userId: string, name: string): Promise<string> => {
  const [n] = await db.select({ n: count() }).from(apiTokens).where(and(eq(apiTokens.userId, userId), isNull(apiTokens.revokedAt)));
  if (Number(n.n) >= MAX_TOKENS) throw new Error(`You can have ${MAX_TOKENS} active tokens. Revoke one first.`);
  const token = `pl_${randomBytes(32).toString("base64url")}`;
  await db.insert(apiTokens).values({ userId, name, prefix: token.slice(0, 7), tokenHash: hash(token) });
  return token;
};

export const listTokens = (userId: string) =>
  db.select({ id: apiTokens.id, name: apiTokens.name, prefix: apiTokens.prefix, createdAt: apiTokens.createdAt, lastUsedAt: apiTokens.lastUsedAt })
    .from(apiTokens).where(and(eq(apiTokens.userId, userId), isNull(apiTokens.revokedAt))).orderBy(desc(apiTokens.createdAt));

export const revokeToken = (userId: string, id: string) =>
  db.update(apiTokens).set({ revokedAt: new Date() }).where(and(eq(apiTokens.id, id), eq(apiTokens.userId, userId)));

// The token acts as its owner, never as anyone else, and never touches the database directly from outside.
export const authenticate = async (request: Request): Promise<ApiViewer | null> => {
  const m = /^Bearer (pl_[A-Za-z0-9_-]{20,80})$/.exec(request.headers.get("authorization") ?? "");
  if (!m) return null;
  const [t] = await db.select().from(apiTokens).where(and(eq(apiTokens.tokenHash, hash(m[1])), isNull(apiTokens.revokedAt)));
  if (!t) return null;
  const [p] = await db.select().from(profiles).where(eq(profiles.id, t.userId));
  if (!p) return null;
  await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, t.id));
  return { userId: p.id, familyId: p.familyId, name: p.displayName, tokenId: t.id };
};
