import { ImageResponse } from "next/og";
import { and, eq, isNull } from "drizzle-orm";
import { resolveRecipe } from "@/lib/server/slug";
import { db } from "@/lib/db";
import { recipes } from "@/lib/db/schema";
import { SITE_NAME } from "@/lib/site";

export const alt = "A recipe on Platter";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Share card for a recipe. Private saved links and removed recipes get the plain Platter card, so a title never leaks through a preview.
export default async function RecipeImage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const id = (await resolveRecipe(param))?.id;
  const [r] = id ? await db.select({ title: recipes.title, type: recipes.type, cuisine: recipes.cuisine, prep: recipes.prepMinutes, servings: recipes.servings, batch: recipes.batchFriendly })
    .from(recipes).where(and(eq(recipes.id, id), eq(recipes.private, false), isNull(recipes.archivedAt), isNull(recipes.hiddenAt))) : [];
  const title = r?.title ?? SITE_NAME;
  const line = r ? `${r.type} · ${r.cuisine} · ${r.prep} min · serves ${r.servings}${r.batch ? " · batch-cook friendly" : ""}` : "Plan the week in five minutes";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: "#f6f6f4", color: "#1f1d1b", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 28, height: 28, borderRadius: 14, background: "#f4a261" }} />
          <div style={{ width: 28, height: 28, borderRadius: 14, background: "#92aec6" }} />
          <div style={{ width: 28, height: 28, borderRadius: 14, background: "#97c1c0" }} />
          <div style={{ fontSize: 40, fontWeight: 700, marginLeft: 8 }}>{SITE_NAME}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: title.length > 40 ? 72 : 92, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>{title.slice(0, 90)}</div>
          <div style={{ fontSize: 36, marginTop: 28, color: "#6b6864", textTransform: "capitalize" }}>{line}</div>
        </div>
      </div>
    ),
    size,
  );
}
