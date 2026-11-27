import { ZodError } from "zod";

// What a form action hands back to the page instead of throwing: either it worked (optionally with a note) or here is why not.
export type ActionResult = { ok: true; notice?: string } | { error: string };

// A failure the person can fix or should simply read ("You’re the only one here"). Anything else is a real bug and still throws.
export class UserError extends Error {}

export const FRIENDLY_INVALID = "That didn’t look right. Check what you typed and try again.";

export const errorMessage = (e: unknown): string | null =>
  e instanceof UserError ? e.message : e instanceof ZodError || e instanceof SyntaxError ? FRIENDLY_INVALID : null;

// Wraps a server action so expected failures come back as `{ error }`. redirect() and notFound() still pass straight through.
export const guarded = <A extends unknown[]>(fn: (...args: A) => Promise<unknown>) => async (...args: A): Promise<ActionResult> => {
  try {
    await fn(...args);
    return { ok: true };
  } catch (e) {
    const message = errorMessage(e);
    if (message) return { error: message };
    throw e;
  }
};
