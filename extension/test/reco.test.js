import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyModel, updateModelOnOpen, makePersonalFn, MIN_OPENS } from "../src/lib/reco.js";

test("makePersonalFn returns null until enough opens", () => {
  assert.equal(makePersonalFn(null), null);
  assert.equal(makePersonalFn(emptyModel()), null);
});

test("updateModelOnOpen accumulates term + source affinity", () => {
  let m = emptyModel();
  m = updateModelOnOpen(m, { source: "github", title: "robot learning toolkit", abstract: "" });
  m = updateModelOnOpen(m, { source: "github", title: "robot navigation", abstract: "" });
  assert.ok(m.opens === 2);
  assert.ok(m.sourceAffinity.github > 0);
  assert.ok(m.termAffinity.robot > 0);
});

test("personalization boosts items like the ones opened", () => {
  let m = emptyModel();
  for (let i = 0; i < MIN_OPENS; i++) {
    m = updateModelOnOpen(m, { source: "github", title: "robot learning", abstract: "robot manipulation" });
  }
  const fn = makePersonalFn(m);
  assert.ok(fn, "should be active after MIN_OPENS");
  const similar = fn({ source: "github", title: "robot learning framework", abstract: "robot" });
  const unrelated = fn({ source: "arxiv", title: "quantum chemistry", abstract: "molecules" });
  assert.ok(similar > unrelated, `${similar} > ${unrelated}`);
});

test("term vocabulary stays bounded", () => {
  let m = emptyModel();
  for (let i = 0; i < 50; i++) {
    const words = Array.from({ length: 20 }, (_, j) => `term${i}_${j}`).join(" ");
    m = updateModelOnOpen(m, { source: "rss", title: words, abstract: "" });
  }
  assert.ok(Object.keys(m.termAffinity).length <= 400);
});
