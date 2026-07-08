/**
 * XML parsing for Atom (arXiv) and RSS/Atom feeds. A MV3 service worker has no DOMParser, so we
 * bundle fast-xml-parser (esbuild flattens it into the built background script). Also runs in Node
 * for tests/headless verification.
 */
import { XMLParser } from "fast-xml-parser";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: true,
  textNodeName: "#text",
  parseAttributeValue: false,
  isArray: (name) => ["entry", "item", "author", "link", "category"].includes(name),
});

export function parseXml(xml) {
  return parser.parse(xml);
}

/** Coerce a fast-xml-parser node (string | {#text} | object) to a trimmed string. */
export function nodeText(node) {
  if (node == null) return "";
  if (typeof node === "string") return node.trim();
  if (typeof node === "number") return String(node);
  if (typeof node === "object") {
    const t = node["#text"];
    if (typeof t === "string") return t.trim();
    if (typeof t === "number") return String(t);
  }
  return "";
}

/** Always return an array for a node fast-xml-parser may collapse to a single object. */
export function asArray(v) {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}
