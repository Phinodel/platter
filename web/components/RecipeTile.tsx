import { recipeHref } from "@/lib/domain/slug";
import Link from "next/link";
import { Submit } from "@/components/Submit";
import { Leaf, Snowflake } from "lucide-react";
import type { PickerCard } from "@/lib/domain/cards";
import { addEntry } from "@/app/actions/plan";
import { chip, tint } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { PLAN_FULL } from "@/lib/domain/limits";

const seg = "flex min-h-11 flex-1 items-center justify-center px-3 text-xs font-medium text-ink transition-colors hover:text-on-dot";

// A footer glued to the bottom edge of its card: two borderless halves that deepen on hover.
export function AddButtons({ week, id, title, fish = false, full = false }: { week: string; id: string; title: string; fish?: boolean; full?: boolean }) {
  return (
    <div className="grid grid-cols-2">
      <ActionForm action={addEntry.bind(null, week, id, "batch")} className="flex"><Submit disabled={fish || full} title={full ? PLAN_FULL : fish ? "Fish is cooked on the day, so it goes to fresh meals" : undefined} aria-label={fish ? `${title} is cooked on the day, so it can only go to fresh meals` : `Add ${title} to batch cooking`} className={`${seg} bg-t-orange hover:bg-dot-orange disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-t-orange`}>Add to batch</Submit></ActionForm>
      <ActionForm action={addEntry.bind(null, week, id, "fresh")} className="flex"><Submit disabled={full} title={full ? PLAN_FULL : undefined} aria-label={`Add ${title} to fresh meals`} className={`${seg} bg-t-blue hover:bg-dot-blue disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-t-blue`}>Add to fresh</Submit></ActionForm>
    </div>
  );
}

// Every card has the same height: long titles and ingredient lists are clamped, extra tags are clipped.
export function RecipeTile({ r, week, showVersions = false, full = false, hearts }: { r: PickerCard; week?: string; showVersions?: boolean; full?: boolean; hearts?: number }) {
  const preview = r.ingredients.slice(0, 6).map((i) => i.name);
  const more = r.ingredients.length - preview.length;
  return (
    <article className="flex h-[15rem] min-w-0 flex-col overflow-hidden rounded-[22px] border border-line bg-card shadow-[var(--shadow)]">
      <div className="grid min-w-0 flex-1 content-start gap-2 overflow-hidden p-4">
        <Link href={`${recipeHref(r)}${week ? `?from=${encodeURIComponent(`/plan/${week}`)}` : ""}`} className="line-clamp-2 font-medium hover:underline">{r.title}</Link>
        <p className="line-clamp-2 text-sm text-muted">{r.linkOnly ? (r.note ?? `Saved link on ${r.linkHost}`) : `${preview.join(", ")}${more > 0 ? ` +${more}` : ""}`}</p>
        <div className="flex max-h-[3.4rem] flex-wrap items-center gap-1.5 overflow-hidden">
          {!!hearts && <span className={`${chip} ${tint.pink}`}>♥ {hearts}</span>}
          {r.linkOnly && <span className={`${chip} ${tint.grey}`}>Saved link · {r.linkHost}</span>}
          {r.linkOnly && <span className={`${chip} ${tint.olive}`}>Private</span>}
          {r.fish && <span className={`${chip} ${tint.blue}`}>Cook on the day</span>}
          {r.lastWeek && <span className={`${chip} ${tint.pink}`}>Last week</span>}
          {!r.lastWeek && r.twoWeeksAgo && <span className={`${chip} ${tint.pink}`}>2 weeks ago</span>}
          {r.seasonal && <span className={`${chip} ${tint.sage}`}><Leaf className="size-3" aria-hidden />In season</span>}
          {!r.linkOnly && r.batchFriendly && !r.fish && <span className={`${chip} ${tint.orange}`}>Batch-cook friendly</span>}
          {r.freezerFriendly && <span className={`${chip} ${tint.blue}`}><Snowflake className="size-3" aria-hidden />Freezer-friendly</span>}
          {!r.linkOnly && r.prepMinutes <= 30 && <span className={`${chip} ${tint.grey}`}>{r.prepMinutes} min</span>}
          {showVersions && r.mine && r.variantCount > 0 && <span className={`${chip} ${tint.grey}`}>+{r.variantCount} {r.variantCount === 1 ? "version" : "versions"}</span>}
          {r.favourited && <span className={`${chip} ${tint.pink}`}>Favourite</span>}
          {r.protein !== null && !r.linkOnly && <span className={`${chip} ${tint.grey}`} title="A rough estimate from typical ingredient values">≈{r.protein} g protein</span>}
          {r.mine && !r.private && <span className={`${chip} ${tint.olive}`}>Yours</span>}
          {r.outOfSeason.length > 0 && <span className={`${chip} bg-transparent !px-0 !text-muted`}>Out of season: {r.outOfSeason.slice(0, 2).join(", ")}</span>}
        </div>
      </div>
      {week && <AddButtons week={week} id={r.id} title={r.title} fish={r.fish} full={full} />}
    </article>
  );
}

// A small card for a recipe that was just taken out of the plan: title and the two add buttons.
export function MiniTile({ id, title, week, full = false }: { id: string; title: string; week: string; full?: boolean }) {
  return (
    <article className="flex h-28 min-w-0 flex-col overflow-hidden rounded-[22px] border border-line bg-card shadow-[var(--shadow)]">
      <div className="min-w-0 flex-1 overflow-hidden p-4">
        <Link href={`/recipes/${id}?from=${encodeURIComponent(`/plan/${week}`)}`} className="line-clamp-2 text-sm font-medium hover:underline">{title}</Link>
      </div>
      <AddButtons week={week} id={id} title={title} full={full} />
    </article>
  );
}
