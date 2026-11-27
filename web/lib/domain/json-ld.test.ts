import { test } from "node:test";
import assert from "node:assert/strict";
import { isoDuration, jsonLdText } from "./json-ld";

test("jsonLdText cannot close the script tag", () => {
  const out = jsonLdText({ name: "</script><script>alert(1)</script> & more" });
  assert.ok(!out.includes("<") && !out.includes(">") && !out.includes("&"));
  assert.deepEqual(JSON.parse(out), { name: "</script><script>alert(1)</script> & more" });
});

test("isoDuration", () => {
  assert.equal(isoDuration(45), "PT45M");
  assert.equal(isoDuration(90), "PT1H30M");
  assert.equal(isoDuration(120), "PT2H");
  assert.equal(isoDuration(0), "PT0M");
});
