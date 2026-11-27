export function Meals({ count }: { count: number }) {
  return <span className="inline-flex shrink-0 items-center rounded-full bg-card px-2.5 py-1 text-xs text-ink">{count} {count === 1 ? "meal" : "meals"}</span>;
}
