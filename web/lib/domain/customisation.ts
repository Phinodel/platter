import type { Unit } from "@/lib/domain/lists";

export type Line = { ingredientId: string; quantity: number | null; unit: Unit | null };
export type Override = Line & { removed: boolean };
export type EffectiveLine = Line & { status: "same" | "changed" | "added" };

export const applyOverrides = (base: Line[], overrides: Override[]): EffectiveLine[] => {
  const byId = new Map(overrides.map((o) => [o.ingredientId, o]));
  const baseIds = new Set(base.map((b) => b.ingredientId));
  const fromBase = base.flatMap((b): EffectiveLine[] => {
    const o = byId.get(b.ingredientId);
    if (!o) return [{ ...b, status: "same" }];
    if (o.removed) return [];
    return [{ ingredientId: b.ingredientId, quantity: o.quantity, unit: o.unit, status: "changed" }];
  });
  const added = overrides
    .filter((o) => !o.removed && !baseIds.has(o.ingredientId))
    .map((o): EffectiveLine => ({ ingredientId: o.ingredientId, quantity: o.quantity, unit: o.unit, status: "added" }));
  return [...fromBase, ...added];
};

export const withRemovals = (base: Line[], kept: Override[]): Override[] => {
  const keptIds = new Set(kept.map((k) => k.ingredientId));
  const removed = base
    .filter((b) => !keptIds.has(b.ingredientId))
    .map((b): Override => ({ ingredientId: b.ingredientId, quantity: null, unit: null, removed: true }));
  return [...kept, ...removed];
};

export const diffToOverrides = (base: Line[], desired: Override[]): Override[] => {
  const baseMap = new Map(base.map((b) => [b.ingredientId, b]));
  return desired.flatMap((d): Override[] => {
    const b = baseMap.get(d.ingredientId);
    if (!b) return d.removed ? [] : [d];
    if (d.removed) return [{ ingredientId: d.ingredientId, quantity: null, unit: null, removed: true }];
    return d.quantity !== b.quantity || d.unit !== b.unit ? [{ ...d, removed: false }] : [];
  });
};
