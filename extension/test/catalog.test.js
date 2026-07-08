import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOG, catalogByKey, catalogByCategory, resolveFeeds } from "../src/lib/catalog.js";

test("catalog entries are well-formed with unique keys + https urls", () => {
  const keys = new Set();
  for (const c of CATALOG) {
    assert.ok(c.key && c.name && c.category && /^https:\/\//.test(c.url), `bad entry ${c.key}`);
    assert.ok(!keys.has(c.key), `dup key ${c.key}`);
    keys.add(c.key);
  }
});

test("catalogByKey + catalogByCategory work", () => {
  assert.equal(catalogByKey("openai").name, "OpenAI");
  assert.equal(catalogByKey("nope"), null);
  const cats = catalogByCategory();
  assert.ok(cats.length >= 2);
  assert.ok(cats.every((g) => g.category && Array.isArray(g.sources)));
});

test("resolveFeeds expands catalog keys + custom URLs into named feeds", () => {
  const feeds = resolveFeeds({
    articleSources: ["openai", "unknown-key"],
    feeds: ["https://blog.example.com/rss"],
  });
  assert.ok(feeds.some((f) => f.name === "OpenAI" && f.url.includes("openai.com")));
  assert.ok(feeds.some((f) => f.name === "blog.example.com"));
  assert.ok(!feeds.some((f) => f.name === "unknown-key"));
});
