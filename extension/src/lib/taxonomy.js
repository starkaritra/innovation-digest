/**
 * Domain -> Topic taxonomy. Selecting a topic auto-fills the source selectors (arXiv categories,
 * subreddits, GitHub language) so users don't have to memorize arXiv codes. Everything filled is
 * still fully editable afterwards. Free-text keywords refine further.
 *
 * Shape: DOMAINS[domainKey] = { label, topics: { topicKey: { label, arxivCategories, subreddits,
 * githubLanguage?, sources? } } }. `sources` lists which source toggles to enable for that topic.
 */

export const DOMAINS = {
  cs: {
    label: "Computer Science",
    topics: {
      ml: {
        label: "Machine Learning",
        arxivCategories: ["cs.LG", "stat.ML", "cs.AI"],
        subreddits: ["MachineLearning"],
        sources: ["arxiv", "hackerNews", "github", "reddit"],
      },
      nlp: {
        label: "Natural Language Processing / LLMs",
        arxivCategories: ["cs.CL"],
        subreddits: ["LanguageTechnology", "LocalLLaMA"],
        sources: ["arxiv", "hackerNews", "github", "reddit"],
      },
      cv: {
        label: "Computer Vision",
        arxivCategories: ["cs.CV"],
        subreddits: ["computervision"],
        sources: ["arxiv", "github", "reddit"],
      },
      robotics: {
        label: "Robotics",
        arxivCategories: ["cs.RO"],
        subreddits: ["robotics"],
        sources: ["arxiv", "github", "reddit"],
      },
      systems: {
        label: "Systems & Distributed Computing",
        arxivCategories: ["cs.DC", "cs.OS", "cs.PF"],
        subreddits: ["programming"],
        sources: ["arxiv", "hackerNews", "github"],
      },
      security: {
        label: "Security & Cryptography",
        arxivCategories: ["cs.CR"],
        subreddits: ["netsec"],
        sources: ["arxiv", "hackerNews", "reddit"],
      },
      theory: {
        label: "Algorithms & Theory",
        arxivCategories: ["cs.DS", "cs.CC"],
        subreddits: [],
        sources: ["arxiv"],
      },
      hci: {
        label: "Human-Computer Interaction",
        arxivCategories: ["cs.HC"],
        subreddits: [],
        sources: ["arxiv", "hackerNews"],
      },
      graphics: {
        label: "Graphics",
        arxivCategories: ["cs.GR"],
        subreddits: ["GraphicsProgramming"],
        sources: ["arxiv", "github"],
      },
    },
  },
  eess: {
    label: "Electrical Engineering & Systems",
    topics: {
      signal: { label: "Signal Processing", arxivCategories: ["eess.SP"], subreddits: ["DSP"], sources: ["arxiv"] },
      image: { label: "Image & Video", arxivCategories: ["eess.IV"], subreddits: [], sources: ["arxiv"] },
      audio: { label: "Audio & Speech", arxivCategories: ["eess.AS"], subreddits: [], sources: ["arxiv", "github"] },
    },
  },
  math: {
    label: "Mathematics",
    topics: {
      optimization: { label: "Optimization & Control", arxivCategories: ["math.OC"], subreddits: ["optimization"], sources: ["arxiv"] },
      probability: { label: "Probability", arxivCategories: ["math.PR"], subreddits: [], sources: ["arxiv"] },
      statistics: { label: "Statistics", arxivCategories: ["math.ST", "stat.TH"], subreddits: ["statistics"], sources: ["arxiv"] },
    },
  },
  physics: {
    label: "Physics",
    topics: {
      quantum: { label: "Quantum Physics & Computing", arxivCategories: ["quant-ph"], subreddits: ["QuantumComputing"], sources: ["arxiv", "hackerNews", "reddit"] },
      astro: { label: "Astrophysics", arxivCategories: ["astro-ph.CO", "astro-ph.GA"], subreddits: ["Astronomy"], sources: ["arxiv", "reddit"] },
      condmat: { label: "Condensed Matter", arxivCategories: ["cond-mat.mtrl-sci", "cond-mat.stat-mech"], subreddits: [], sources: ["arxiv"] },
      hep: { label: "High Energy Physics", arxivCategories: ["hep-th", "hep-ph"], subreddits: ["Physics"], sources: ["arxiv"] },
      gr: { label: "General Relativity", arxivCategories: ["gr-qc"], subreddits: [], sources: ["arxiv"] },
    },
  },
  qbio: {
    label: "Quantitative Biology",
    topics: {
      genomics: { label: "Genomics", arxivCategories: ["q-bio.GN"], subreddits: ["bioinformatics"], sources: ["arxiv"] },
      neuro: { label: "Neuroscience", arxivCategories: ["q-bio.NC"], subreddits: ["neuroscience"], sources: ["arxiv", "reddit"] },
    },
  },
  econ: {
    label: "Economics & Finance",
    topics: {
      finance: { label: "Quantitative Finance", arxivCategories: ["q-fin.CP", "q-fin.TR"], subreddits: ["algotrading"], sources: ["arxiv", "reddit"] },
      econometrics: { label: "Econometrics", arxivCategories: ["econ.EM"], subreddits: [], sources: ["arxiv"] },
    },
  },
  custom: {
    label: "Other / custom",
    topics: {
      custom: { label: "Custom (no preset)", arxivCategories: [], subreddits: [], sources: ["arxiv"] },
    },
  },
};

/** @returns {[{key,label}]} domains for a dropdown. */
export function domainOptions() {
  return Object.entries(DOMAINS).map(([key, d]) => ({ key, label: d.label }));
}

/** @returns {[{key,label}]} topics for a domain. */
export function topicOptions(domainKey) {
  const d = DOMAINS[domainKey];
  if (!d) return [];
  return Object.entries(d.topics).map(([key, t]) => ({ key, label: t.label }));
}

/** @returns {object|null} the preset for a domain/topic pair. */
export function getPreset(domainKey, topicKey) {
  return DOMAINS[domainKey]?.topics?.[topicKey] || null;
}
