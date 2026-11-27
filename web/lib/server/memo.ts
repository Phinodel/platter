import "server-only";
import { unstable_cache } from "next/cache";

// unstable_cache, but scripts that run outside Next (the smoke test) simply skip the cache instead of crashing.
export const memo = <A extends unknown[], R>(fn: (...a: A) => Promise<R>, keys: string[], opts: { tags: string[]; revalidate: number }) => {
  const cached = unstable_cache(fn, keys, opts);
  return async (...a: A): Promise<R> => {
    try {
      return await cached(...a);
    } catch (e) {
      if (/incrementalCache/i.test(String(e))) return fn(...a);
      throw e;
    }
  };
};
