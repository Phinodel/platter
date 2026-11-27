// Readable recipe addresses: "Crème brûlée & vanilla" becomes "creme-brulee-and-vanilla".
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string): boolean => UUID.test(s);

export const slugify = (title: string): string => {
  const s = title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/['’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  // "new" is the add-a-recipe page; a slug that looks like an id would be read as one.
  return !s || s === "new" || isUuid(s) ? `${s ? `${s}-` : ""}recipe` : s;
};

// True when a stored slug (maybe with a "-2" style suffix) still belongs to this title, so editing a recipe does not change its address needlessly.
export const slugFits = (slug: string, title: string): boolean => {
  const base = slugify(title);
  return slug === base || (slug.startsWith(`${base}-`) && /^\d+$/.test(slug.slice(base.length + 1)));
};

// The first free slug for a title, given the slugs already taken.
export const pickSlug = (title: string, taken: Set<string>): string => {
  const base = slugify(title);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
};

// Saved links (private) have no slug and keep their id in the address, so a private title never ends up in a URL.
export const recipeHref = (r: { id: string; slug: string | null }): string => `/recipes/${r.slug ?? r.id}`;
