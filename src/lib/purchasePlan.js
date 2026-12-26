// @ts-check
function required(targets, mode) {
  const result = new Map();
  for (const target of targets) {
    for (const [cardId, quantity] of target.needs) {
      const current = result.get(cardId) ?? 0;
      result.set(cardId, mode === 'simultaneous' ? current + quantity : Math.max(current, quantity));
    }
  }
  return result;
}

function basket(targets, stock, prices, mode) {
  const lines = [...required(targets, mode)].flatMap(([cardId, need]) => {
    const quantity = Math.max(0, need - (stock.get(cardId) ?? 0));
    return quantity ? [{ cardId, quantity, unitCents: prices.get(cardId) }] : [];
  });
  const unpriced = lines.filter(line => !Number.isInteger(line.unitCents) || line.unitCents < 0);
  return { lines, unpriced, total: lines.reduce((n, line) => n + (unpriced.includes(line) ? 0 : line.unitCents * line.quantity), 0) };
}

export function proposeBasket({ targets, stock, prices, budgetCents, mode = 'alternate' }) {
  const possible = targets.filter(target => !target.partial);
  let completed = [];
  let current = basket(completed, stock, prices, mode);
  let remaining = possible;
  while (remaining.length) {
    const choices = remaining.map(target => {
      const group = [...completed, target];
      const next = basket(group, stock, prices, mode);
      if (next.unpriced.length || next.total > budgetCents) return null;
      const additional = mode === 'alternate' ? remaining.filter(other =>
        basket([...group, other], stock, prices, mode).lines.every(line =>
          line.quantity <= (next.lines.find(row => row.cardId === line.cardId)?.quantity ?? 0))) : [target];
      return { target, next, additional, marginal: next.total - current.total };
    }).filter(Boolean).sort((a, b) => {
      if (a.marginal === 0 || b.marginal === 0) return a.marginal - b.marginal || b.additional.length - a.additional.length || a.target.id.localeCompare(b.target.id);
      return b.additional.length * a.marginal - a.additional.length * b.marginal || a.marginal - b.marginal
        || a.target.id.localeCompare(b.target.id);
    });
    const choice = choices[0];
    if (!choice) break;
    completed = [...completed, ...choice.additional];
    remaining = remaining.filter(target => !choice.additional.includes(target));
    current = choice.next;
  }
  const remainingTargets = targets.filter(target => !completed.includes(target));
  const outstanding = basket(targets, stock, prices, mode);
  const lines = current.lines.map(line => ({
    ...line, helps: completed.filter(target => (target.needs.get(line.cardId) ?? 0) > 0).map(target => target.id),
  }));
  return {
    lines, totalCents: current.total, completedIds: completed.map(target => target.id),
    partialIds: remainingTargets.map(target => target.id), unpriced: outstanding.unpriced,
    remainingCents: budgetCents - current.total,
  };
}
