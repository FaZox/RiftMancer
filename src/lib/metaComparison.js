// @ts-check
function series(source, unit, period, format, counts, unknown = 0, fetchedAt = null) {
  const rows = [...counts].map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || String(a.id).localeCompare(String(b.id)));
  return { source, unit, period, format, total: rows.reduce((n, row) => n + row.count, unknown), unknown, rows, fetchedAt };
}

export function encounterMeta(source, matches, { period, format = null, legendOf = id => id, formatOf = match => match.gameFormat } = /** @type {any} */ ({})) {
  const counts = new Map();
  const seen = new Set();
  let unknown = 0;
  for (const match of matches) {
    const date = match.date ?? match.createdAt;
    if (match.deleted || (match.id && seen.has(match.id))) continue;
    if (period && !(date >= period.from && date < period.to)) continue;
    if (format && formatOf(match) !== format) continue;
    if (match.id) seen.add(match.id);
    const id = match.oppLegendId ?? match.oppLegend;
    const key = id && legendOf(id);
    if (!key) unknown++;
    else counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return series(source, 'matches', period, format, counts, unknown);
}

export function publishedMeta(world) {
  const rows = world?.meta?.byZone?.ALL?.legends ?? [];
  const count = new Map(rows.filter(row => row.count > 0).map(row => [row.name, row.count]));
  return series('world', 'published', world?.meta?.window, 'standard', count, 0, world?.fetchedAt ?? null);
}
