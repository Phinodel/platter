import type { Unit } from "@/lib/domain/lists";

// Units that can be added together: weight (g, kg), volume (ml, l) and spoons (tsp, tbsp). Counted units stay apart.
const FAMILIES: Partial<Record<Unit, { base: Unit; factor: number }>> = {
  g: { base: "g", factor: 1 }, kg: { base: "g", factor: 1000 },
  ml: { base: "ml", factor: 1 }, l: { base: "ml", factor: 1000 },
  tsp: { base: "tsp", factor: 1 }, tbsp: { base: "tsp", factor: 3 },
};

export const baseUnit = (unit: Unit | null): Unit | null => (unit ? (FAMILIES[unit]?.base ?? unit) : null);

export const toBase = (q: number, unit: Unit | null): number => (unit ? q * (FAMILIES[unit]?.factor ?? 1) : q);

// The friendliest unit for a total kept in base units: 1500 g shows as 1.5 kg, 6 tsp as 2 tbsp.
export const niceQuantity = (q: number, base: Unit | null): { quantity: number; unit: Unit | null } => {
  if (base === "g" && q >= 1000) return { quantity: q / 1000, unit: "kg" };
  if (base === "ml" && q >= 1000) return { quantity: q / 1000, unit: "l" };
  if (base === "tsp" && q >= 3 && Math.abs(q / 3 - Math.round(q / 3)) < 1e-9) return { quantity: Math.round(q / 3), unit: "tbsp" };
  return { quantity: q, unit: base };
};
