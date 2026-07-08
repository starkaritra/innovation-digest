import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEntries, bareId, buildQuery as arxivQuery } from "../src/lib/sources/arxiv.js";
import { parseFeed } from "../src/lib/sources/rss.js";
import { mapHits } from "../src/lib/sources/hackernews.js";
import { mapRepos, buildQuery as ghQuery } from "../src/lib/sources/github.js";
import { mapListing, buildSearchUrl } from "../src/lib/sources/reddit.js";
import { mapPapers } from "../src/lib/sources/semanticscholar.js";

const interest = { name: "T", keywords: ["a", "b"], reddit: { subreddits: ["ML"] }, github: {} };

test("arxiv: bareId strips version + prefix; buildQuery ORs keywords and cats", () => {
  assert.equal(bareId("http://arxiv.org/abs/2607.05394v2"), "2607.05394");
  const q = arxivQuery({ keywords: ["x", "y"], arxiv: { categories: ["cs.CL"] } });
  assert.match(q, /all:"x" OR all:"y"/);
  assert.match(q, /cat:cs\.CL/);
});

test("arxiv: parseEntries maps an Atom entry", () => {
  const xml = `<feed xmlns="http://www.w3.org/2005/Atom">
    <entry><id>http://arxiv.org/abs/2607.001v1</id><title>Great Paper</title>
    <summary>An abstract.</summary><published>2026-07-01T00:00:00Z</published>
    <author><name>Ada</name></author>
    <link rel="alternate" href="http://arxiv.org/abs/2607.001v1"/>
    <link title="pdf" href="http://arxiv.org/pdf/2607.001v1"/></entry></feed>`;
  const items = parseEntries(xml, interest);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, "arxiv:2607.001");
  assert.equal(items[0].title, "Great Paper");
  assert.ok(items[0].links.some((l) => l.label === "PDF"));
});

test("rss: parseFeed handles RSS 2.0 items", () => {
  const xml = `<rss><channel>
    <item><title>Post</title><link>https://x/p1</link><guid>g1</guid>
    <description>&lt;b&gt;Hi&lt;/b&gt;</description><pubDate>Tue, 01 Jul 2026 00:00:00 GMT</pubDate></item>
  </channel></rss>`;
  const items = parseFeed(xml, interest, "https://x/feed");
  assert.equal(items[0].id, "rss:g1");
  assert.equal(items[0].abstract, "Hi");
});

test("rss: parseFeed handles Atom entries", () => {
  const xml = `<feed xmlns="http://www.w3.org/2005/Atom">
    <entry><id>tag:1</id><title>A</title><summary>S</summary>
    <link href="https://x/a"/></entry></feed>`;
  const items = parseFeed(xml, interest, "https://x/feed");
  assert.equal(items[0].url, "https://x/a");
});

test("hackernews: mapHits carries points + comments as engagement", () => {
  const items = mapHits(
    { hits: [{ objectID: "1", title: "HN Post", url: "https://x", points: 120, num_comments: 40, created_at: "2026-07-01T00:00:00Z", author: "pg" }] },
    interest,
  );
  assert.equal(items[0].id, "hn:1");
  assert.equal(items[0].engagement.points, 120);
  assert.equal(items[0].engagement.comments, 40);
});

test("github: mapRepos carries stars; buildQuery ORs multi-keywords + created window", () => {
  const items = mapRepos(
    { items: [{ id: 9, full_name: "o/r", description: "d", html_url: "https://gh/o/r", stargazers_count: 300, created_at: "2026-07-01T00:00:00Z", owner: { login: "o" }, language: "Python" }] },
    interest,
  );
  assert.equal(items[0].id, "gh:9");
  assert.equal(items[0].engagement.stars, 300);
  const q = ghQuery({ keywords: ["x", "y"], github: {} }, Date.parse("2026-07-01T00:00:00Z"));
  assert.match(q, /\(x OR y\)/);
  assert.match(q, /created:>2026-07-01/);
});

test("reddit: buildSearchUrl restricts to subreddits; mapListing carries score", () => {
  const url = buildSearchUrl(interest, Date.now());
  assert.match(url, /\/r\/ML\/search\.json/);
  const items = mapListing(
    { data: { children: [{ data: { id: "abc", name: "t3_abc", title: "R", permalink: "/r/ML/x", url: "https://ext", score: 55, num_comments: 12, created_utc: Date.now() / 1000, subreddit: "ML", selftext: "" } }] } },
    interest,
    0,
  );
  assert.equal(items[0].id, "reddit:t3_abc");
  assert.equal(items[0].engagement.score, 55);
});

test("semanticscholar: mapPapers builds links + citations", () => {
  const items = mapPapers(
    { data: [{ paperId: "p1", title: "SP", abstract: "A", year: 2026, publicationDate: "2026-07-01", authors: [{ name: "Ann" }], externalIds: { DOI: "10.1/x", ArXiv: "2607.1" }, citationCount: 3 }] },
    interest,
  );
  assert.equal(items[0].id, "s2:p1");
  assert.equal(items[0].engagement.citations, 3);
  assert.ok(items[0].links.some((l) => l.label === "DOI"));
  assert.ok(items[0].links.some((l) => l.label === "arXiv"));
});
