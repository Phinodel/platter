export type PageItem = number | "…";

// Page numbers to show: everything when it fits, else first and last with the current page and its neighbours.
export const pageWindow = (page: number, pages: number, slots: number): PageItem[] => {
  if (pages <= slots) return Array.from({ length: pages }, (_, i) => i + 1);
  if (slots <= 3) {
    const start = Math.min(Math.max(1, page - 1), pages - 2);
    return [start, start + 1, start + 2];
  }
  if (page <= 4) return [1, 2, 3, 4, 5, "…", pages];
  if (page >= pages - 3) return [1, "…", pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, "…", page - 1, page, page + 1, "…", pages];
};
