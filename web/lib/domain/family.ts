export const INVITE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const inviteCodeFrom = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => INVITE_CHARS[b % INVITE_CHARS.length]).join("");

export type JoinInput = {
  userId: string;
  alone: boolean;
  bringHistory: boolean;
  thisWeek: string;
  recipes: { id: string; createdBy: string }[];
  customisations: { recipeId: string; updatedBy: string }[];
  customisedInTarget: ReadonlySet<string>;
  plans: { id: string; weekStart: string; createdBy: string }[];
  targetWeeks: ReadonlySet<string>;
};

export type JoinMoves = {
  recipeIds: string[];
  customisationsDrop: string[];
  customisationsMove: string[];
  planIds: string[];
  plansKept: number;
};

export const joinMoves = (i: JoinInput): JoinMoves => {
  const own = (who: string) => i.alone || who === i.userId;
  const custs = i.customisations.filter((c) => own(c.updatedBy)).map((c) => c.recipeId);
  const plans = i.plans.filter((p) => own(p.createdBy));
  const movable = plans.filter((p) => (i.bringHistory || p.weekStart >= i.thisWeek) && !i.targetWeeks.has(p.weekStart));
  return {
    recipeIds: i.recipes.filter((r) => own(r.createdBy)).map((r) => r.id),
    customisationsDrop: custs.filter((id) => i.customisedInTarget.has(id)),
    customisationsMove: custs.filter((id) => !i.customisedInTarget.has(id)),
    planIds: movable.map((p) => p.id),
    plansKept: plans.length - movable.length,
  };
};
