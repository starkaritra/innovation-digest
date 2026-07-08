/**
 * Curated catalog of article/news sources (org blogs & science magazines) as RSS/Atom feeds.
 * Every URL here was verified live to return a parseable feed. Users pick these by checkbox; the
 * pipeline expands the selected keys into named feeds. Custom feed URLs are still supported too.
 *
 * Note: Anthropic and Meta AI no longer publish a usable public RSS feed, so they're intentionally
 * absent (add via a custom feed/bridge if you have one). Meta's Engineering blog is included instead.
 */

export const CATALOG = [
  // AI labs & companies
  { key: "google-research", name: "Google Research", category: "AI labs & companies", url: "https://research.google/blog/rss/" },
  { key: "google-deepmind", name: "Google DeepMind", category: "AI labs & companies", url: "https://deepmind.google/blog/rss.xml" },
  { key: "google-ai", name: "Google — The Keyword (AI)", category: "AI labs & companies", url: "https://blog.google/technology/ai/rss/" },
  { key: "openai", name: "OpenAI", category: "AI labs & companies", url: "https://openai.com/news/rss.xml" },
  { key: "microsoft-research", name: "Microsoft Research", category: "AI labs & companies", url: "https://www.microsoft.com/en-us/research/feed/" },
  { key: "meta-eng", name: "Meta Engineering", category: "AI labs & companies", url: "https://engineering.fb.com/feed/" },
  { key: "nvidia", name: "NVIDIA", category: "AI labs & companies", url: "https://blogs.nvidia.com/feed/" },
  { key: "aws-ml", name: "AWS Machine Learning", category: "AI labs & companies", url: "https://aws.amazon.com/blogs/machine-learning/feed/" },
  { key: "huggingface", name: "Hugging Face", category: "AI labs & companies", url: "https://huggingface.co/blog/feed.xml" },

  // Academia
  { key: "mit-ai", name: "MIT News — AI", category: "Academia", url: "https://news.mit.edu/rss/topic/artificial-intelligence2" },
  { key: "stanford-sail", name: "Stanford AI (SAIL)", category: "Academia", url: "https://ai.stanford.edu/blog/feed.xml" },
  { key: "berkeley-bair", name: "Berkeley AI (BAIR)", category: "Academia", url: "https://bair.berkeley.edu/blog/feed.xml" },

  // Science & engineering
  { key: "nasa", name: "NASA", category: "Science & engineering", url: "https://www.nasa.gov/feed/" },
  { key: "esa", name: "ESA — Space Science", category: "Science & engineering", url: "https://www.esa.int/rssfeed/Our_Activities/Space_Science" },
  { key: "cern-courier", name: "CERN Courier", category: "Science & engineering", url: "https://cerncourier.com/feed/" },
  { key: "nature", name: "Nature", category: "Science & engineering", url: "https://www.nature.com/nature.rss" },
  { key: "quanta", name: "Quanta Magazine", category: "Science & engineering", url: "https://www.quantamagazine.org/feed/" },
  { key: "ieee-spectrum", name: "IEEE Spectrum", category: "Science & engineering", url: "https://spectrum.ieee.org/feeds/feed.rss" },
  { key: "sciencedaily-ai", name: "ScienceDaily — AI", category: "Science & engineering", url: "https://www.sciencedaily.com/rss/computers_math/artificial_intelligence.xml" },
  { key: "the-gradient", name: "The Gradient", category: "Science & engineering", url: "https://thegradient.pub/rss/" },
];

const BY_KEY = new Map(CATALOG.map((c) => [c.key, c]));

export function catalogByKey(key) {
  return BY_KEY.get(key) || null;
}

/** Group the catalog by category for rendering. @returns {[{category, sources:[]}]} */
export function catalogByCategory() {
  const groups = new Map();
  for (const c of CATALOG) {
    if (!groups.has(c.category)) groups.set(c.category, []);
    groups.get(c.category).push(c);
  }
  return [...groups.entries()].map(([category, sources]) => ({ category, sources }));
}

/** Resolve an interest's selected article-source keys + custom feed URLs into named feeds. */
export function resolveFeeds(interest) {
  const feeds = [];
  for (const key of interest.articleSources || []) {
    const c = BY_KEY.get(key);
    if (c) feeds.push({ url: c.url, name: c.name });
  }
  for (const url of interest.feeds || []) {
    let name = url;
    try {
      name = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      /* keep url */
    }
    feeds.push({ url, name });
  }
  return feeds;
}
