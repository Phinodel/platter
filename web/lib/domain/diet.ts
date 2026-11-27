import { DIET_EXCLUDES, type ContainsFlag, type DietTag } from "@/lib/domain/lists";
import { round2 } from "@/lib/domain/quantity";

export type Substitute = { id: string; name: string; category: string };
// portion: 1 is a full adult portion, 0.5 a child. Shopping scales by portions, not by heads.
export type Person = { name: string; tags: readonly string[]; portion?: number };
export const portionOf = (p: { portion?: number }): number => p.portion ?? 1;
export const totalPortions = (eating: readonly { portion?: number }[], extraPeople: number): number =>
  eating.reduce((n, p) => n + portionOf(p), 0) + extraPeople;
export type SplitLine = { ingredientId: string; name: string; category: string; quantity: number | null; forNames: string[]; tag?: string };

const excludesOf = (tag: string): readonly ContainsFlag[] => DIET_EXCLUDES[tag as DietTag] ?? [];

export const conflictingTags = (contains: readonly string[], tags: readonly string[]): string[] =>
  tags.filter((t) => excludesOf(t).some((f) => contains.includes(f)));

export const splitByDiet = (
  line: { ingredientId: string; name: string; category: string; quantity: number | null; contains: readonly string[] },
  eating: readonly Person[],
  extraPeople: number,
  subFor: (tag: string) => Substitute | undefined,
): { lines: SplitLine[]; unresolved: string[] } => {
  const conflicted = eating
    .map((m) => ({ name: m.name, portion: portionOf(m), tags: conflictingTags(line.contains, m.tags) }))
    .filter((m) => m.tags.length > 0);
  const withSub = conflicted.flatMap((m) => {
    const tag = m.tags.find((t) => subFor(t) !== undefined);
    const sub = tag === undefined ? undefined : subFor(tag);
    return sub && tag ? [{ name: m.name, portion: m.portion, sub, tag }] : [];
  });
  const unresolved = conflicted.filter((m) => !withSub.some((w) => w.name === m.name)).map((m) => m.name);
  const regular: SplitLine = { ingredientId: line.ingredientId, name: line.name, category: line.category, quantity: line.quantity, forNames: [] };

  const total = totalPortions(eating, extraPeople);
  const q = line.quantity;
  if (q === null || total === 0 || withSub.length === 0) return { lines: [regular], unresolved };

  const groups = [...Map.groupBy(withSub, (w) => w.sub.id).values()].map((g) => ({ sub: g[0].sub, names: g.map((x) => x.name), tag: g[0].tag, portions: g.reduce((n, x) => n + x.portion, 0) }));
  const subPortions = withSub.reduce((n, w) => n + w.portion, 0);
  const regularLine: SplitLine = { ...regular, quantity: round2((q * (total - subPortions)) / total) };
  const subLines = groups.map((g): SplitLine => ({
    ingredientId: g.sub.id, name: g.sub.name, category: g.sub.category,
    quantity: round2((q * g.portions) / total), forNames: g.names, tag: g.tag,
  }));
  return { lines: [regularLine, ...subLines], unresolved };
};

export type Reminder = { key: string; ingredientId: string; name: string; tag: string; who: string; sub: Substitute | undefined };

export const dietReminders = (
  lines: readonly { ingredientId: string; name: string; contains: readonly string[] }[],
  members: readonly { id: string; name: string; dietTags: readonly string[] }[],
  subs: ReadonlyMap<string, ReadonlyMap<string, Substitute>>,
): Reminder[] =>
  lines
    .filter((l) => l.contains.length > 0)
    .flatMap((l) => members.flatMap((m) => conflictingTags(l.contains, m.dietTags).map((tag): Reminder => ({
      key: `${l.ingredientId}-${m.id}-${tag}`,
      ingredientId: l.ingredientId,
      name: l.name,
      tag,
      who: m.name,
      sub: subs.get(l.ingredientId)?.get(tag),
    }))));
