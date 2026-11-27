"use client";
import { useOptimistic, useTransition } from "react";
import { Heart } from "lucide-react";
import { toggleFavourite } from "@/app/actions/recipes";
import { attempt } from "@/components/Toaster";

// The heart flips the moment it is pressed; if the server says no, it flips back and a small message explains.
export function FavouriteButton({ recipeId, on, compact = false, className = "", shareToken }: { recipeId: string; on: boolean; compact?: boolean; className?: string; shareToken?: string }) {
  const [shown, setShown] = useOptimistic(on, (_s, next: boolean) => next);
  const [, start] = useTransition();
  const press = () => start(async () => {
    setShown(!shown);
    await attempt(() => toggleFavourite(recipeId, shareToken), "Couldn’t update your favourites right now. Please try again.");
  });
  const tip = shown ? "Remove from favourites" : "Add to favourites";
  const heart = <Heart className={`${compact ? "size-3.5" : "size-5"} transition-colors ${shown ? "fill-dot-pink text-dot-pink" : "text-muted group-hover:text-dot-pink"}`} aria-hidden />;
  // No tooltip: the heart says it. The accessible name stays for screen readers.
  return (
    <button type="button" onClick={press} aria-label={tip} aria-pressed={shown}
      className={compact ? "group ml-1 inline-flex rounded-full" : `group grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-t-pink ${className}`}>{heart}</button>
  );
}
