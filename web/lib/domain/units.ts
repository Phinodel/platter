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

const COUNTED: Partial<Record<Unit, [string, string]>> = { piece: ["pc", "pcs"], clove: ["clove", "cloves"], bunch: ["bunch", "bunches"], can: ["can", "cans"], pack: ["pack", "packs"], pinch: ["pinch", "pinches"] };

// Nobody buys 237 g or 1.37 kg: round up to a step the shop sells (5 g under 50, 10 g under 200, 50 g under 1 kg, 0.1 kg or l above).
// Spoons keep their decimals, they are measured, not bought.
const buyable = (q: number, unit: Unit): number => {
  const up = (step: number) => Math.round(Math.ceil(q / step - 1e-6) * step * 100) / 100;
  if (unit === "g" || unit === "ml") return up(q < 50 ? 5 : q < 200 ? 10 : 50);
  if (unit === "kg" || unit === "l") return up(0.1);
  return q;
};

// What the shopping list shows. Things bought whole are rounded up (1.3 bunches is 2 bunches in the shop), weights and volumes keep their decimals.
export const shopQuantity = (q: number | null, unit: Unit | null): string => {
  if (q === null) return "";
  const c = unit ? COUNTED[unit] : undefined;
  if (!c) return unit ? `${buyable(q, unit)} ${unit}` : `${q}`;
  const n = Math.max(1, Math.ceil(q - 1e-6));
  return `${n} ${n === 1 ? c[0] : c[1]}`;
};
