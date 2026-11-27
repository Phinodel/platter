// Orders a batch-cooking session so that no appliance is double booked and no more than `maxParallel` dishes cook at once.
export type SessionTask = { id: string; title: string; minutes: number; cookWith: readonly string[] };
export type Kit = { burners: number; maxParallel: number; extras: readonly string[] };
export type Scheduled = SessionTask & { resource: string; start: number; end: number; note: string | null };

const SLOT = 5;
const SINGLE = ["oven", "cookeo", "slow cooker", "pressure cooker", "air fryer"];

export const clock = (minutes: number): string => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export const scheduleSession = (tasks: readonly SessionTask[], kit: Kit, startMinutes: number): { items: Scheduled[]; endsAt: number } => {
  const capacity = (r: string) => (r === "hob" ? kit.burners : r === "no cooking" ? 99 : SINGLE.includes(r) ? 1 : kit.burners);
  const available = (r: string) => r === "hob" || r === "no cooking" || kit.extras.includes(r);
  const use = new Map<string, number[]>();
  const running: number[] = [];
  const at = (arr: number[], i: number) => arr[i] ?? 0;
  const items: Scheduled[] = [];

  for (const t of [...tasks].toSorted((a, b) => b.minutes - a.minutes || a.title.localeCompare(b.title))) {
    const wanted = t.cookWith.length ? t.cookWith : ["hob"];
    const resource = wanted.find(available) ?? "hob";
    const note = wanted.includes(resource) ? null : `No ${wanted[0]} in your kitchen settings, so it is planned on the hob.`;
    const need = Math.max(2, Math.ceil(Math.max(10, t.minutes) / SLOT));
    const mine = use.get(resource) ?? [];
    use.set(resource, mine);
    let s = 0;
    for (;; s++) {
      let free = true;
      for (let i = s; i < s + need; i++) if (at(mine, i) >= capacity(resource) || at(running, i) >= kit.maxParallel) { free = false; break; }
      if (free) break;
    }
    for (let i = s; i < s + need; i++) { mine[i] = at(mine, i) + 1; running[i] = at(running, i) + 1; }
    items.push({ ...t, resource, start: startMinutes + s * SLOT, end: startMinutes + (s + need) * SLOT, note });
  }
  items.sort((a, b) => a.start - b.start || b.end - a.end);
  return { items, endsAt: items.reduce((m, i) => Math.max(m, i.end), startMinutes) };
};
