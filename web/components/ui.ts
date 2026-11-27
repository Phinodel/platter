export const card = "rounded-[22px] border border-line bg-card p-5 shadow-[var(--shadow)]";
export const btn = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium disabled:opacity-50 not-disabled:active:opacity-80";
export const btnPrimary = `${btn} bg-olive text-on-olive not-disabled:hover:opacity-90`;
export const btnOutline = `${btn} border border-line bg-card text-ink not-disabled:hover:bg-t-grey`;
export const input = "min-h-11 w-full rounded-xl border border-line bg-card px-3 text-ink placeholder:text-muted [&:is(select)]:pr-10";
export const label = "grid gap-1.5 text-sm text-muted";
export const chip = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-ink";
export const tint = { orange: "bg-t-orange", blue: "bg-t-blue", sage: "bg-t-sage", pink: "bg-t-pink", grey: "bg-t-grey", olive: "bg-t-olive" } as const;
export const dot = { orange: "bg-dot-orange", blue: "bg-dot-blue", sage: "bg-dot-sage", pink: "bg-dot-pink", olive: "bg-olive" } as const;
export const h2 = "font-display text-xl font-semibold";

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
