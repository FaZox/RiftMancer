// @ts-check
/**
 * Graded copies (PSA / CGC / BGS / other): optional field `grade` of a copy
 * (collectionDB.makeCopy), { company, score, cert, value? }. `value` is a
 * MANUAL price in euros for the slab, used instead of the Cardmarket price
 * by valueData. The field travels with the copy (no synced collection of its
 * own). Pure functions (tests/grading.test.mjs).
 */
export const GRADE_COMPANIES = ['PSA', 'CGC', 'BGS', 'Autre'];

/** A clean `grade` or null: company among GRADE_COMPANIES, score 0–10 (halves allowed), cert text, value > 0 or absent. */
export function normalizeGrade(g) {
  if (!g || typeof g !== 'object') return null;
  const company = GRADE_COMPANIES.includes(g.company) ? g.company : null;
  const score = Math.round(Number(g.score) * 2) / 2;
  if (!company || !Number.isFinite(score) || score <= 0 || score > 10) return null;
  const value = Math.round(Number(g.value) * 100) / 100;
  return {
    company,
    score,
    cert: String(g.cert || '').trim().slice(0, 40),
    ...(value > 0 ? { value } : {}),
  };
}

/** « PSA 10 », « BGS 9,5 » (the badge shown in lists). */
export function gradeLabel(g) {
  const n = normalizeGrade(g);
  if (!n) return '';
  return `${n.company === 'Autre' ? 'Grade' : n.company} ${String(n.score).replace('.', ',')}`;
}

/** The manual price (€) of a graded copy, or null (then the Cardmarket price applies). */
export function gradedValue(g) {
  return normalizeGrade(g)?.value ?? null;
}

/** Part of a stack key: copies with another grade are not in the same stack. */
export function gradeKey(g) {
  const n = normalizeGrade(g);
  return n ? `${n.company}${n.score}|${n.cert}|${n.value ?? ''}` : '';
}
