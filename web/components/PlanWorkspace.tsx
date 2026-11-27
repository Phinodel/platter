"use client";
import Link from "next/link";
import { Submit } from "@/components/Submit";
import { useOptimistic, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import type { PickerCard } from "@/lib/domain/cards";
import { pickerSections } from "@/lib/domain/plan";
import { moveEntry, removeEntry, setEntryDays, setMeals } from "@/app/actions/plan";
import { Trash2 } from "lucide-react";
import { IconButton } from "@/components/IconButton";
import { MiniTile, RecipeTile } from "@/components/RecipeTile";
import { Pager } from "@/components/Pager";
import { ActionForm } from "@/components/ActionForm";
import { attempt } from "@/components/Toaster";
import { PLAN_FULL, PLAN_MAX_MEALS } from "@/lib/domain/limits";
import { card, dot, h2, tint } from "@/components/ui";

export type PlanEntry = { id: string; recipeId: string; kind: "batch" | "fresh"; meals: number; days: number[]; title: string; archivedAt?: Date | null };
type Kind = "batch" | "fresh";

const META: Record<Kind, { label: string; dot: string; tint: string; other: Kind; otherLabel: string; text: string }> = {
  batch: { label: "Batch cooking", dot: dot.orange, tint: tint.orange, other: "fresh", otherLabel: "fresh", text: "text-ink-orange" },
  fresh: { label: "Fresh meals", dot: dot.blue, tint: tint.blue, other: "batch", otherLabel: "batch", text: "text-ink-blue" },
};

// Fewer cards on phones (3) so a page fits on screen, one more row on wide screens (3 columns instead of 2).
const PHONE = "(max-width: 639px)";
const WIDE = "(min-width: 1280px)";
const useTier = (): 0 | 1 | 2 =>
  useSyncExternalStore(
    (cb) => {
      const ms = [window.matchMedia(PHONE), window.matchMedia(WIDE)];
      ms.forEach((m) => m.addEventListener("change", cb));
      return () => ms.forEach((m) => m.removeEventListener("change", cb));
    },
    () => (window.matchMedia(PHONE).matches ? 0 : window.matchMedia(WIDE).matches ? 2 : 1),
    () => 1,
  );

// Seven small buttons for the evenings a dish is eaten (the first is the first day of the plan week).
function DayChips({ id, title, days, labels }: { id: string; title: string; days: number[]; labels: string[] }) {
  const [shown, setShown] = useOptimistic(days, (_s, next: number[]) => next);
  const [, start] = useTransition();
  const toggle = (d: number) => {
    const next = shown.includes(d) ? shown.filter((x) => x !== d) : [...shown, d].toSorted((a, b) => a - b);
    start(async () => { setShown(next); await attempt(() => setEntryDays(id, next), "Couldn’t save those days. Please try again."); });
  };
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Evenings for ${title}`}>
      <span className="mr-0.5 text-xs text-muted">Eaten on</span>
      {labels.map((label, d) => (
        <button key={d} type="button" onClick={() => toggle(d)} aria-pressed={shown.includes(d)}
          className={`min-h-7 rounded-full px-2 text-[11px] ${shown.includes(d) ? "bg-ink text-card" : "bg-card text-muted hover:text-ink"}`}>{label}</button>
      ))}
    </div>
  );
}

function Repeat({ id, title, meals, full }: { id: string; title: string; meals: number; full: boolean }) {
  const [shown, setShown] = useOptimistic(meals, (_s, n: number) => n);
  const [, start] = useTransition();
  const go = (n: number) => {
    if (n < 1 || n > 20) return;
    start(async () => {
      setShown(n);
      const fd = new FormData();
      fd.set("meals", String(n));
      await attempt(() => setMeals(id, fd), "Couldn’t change that. Please try again.");
    });
  };
  const step = "grid size-6 place-items-center rounded-full text-sm leading-none text-muted hover:bg-card hover:text-ink disabled:opacity-30";
  return (
    <div className="flex items-center gap-0.5 text-xs text-muted" role="group" aria-label={`Repeat ${title}`}>
      <span>Repeat</span>
      <button type="button" className={step} onClick={() => go(shown - 1)} disabled={shown <= 1} aria-label={`Fewer meals of ${title}`}>−</button>
      <span className="min-w-4 text-center text-xs tabular-nums" aria-live="polite">{shown}</span>
      <button type="button" className={step} onClick={() => go(shown + 1)} disabled={shown >= 20 || full} title={full ? PLAN_FULL : undefined} aria-label={`More meals of ${title}`}>+</button>
    </div>
  );
}

type Group = { key: string; title: string; dot: string; hint?: string; list: PickerCard[]; size: [number, number, number] };

function PagedGroup({ g, week, tier, showVersions, full }: { g: Group; week: string; tier: 0 | 1 | 2; showVersions: boolean; full: boolean }) {
  const [page, setPage] = useState(0);
  const size = g.size[tier];
  const pages = Math.max(1, Math.ceil(g.list.length / size));
  const at = Math.min(page, pages - 1);
  return (
    <div className="grid gap-3">
      <div className="grid gap-0.5">
        <h3 className="flex items-center gap-2 text-sm font-medium"><span className={`size-2.5 rounded-full ${g.dot}`} />{g.title}</h3>
        {g.hint && <p className="pl-[1.125rem] text-xs text-muted">{g.hint}</p>}
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {g.list.slice(at * size, (at + 1) * size).map((r) => <RecipeTile key={r.id} r={r} week={week} showVersions={showVersions} full={full} />)}
      </div>
      <Pager page={at + 1} pages={pages} label={`${g.title} pages`} onSelect={(n) => setPage(n - 1)} />
    </div>
  );
}

export function PlanWorkspace({ week, entries, cards, header, footer, filters, empty, dayLabels, showVersions = false }: {
  showVersions?: boolean; dayLabels: string[]; week: string; entries: PlanEntry[]; cards: PickerCard[]; header: ReactNode; footer: ReactNode; filters: ReactNode; empty: ReactNode;
}) {
  const tier = useTier();
  const [previous, setPrevious] = useState<{ id: string; title: string }[]>([]);
  const planned = new Set(entries.map((e) => e.recipeId));
  const full = entries.reduce((n, e) => n + e.meals, 0) >= PLAN_MAX_MEALS;
  const again = previous.filter((p) => !planned.has(p.id));
  const hidden = new Set([...planned, ...previous.map((p) => p.id)]);
  const picker = pickerSections(cards.filter((c) => !hidden.has(c.id)));
  const groups: Group[] = ([
    { key: "fav", title: "Favourites", dot: dot.pink, list: picker.favourites, size: [3, 6, 9] },
    { key: "rec", title: "Recommended", dot: dot.olive, hint: "Based on favourites, season and recent weeks", list: picker.recommended, size: [3, 6, 9] },
    { key: "seas", title: "Seasonal", dot: dot.sage, list: picker.seasonal, size: [3, 6, 9] },
    { key: "other", title: "Everything else", dot: dot.blue, list: picker.others, size: [3, 10, 15] },
  ] as Group[]).filter((g) => g.list.length);

  const remember = (e: PlanEntry) =>
    setPrevious((prev) => [{ id: e.recipeId, title: e.title }, ...prev.filter((p) => p.id !== e.recipeId)]);

  const link = "inline-flex min-h-9 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <section className={`${card} grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 self-start`} aria-labelledby="the-plan">
        {header}
        {entries.length === 0 && empty}
        {(["batch", "fresh"] as const).map((k) => {
          const list = entries.filter((e) => e.kind === k);
          const meta = META[k];
          return (
            <div
              key={k}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 rounded-[22px] p-1 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)]"
            >
              <p className="flex items-center gap-2 text-sm font-medium md:col-span-2 lg:col-span-1"><span className={`size-2.5 rounded-full ${meta.dot}`} />{meta.label}</p>
              {list.map((e) => (
                <div
                  key={e.id}
                  className={`grid min-w-0 gap-2 rounded-2xl px-3 py-2.5 ${meta.tint}`}
                >
                  {e.archivedAt
                    ? <span className="truncate font-medium">{e.title} <span className="text-xs font-normal text-muted">(removed from the library)</span></span>
                    : <Link href={`/recipes/${e.recipeId}?from=${encodeURIComponent(`/plan/${week}`)}`} className="truncate font-medium hover:underline">{e.title}</Link>}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Repeat id={e.id} title={e.title} meals={e.meals} full={full} />
                    <ActionForm action={moveEntry.bind(null, e.id, meta.other)}><Submit className={`${link} ${meta.text}`}>Move to {meta.otherLabel}</Submit></ActionForm>
                    <ActionForm action={async () => { remember(e); return removeEntry(e.id); }} className="ml-auto">
                      <IconButton tip="Remove" aria-label={`Remove ${e.title}`} className="!size-9 text-coral hover:bg-black/5 dark:hover:bg-white/10"><Trash2 className="size-4" aria-hidden /></IconButton>
                    </ActionForm>
                  </div>
                  <DayChips id={e.id} title={e.title} days={e.days} labels={dayLabels} />
                </div>
              ))}
            </div>
          );
        })}
        {footer}
      </section>

      <section id="picker" className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5" aria-labelledby="picker-title">
        <h2 id="picker-title" className={h2}>Browse recipes</h2>
        {filters}
        {again.length > 0 && (
          <div className="grid gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium">Recently removed</h3>
              <button type="button" onClick={() => setPrevious([])} className="text-xs text-muted underline">Clear</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {again.map((p) => <MiniTile key={p.id} id={p.id} title={p.title} week={week} full={full} />)}
            </div>
          </div>
        )}
        {groups.length === 0 && <p className="text-muted">Nothing matches. Loosen the filters, or <Link href="/recipes/new" className="underline">add the dish yourself</Link>.</p>}
        {groups.map((g) => <PagedGroup key={g.key} g={g} week={week} tier={tier} showVersions={showVersions} full={full} />)}
      </section>
    </div>
  );
}
