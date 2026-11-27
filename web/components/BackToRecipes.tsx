"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const KEY = "recipes-list";

// Rendered on the recipe list: remembers the exact list address (My recipes, filters, search, page) for this tab.
export function RememberList() {
  useEffect(() => { sessionStorage.setItem(KEY, location.pathname + location.search); }, []);
  return null;
}

// The back link on a recipe returns to that remembered list instead of plain /recipes.
export function BackToRecipes() {
  const router = useRouter();
  return (
    <Link href="/recipes" className="text-sm text-muted hover:text-ink" onClick={(e) => {
      const saved = sessionStorage.getItem(KEY);
      if (saved?.startsWith("/recipes") && !saved.startsWith("//")) { e.preventDefault(); router.push(saved); }
    }}>← Recipes</Link>
  );
}
