// @ts-check
export function validDate(y, m, d) {
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** Date civile « AAAA-MM-JJ » → Date locale (sans décalage d'un jour). */
export function civilDate(dateOnly) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return null;
  const [y, m, d] = String(dateOnly).split('-').map(Number);
  return validDate(y, m, d) ? new Date(y, m - 1, d) : null;
}


export function eventTime(raw) {
  if (typeof raw !== 'string') return NaN;
  const day = civilDate(raw.slice(0, 10));
  if (!day) return NaN;
  if (raw.length === 10) return day.setHours(23, 59, 59, 999);
  if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d/.test(raw)) return NaN;
  const date = new Date(raw);
  if (raw.length === 16 && (date.getHours() !== +raw.slice(11,13) || date.getMinutes() !== +raw.slice(14))) return NaN;
  return date.getTime();
}
