/**
 * Barrières de version (lot L18) : logique pure de `release:check`.
 * Les évaluations (`eval:matcher`, `eval:detector`) écrivent des rapports JSON ;
 * ici on les compare à la référence enregistrée dans `docs/baseline-ia.json`
 * (chiffres de `docs/baseline-ia.json`).
 *   - « acceptée juste » : au plus 0,5 point sous la référence ;
 *   - fausses acceptations : jamais au-dessus du plafond de la référence (0 % visé).
 */
export const MAX_DROP = 0.005;

/** Chiffres du rapport du détecteur : première ligne des modèles, scènes simulées et photos réelles. */
export function detectorFigures(report) {
  const m = report?.models?.[0];
  if (!m) return null;
  return {
    identified: m.sim?.identified ?? null,
    wrong: m.sim?.wrong ?? null,
    realIdentified: m.real?.identified ?? null,
    realWrong: m.real?.wrong ?? null,
  };
}

/** Chiffres du rapport du matcher : réglage calibré. */
export function matcherFigures(report) {
  const c = report?.calibrated || report?.after;
  if (!c) return null;
  return { acceptedRight: c.acceptedRight, acceptedWrong: c.acceptedWrong };
}

function compare(label, current, base, rightKeys, wrongKeys, problems) {
  for (const k of rightKeys) {
    if (base[k] == null) continue;
    if (current[k] == null) problems.push(`${label} : « ${k} » absent du rapport`);
    else if (current[k] < base[k] - MAX_DROP - 1e-9) problems.push(`${label} : ${k} ${(100 * current[k]).toFixed(1)} % < référence ${(100 * base[k]).toFixed(1)} % − 0,5 point`);
  }
  for (const k of wrongKeys) {
    if (base[k] == null) continue;
    if (current[k] == null) problems.push(`${label} : « ${k} » absent du rapport`);
    else if (current[k] > base[k] + 1e-9) problems.push(`${label} : ${k} ${(100 * current[k]).toFixed(2)} % > plafond ${(100 * base[k]).toFixed(2)} %`);
  }
}

/** Compare les rapports d'évaluation à la référence. Retourne la liste des régressions. */
export function evalRegressions({ baseline, matcher, detector }) {
  const problems = [];
  if (!baseline) return ['référence des modèles IA absente (docs/baseline-ia.json) : lancer `release:check --save-baseline`'];
  const mf = matcherFigures(matcher);
  if (!mf) problems.push('rapport eval:matcher introuvable ou vide (model/eval-report.json)');
  else if (!baseline.matcher) problems.push('référence du matcher absente de docs/baseline-ia.json');
  else compare('matcher', mf, baseline.matcher, ['acceptedRight'], ['acceptedWrong'], problems);
  const df = detectorFigures(detector);
  if (!df) problems.push('rapport eval:detector introuvable ou vide (model/eval-detector.json)');
  else if (!baseline.detector) problems.push('référence du détecteur absente de docs/baseline-ia.json : lancer eval:detector puis `release:check --save-baseline`');
  else compare('détecteur', df, baseline.detector, ['identified', 'realIdentified'], ['wrong', 'realWrong'], problems);
  return problems;
}

/** Référence à écrire depuis les rapports courants. */
export function makeBaseline({ matcher, detector }, date = new Date().toISOString().slice(0, 10)) {
  return { date, matcher: matcherFigures(matcher), detector: detectorFigures(detector) };
}

/** Mesures de performance ressentie : au plus +20 % par rapport à `docs/baseline-perf.json` (plus bas = mieux). */
export const PERF_TOLERANCE = 0.2;
const PERF_LABELS = { startupMs: 'démarrage (ms)', collectionOpenMs: 'ouverture de la Collection (ms)', scrollAvgMs: 'défilement, temps moyen par image (ms)', scrollP95Ms: 'défilement, image la plus lente à 95 % (ms)' };
export function perfRegressions({ baseline, current }) {
  if (!baseline) return ['référence de performance absente (docs/baseline-perf.json) : lancer `npm run perf -- --save-baseline`'];
  const problems = [];
  for (const [k, label] of Object.entries(PERF_LABELS)) {
    if (baseline[k] == null) continue;
    if (current?.[k] == null) problems.push(`performance : « ${label} » absent de la mesure`);
    else if (current[k] > Math.max(baseline[k] * (1 + PERF_TOLERANCE), baseline[k] + 10) + 1e-9) problems.push(`performance : ${label} ${current[k]} > référence ${baseline[k]} + 20 %`);
  }
  return problems;
}

/** Les contrôles exigés avant une version, dans l'ordre. `android` ajoute le scénario sur téléphone. */
export function gateSteps({ android = false } = {}) {
  const steps = [
    { id: 'e2e', label: 'Parcours E2E (PC)', cmd: ['npm', 'run', 'test:e2e'] },
    { id: 'a11y', label: 'Accessibilité axe-core', cmd: ['npm', 'run', 'test:a11y'] },
    { id: 'perf', label: 'Performance ressentie (+20 % max)', cmd: ['npm', 'run', 'perf'] },
    { id: 'build', label: 'Build', cmd: ['npx', 'vite', 'build'] },
    { id: 'budget', label: 'Budget du bundle', cmd: ['npm', 'run', 'bundle:budget'] },
    { id: 'matcher', label: 'eval:matcher', cmd: ['npm', 'run', 'eval:matcher'] },
    { id: 'detector', label: 'eval:detector', cmd: ['npm', 'run', 'eval:detector'] },
  ];
  if (android) steps.push({ id: 'android', label: 'Scénario Android (appareil branché)', cmd: ['gradlew', 'connectedDebugAndroidTest'], cwd: 'android' });
  return steps;
}
