import { parseLine, type ParsedLine } from "@/lib/domain/ingredient-line";

export type CaptionResult = { title: string | null; ingredients: ParsedLine[]; steps: string[] };

const INGREDIENTS_HEAD = /^(the )?(ingredients?|what you(’|')?ll need|you(’|')?ll need|shopping list)\s*[:：-]?$/i;
const METHOD_HEAD = /^(the )?(method|instructions?|directions?|steps?|preparation|how to (make|cook)( it)?|recipe)\s*[:：-]?$/i;

// Leading bullets, emoji and checkboxes ("• ", "✅ ", "▢ ", "- ") are not part of the text.
const stripLead = (s: string) => s.replace(/^[^\p{L}\p{N}½¼¾]+/u, "").trim();
const stripNumbering = (s: string) => s.replace(/^(step\s*)?\d{1,2}\s*[.):]\s+/i, "").trim();
const clean = (raw: string) => raw.replace(/https?:\/\/\S+/g, "").replace(/(^|\s)[#@][\p{L}\p{N}_]+/gu, " ").replace(/\s+/g, " ").trim();

const looksLikeIngredient = (line: string): boolean => {
  const words = line.split(/\s+/);
  return words.length <= 9 && line.length <= 70 && /^(\d|[½¼¾])/.test(line) && !/^\d{1,2}\s*[.):]\s/.test(line);
};

// Turns a pasted caption, video description or transcript into ingredient lines and method steps.
// With "Ingredients" and "Method" headings it follows them; without, it guesses line by line. The user always reviews the result.
export const parseCaption = (text: string): CaptionResult => {
  const all = text.split(/\r?\n/).map((l) => stripLead(clean(l))).filter((l) => l.length > 0);
  // The first line is the title when it reads like one: short, not a sentence, not a heading or an ingredient.
  const head = all[0]?.replace(/[^\p{L}\p{N})]+$/u, "");
  const isTitle = !!head && all.length > 1 && head.length <= 80 && !/[.!?:]$/.test(all[0]) && !looksLikeIngredient(head) && !INGREDIENTS_HEAD.test(head) && !METHOD_HEAD.test(head);
  const lines = isTitle ? all.slice(1) : all;
  let mode: "none" | "ingredients" | "method" = "none";
  const ingredients: ParsedLine[] = [];
  const steps: string[] = [];
  for (const line of lines) {
    const bare = line.replace(/[:：]$/, "");
    if (INGREDIENTS_HEAD.test(bare)) { mode = "ingredients"; continue; }
    if (METHOD_HEAD.test(bare)) { mode = "method"; continue; }
    if (/[:：]$/.test(line) && line.split(/\s+/).length <= 4) continue; // a label such as "Full video:" whose link was removed
    if (mode === "ingredients") {
      const p = parseLine(line);
      if (p) ingredients.push(p);
    } else if (mode === "method") {
      const step = stripNumbering(line);
      if (step.length >= 3) steps.push(step);
    } else if (looksLikeIngredient(line)) {
      const p = parseLine(line);
      if (p) ingredients.push(p);
    } else if (line.split(/\s+/).length >= 4) {
      steps.push(stripNumbering(line));
    }
  }
  return { title: isTitle ? head : null, ingredients, steps };
};
