// @ts-check
'use strict';
/**
 * Le texte positionné d'un PDF simple (export Word, comme les règles officielles
 * de Riftbound) : objets, object streams, FlateDecode, polices ToUnicode ou
 * WinAnsi. Ni images, ni chiffrement, ni formulaires. Sans dépendance
 * (archive/maquettes/PLAN-regles-codex.md). Testé : tests/pdfText.test.cjs.
 *
 * pdfLines(buffer) → [{ page, x, y, size, bold, text }] de haut en bas.
 */
const zlib = require('zlib');

const WS = '[\\x00\\t\\n\\f\\r ]';

function tokenize(src, pos = 0) {
  const re = /\s*(?:%[^\n\r]*\s*)*(<<|>>|\[|\]|\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()])*\))*\)|<[0-9A-Fa-f\s]*>|\/[^\s/<>[\]()%]*|[^\s/<>[\]()%]+)/y;
  re.lastIndex = pos;
  return () => { const m = re.exec(src); return m ? m[1] : null; };
}

const bytesOfString = (t) => {
  if (t[0] === '<') {
    let h = t.slice(1, -1).replace(/\s+/g, '');
    if (h.length % 2) h += '0';
    return (h.match(/../g) || []).map(x => parseInt(x, 16));
  }
  const out = [];
  const s = t.slice(1, -1);
  const esc = { n: 10, r: 13, t: 9, b: 8, f: 12 };
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '\\') { out.push(s.charCodeAt(i)); continue; }
    const c = s[++i];
    const oct = /^[0-7]{1,3}/.exec(s.slice(i, i + 3));
    if (oct) { out.push(parseInt(oct[0], 8)); i += oct[0].length - 1; }
    else if (c === '\r') { if (s[i + 1] === '\n') i++; }
    else if (c !== '\n') out.push(esc[c] ?? c.charCodeAt(0));
  }
  return out;
};

function parseValue(next, first = next(), depth = 0) {
  if (depth > 40) return null;
  if (first === '<<') {
    const d = {};
    for (let k = next(); k && k !== '>>'; k = next()) d[k.slice(1)] = parseValue(next, next(), depth + 1);
    return d;
  }
  if (first === '[') {
    const a = [];
    for (let k = next(); k !== null && k !== ']'; k = next()) a.push(parseValue(next, k, depth + 1));
    return a;
  }
  if (/^-?\d*\.?\d+$/.test(first)) return Number(first);
  return first;
}
function dictOf(body) {
  // remplace « n g R » par un jeton unique avant l'analyse
  const next = tokenize(body.replace(/(\d+)\s+\d+\s+R\b/g, '@$1'));
  return resolveMarks(parseValue(next));
}
function resolveMarks(v) {
  if (typeof v === 'string' && v[0] === '@') return { ref: Number(v.slice(1)) };
  if (Array.isArray(v)) return v.map(resolveMarks);
  if (v && typeof v === 'object' && !('ref' in v)) for (const k of Object.keys(v)) v[k] = resolveMarks(v[k]);
  return v;
}

const latin1 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };
const toBytes = (s) => Uint8Array.from(s, c => c.charCodeAt(0) & 255);

function readObjects(bytes, inflate) {
  const src = latin1(bytes);
  const objs = new Map();
  const re = new RegExp(`(\\d+)${WS}+\\d+${WS}+obj\\b`, 'g');
  let m, root = null;
  while ((m = re.exec(src))) {
    const start = re.lastIndex;
    let end = src.indexOf('endobj', start);
    if (end < 0) break;
    const s = src.indexOf('stream', start);
    let stream = null;
    let head = src.slice(start, end);
    if (s >= 0 && s < end) {
      head = src.slice(start, s);
      let from = s + 6;
      if (src[from] === '\r') from++;
      if (src[from] === '\n') from++;
      const len = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(head);
      const to = len ? from + Number(len[1]) : src.indexOf('endstream', from);
      stream = src.slice(from, to);
      end = src.indexOf('endobj', to);
    }
    re.lastIndex = end + 6;
    const dict = dictOf(head.trim());
    let data = null;
    if (stream !== null) {
      data = () => {
        if (String(dict.Filter ?? '').includes('FlateDecode')) return latin1(inflate(toBytes(stream)));
        return dict.Filter ? '' : stream;
      };
    }
    if (dict?.Root) root = dict.Root;
    objs.set(Number(m[1]), { value: dict, data });
  }
  for (const o of [...objs.values()]) {
    if (o.value?.Type !== '/ObjStm') continue;
    const text = o.data();
    const nums = text.slice(0, o.value.First).trim().split(/\s+/).map(Number);
    for (let i = 0; i < o.value.N; i++) {
      const at = o.value.First + nums[2 * i + 1];
      const to = i + 1 < o.value.N ? o.value.First + nums[2 * i + 3] : text.length;
      objs.set(nums[2 * i], { value: dictOf(text.slice(at, to).trim()), data: null });
    }
  }
  const t = /trailer\s*<<[\s\S]*?\/Root\s+(\d+)\s+\d+\s+R/.exec(src);
  return { objs, root: root || (t && { ref: Number(t[1]) }) };
}

function parseCMap(text) {
  const map = new Map();
  const uni = (h) => (h.match(/.{4}/g) || []).map(x => String.fromCharCode(parseInt(x, 16))).join('');
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const p of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>/g)) map.set(parseInt(p[1], 16), uni(p[2]));
  }
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const p of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]*>|\[[^\]]*\])/g)) {
      const a = parseInt(p[1], 16), b = parseInt(p[2], 16);
      if (p[3][0] === '[') {
        [...p[3].matchAll(/<([0-9A-Fa-f]*)>/g)].forEach((x, i) => map.set(a + i, uni(x[1])));
      } else {
        const base = uni(p[3].slice(1, -1));
        for (let c = a; c <= b; c++) map.set(c, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + c - a));
      }
    }
  }
  return map;
}

// WinAnsi : les octets 128–159 qui diffèrent de Latin-1
const WIN = { 128: '€', 130: '‚', 132: '„', 133: '…', 139: '‹', 140: 'Œ', 145: '‘', 146: '’', 147: '“', 148: '”', 149: '•', 150: '–', 151: '—', 153: '™', 155: '›', 156: 'œ', 159: 'Ÿ', 160: ' ' };

function pdfPages(bytes) {
  const inflate = (b) => zlib.inflateSync(b, { maxOutputLength: 20 * 1024 * 1024 });
  const { objs, root } = readObjects(bytes, inflate);
  const get = (v) => (v && typeof v === 'object' && 'ref' in v ? get(objs.get(v.ref)?.value) : v);
  const streamOf = (v) => objs.get(v?.ref)?.data?.() || '';
  const pages = [];
  (function walk(node, res) {
    const d = get(node);
    if (!d) return;
    const r = d.Resources ?? res;
    if (d.Type === '/Pages') (get(d.Kids) || []).forEach(k => walk(k, r));
    else pages.push({ d, res: get(r) });
  })(get(root)?.Pages, null);

  const cache = new Map();
  const fontOf = (v) => {
    const key = v?.ref ?? v;
    if (cache.has(key)) return cache.get(key);
    const f = get(v) || {};
    const wide = f.Subtype === '/Type0';
    const cmap = f.ToUnicode ? parseCMap(streamOf(f.ToUnicode)) : null;
    const widths = new Map();
    let dw = 500;
    if (wide) {
      const d = get(get(f.DescendantFonts)?.[0]) || {};
      dw = d.DW ?? 1000;
      const w = get(d.W) || [];
      for (let i = 0; i < w.length;) {
        if (Array.isArray(get(w[i + 1]))) { get(w[i + 1]).forEach((x, j) => widths.set(w[i] + j, x)); i += 2; }
        else { for (let c = w[i]; c <= w[i + 1]; c++) widths.set(c, w[i + 2]); i += 3; }
      }
    } else (get(f.Widths) || []).forEach((x, i) => widths.set((f.FirstChar || 0) + i, x));
    const font = {
      bold: /bold/i.test(String(f.BaseFont)),
      decode(b) {
        let text = '', adv = 0, spaces = 0;
        for (let i = 0; i < b.length; i += wide ? 2 : 1) {
          const c = wide ? (b[i] << 8) | b[i + 1] : b[i];
          const u = cmap?.get(c) ?? (wide ? '' : WIN[c] ?? String.fromCharCode(c));
          text += u;
          adv += (widths.get(c) ?? dw) / 1000;
          if (!wide && c === 32) spaces++;
        }
        return { text, adv, n: wide ? b.length / 2 : b.length, spaces };
      },
    };
    cache.set(key, font);
    return font;
  };

  const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];

  return pages.map(({ d, res }) => {
    const c = get(d.Contents);
    const content = (Array.isArray(c) ? c : [d.Contents]).map(streamOf).join('\n');
    const fonts = get(res?.Font) || {};
    const next = tokenize(content);
    const runs = [];
    let stack = [], ctm = [1, 0, 0, 1, 0, 0], saved = [], tm = ctm, lm = ctm, font = null, size = 1, tc = 0, tw = 0, tl = 0, th = 1;
    const move = (x, y) => { lm = mul([1, 0, 0, 1, x, y], lm); tm = lm; };
    const show = (s) => {
      if (!font) return;
      const r = font.decode(bytesOfString(s));
      const at = mul(tm, ctm);
      const w = (r.adv * size + r.n * tc + r.spaces * tw) * th;
      if (r.text) runs.push({ i: runs.length, x: at[4], y: at[5], w: w * Math.hypot(at[0], at[1]), size: size * Math.hypot(at[2], at[3]), bold: font.bold, text: r.text });
      tm = mul([1, 0, 0, 1, w, 0], tm);
    };
    for (let t = next(); t !== null; t = next()) {
      if (t === '[') { const a = []; for (let k = next(); k !== null && k !== ']'; k = next()) a.push(k); stack.push(a); continue; }
      if (t === '<<') { let depth = 1; for (let k = next(); k !== null && depth; k = depth ? next() : null) { if (k === '<<') depth++; if (k === '>>') depth--; } continue; }
      if (/^[(</]|^-?\d*\.?\d+$/.test(t)) { stack.push(t); continue; }
      const n = stack.map(Number);
      if (t === 'q') saved.push(ctm);
      else if (t === 'Q') ctm = saved.pop() || ctm;
      else if (t === 'cm') ctm = mul(n.slice(-6), ctm);
      else if (t === 'BT') { tm = lm = [1, 0, 0, 1, 0, 0]; }
      else if (t === 'Tf') { font = fonts[stack[0].slice(1)] ? fontOf(fonts[stack[0].slice(1)]) : null; size = n[1]; }
      else if (t === 'Tm') { tm = lm = n.slice(-6); }
      else if (t === 'Td') move(n[0], n[1]);
      else if (t === 'TD') { tl = -n[1]; move(n[0], n[1]); }
      else if (t === 'T*') move(0, -tl);
      else if (t === 'TL') tl = n[0];
      else if (t === 'Tc') tc = n[0];
      else if (t === 'Tw') tw = n[0];
      else if (t === 'Tz') th = n[0] / 100;
      else if (t === 'Tj') show(stack[0]);
      else if (t === "'") { move(0, -tl); show(stack[0]); }
      else if (t === 'TJ') for (const x of stack[0] || []) { if (/^[(<]/.test(x)) show(x); else tm = mul([1, 0, 0, 1, -Number(x) / 1000 * size * th, 0], tm); }
      stack = [];
    }
    return runs;
  });
}

/** Les fragments d'une page regroupés en lignes ; un grand blanc (colonne des numéros) devient une espace. */
function linesOfPage(runs, page) {
  const rows = [];
  for (const r of [...runs].sort((a, b) => b.y - a.y)) {
    let row = rows[rows.length - 1];
    if (!row || row.y - r.y > 2) rows.push(row = { y: r.y, runs: [] });
    row.runs.push(r);
  }
  return rows.map((row) => {
    // les fragments qui se suivent dans le flux restent dans leur ordre (une espace
    // peut empiéter sur la lettre suivante) ; seuls les blocs sont triés de gauche à droite
    const chunks = [];
    for (const r of row.runs.sort((a, b) => a.i - b.i)) {
      const last = chunks[chunks.length - 1];
      const end = last && last[last.length - 1];
      if (end && Math.abs(r.x - (end.x + end.w)) < 3) last.push(r);
      else chunks.push([r]);
    }
    row.runs = chunks.sort((a, b) => a[0].x - b[0].x).flat();
    let text = '', end = null;
    for (const r of row.runs) {
      if (end !== null && r.x - end > 8 && !/\s$/.test(text)) text += ' ';
      text += r.text;
      end = r.x + r.w;
    }
    const first = row.runs.find(r => r.text.trim()) || row.runs[0];
    return { page, x: Math.round(first.x), y: Math.round(row.y), size: Math.round(first.size), bold: first.bold, text: text.replace(/\s+/g, ' ').trim() };
  }).filter(l => l.text);
}

function pdfLines(bytes) {
  return pdfPages(bytes).flatMap((runs, i) => linesOfPage(runs, i));
}

module.exports = { pdfLines };
