/**
 * Merge a fresh run's groups into the stored digest so the digest ACCUMULATES over time instead of
 * being overwritten by each run's delta (a scheduled run that finds 0 new items must not blank the
 * page). Deduplicates by id, caps per interest, and keeps the most recent items.
 */
export function mergeDigests(existing, incoming, capPerInterest = 150) {
  const byInterest = new Map();
  const order = [];
  const add = (interest, items) => {
    if (!byInterest.has(interest)) {
      byInterest.set(interest, new Map());
      order.push(interest);
    }
    const m = byInterest.get(interest);
    for (const it of items || []) if (!m.has(it.id)) m.set(it.id, it);
  };
  // incoming (newest) first so its items win on dedupe, then retain existing items.
  for (const g of incoming?.groups || []) add(g.interest, g.items);
  for (const g of existing?.groups || []) add(g.interest, g.items);

  const groups = order
    .map((interest) => {
      let items = [...byInterest.get(interest).values()];
      items.sort((a, b) => new Date(b.publishedISO || 0) - new Date(a.publishedISO || 0));
      return { interest, items: items.slice(0, capPerInterest) };
    })
    .filter((g) => g.items.length);

  return {
    generatedISO: incoming?.generatedISO || existing?.generatedISO || new Date().toISOString(),
    itemCount: groups.reduce((n, g) => n + g.items.length, 0),
    groups,
    errors: incoming?.errors || [],
    seeded: false,
    newCount: incoming?.itemCount || 0,
  };
}
