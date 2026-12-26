/**
 * Translation check (dev tool and tests/i18n.test.mjs): every stable key t('domaine.cle')
 * used in src/ and whether src/i18n/fr + en have it.
 *   node scripts/i18n-extract.mjs   → counts, and the unknown keys
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';
import { parse } from '@babel/parser';
import traverseMod from '@babel/traverse';

const traverse = traverseMod.default || traverseMod;

function files(p) {
  const st = statSync(p);
  if (st.isDirectory()) return readdirSync(p).flatMap(n => files(join(p, n)));
  return ['.js', '.jsx'].includes(extname(p)) ? [p] : [];
}

/** { tkeys: t() stable keys → [file:line…], dynamic: t() calls whose key is not a written string }, under `dirs`. */
export function collectTexts(root, dirs = ['src']) {
  const dynamic = [];
  const tkeys = new Map();
  for (const f of dirs.flatMap(d => files(join(root, d)))) {
    const rel = relative(root, f).split(sep).join('/');
    if (rel === 'src/lib/i18n.js') continue;
    const src = readFileSync(f, 'utf8');
    if (!/\bt\(/.test(src)) continue;
    const importsT = /import\s*\{[^}]*\bt\b[^}]*\}\s*from\s*'[^']*\/i18n(\.js)?'/.test(src);
    if (!importsT) continue;
    const ast = parse(src, { sourceType: 'module', plugins: ['jsx'] });
    traverse(ast, {
      CallExpression(path) {
        const c = path.node.callee;
        if (c.type !== 'Identifier' || c.name !== 't' || path.scope.getBinding('t')?.kind !== 'module') return;
        const a = path.node.arguments[0];
        const where = `${rel}:${path.node.loc.start.line}`;
        if (a?.type === 'StringLiteral') { if (!tkeys.has(a.value)) tkeys.set(a.value, []); tkeys.get(a.value).push(where); } else dynamic.push(where);
      },
    });
  }
  return { dynamic, tkeys };
}

if (process.argv[1] && process.argv[1].endsWith('i18n-extract.mjs')) {
  const root = process.cwd();
  const FR = (await import('../src/i18n/fr/index.js')).default;
  const { tkeys, dynamic } = collectTexts(root);
  const unknown = [...tkeys.keys()].filter(k => !(k in FR));
  console.log(`${tkeys.size} clés utilisées, ${unknown.length} inconnues, ${Object.keys(FR).length} définies`);
  if (unknown.length) console.log(unknown.slice(0, 20).join('\n'));
  if (dynamic.length) console.log(`${dynamic.length} appels t() sans clé écrite en dur : ${dynamic.slice(0, 10).join(', ')}`);
}
