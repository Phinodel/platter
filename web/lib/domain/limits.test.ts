import { test } from "node:test";
import assert from "node:assert/strict";
import { PLAN_MAX_MEALS, PLAN_WARN_MEALS, planState } from "./limits";

test("a plan warns from 20 meals and is full from 30", () => {
  assert.equal(planState(0), "ok");
  assert.equal(planState(PLAN_WARN_MEALS - 1), "ok");
  assert.equal(planState(PLAN_WARN_MEALS), "warn");
  assert.equal(planState(PLAN_MAX_MEALS - 1), "warn");
  assert.equal(planState(PLAN_MAX_MEALS), "full");
  assert.equal(PLAN_MAX_MEALS >= 28, true); // breakfast, lunch, dinner and dessert for a whole week must fit
});
