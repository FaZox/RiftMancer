import { useCallback, useEffect, useRef, useState } from 'react';
import { tx } from './i18n.js';
import { parseBo3, bo3Result } from './swiss.js';
import { readPlayerName } from './cercle.js';
/**
 * Client de la salle de tournoi hébergée par un PC du Wi-Fi (PLAN § 5,
 * décision « PC d'abord » ; serveur : electron/server.cjs /api/salle/*).
 *
 *   - parseSalleQr : le QR de la salle (JSON { app, kind:'salle', code, host, port }) ;
 *   - useSalle : rejoindre / héberger (PC), polling de l'état toutes les 2 s,
 *     actions (démarrer, résultat Bo3, ronde, terminer), et à la clôture les
 *     matchs du joueur sont enregistrés dans org.matches (id déterministe,
 *     jamais deux fois).
 *
 * Pur sauf le hook : testé sous Node (tests/salleClient.test.mjs).
 */

export const SALLE_ID_KEY = 'rb.salle.id';

/** Mon id de joueur stable sur cet appareil (créé au besoin). */
export function salleIdOf(storage = globalThis.localStorage) {
  try {
    let id = storage?.getItem(SALLE_ID_KEY);
    if (!id || !/^[a-z0-9-]{8,60}$/i.test(id)) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `j-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
      storage?.setItem(SALLE_ID_KEY, id);
    }
    return id;
  } catch { return `j-${Date.now()}`; }
}

/** Le contenu du QR affiché par le PC hôte. */
export function salleQrPayload({ code, host, port }) {
  return JSON.stringify({ app: 'riftmancer', kind: 'salle', code, host, port });
}

/**
 * Lit un QR de salle : JSON { app:'riftmancer', kind:'salle', code, host, port },
 * ou une URL du serveur PC contenant ?salle=CODE (le host vient de l'URL).
 * → { code, host, port } ou null.
 */
export function parseSalleQr(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  try {
    const j = JSON.parse(s);
    if (j && j.app === 'riftmancer' && j.kind === 'salle' && typeof j.code === 'string' && typeof j.host === 'string' && Number(j.port)) {
      return { code: j.code, host: j.host, port: Number(j.port) };
    }
  } catch { /* pas du JSON */ }
  try {
    const u = new URL(s);
    const code = u.searchParams.get('salle') || (u.hash.match(/salle=([A-Z2-9]{6})/i) || [])[1];
    if (code && /^https?:$/.test(u.protocol)) return { code: code.toUpperCase(), host: u.hostname, port: Number(u.port) || (u.protocol === 'https:' ? 443 : 80) };
  } catch { /* pas une URL */ }
  return null;
}

export const salleBase = ({ host, port }) => `http://${host}:${port}`;

async function callSalle(base, path, body = {}, method = 'POST') {
  const r = await fetch(`${base}/api/salle/${path}${method === 'GET' ? (body.code ? `?code=${encodeURIComponent(body.code)}&joueur=${encodeURIComponent(body.joueur || '')}` : '') : ''}`, {
    method,
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(json?.message || json?.error || String(r.status)), { status: r.status, code: json?.error });
  return json;
}

/**
 * Les matchs d'un joueur à la clôture de la salle, prêts pour org.matches
 * (même forme que electron/salle.cjs matchesFor ; id déterministe `salle:<code>:r<r>:m<i>`).
 */
export function salleMatchesFor(snap, playerId) {
  const nameOf = (id) => (snap.players || []).find(p => p.id === id)?.name || id;
  const out = [];
  for (const r of snap.results || []) {
    if (r.a !== playerId && r.b !== playerId) continue;
    const sc = parseBo3(r.score);
    if (!sc) continue;
    const aIsMe = r.a === playerId;
    const res = bo3Result(r.score);
    const myResult = aIsMe ? res : (res === 'win' ? 'loss' : res === 'loss' ? 'win' : 'draw');
    const games = [];
    for (let k = 0; k < sc.w + sc.l; k++) games.push({ result: k < sc.w ? (aIsMe ? 'win' : 'loss') : (aIsMe ? 'loss' : 'win') });
    out.push({
      id: `salle:${snap.code}:r${r.round}:m${r.i}`,
      date: Date.now(),
      mode: '1v1',
      oppName: nameOf(aIsMe ? r.b : r.a),
      result: myResult,
      format: 'bo3',
      games,
      eventName: snap.name,
      round: r.round + 1,
      deckId: null, myLegendId: null, oppLegendId: null, wentFirst: null, notes: '',
    });
  }
  return out;
}

const POLL_MS = 2000;

/**
 * Hook React : la salle rejointe/hébergée. `org` = contrôleur (org.matches pour
 * la clôture), `notify` = showNotification.
 * room = { base, code, playerId, name, salle (snapshot), qr? } | null
 */
export function useSalle(org, notify) {
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const roomRef = useRef(null);
  const timer = useRef(null);
  const recordedRef = useRef(''); // code de la salle déjà enregistrée dans Matchs
  roomRef.current = room;

  const stop = useCallback(() => { if (timer.current) clearInterval(timer.current); timer.current = null; }, []);
  useEffect(() => stop, [stop]);

  /** À la clôture : enregistre mes matchs de la salle dans Matchs (une seule fois). */
  const recordIfDone = useCallback((snap) => {
    if (!snap || snap.status !== 'done' || !roomRef.current) return;
    if (recordedRef.current === snap.code) return;
    recordedRef.current = snap.code;
    const mine = salleMatchesFor(snap, roomRef.current.playerId);
    let n = 0;
    for (const m of mine) {
      if (org?.matches?.byId?.has(m.id)) continue; // déjà enregistré
      org?.matches?.save(m);
      n++;
    }
    if (n > 0) notify?.(tx('{n} matchs de la salle enregistrés dans Matchs', { n }), 'success');
  }, [org, notify]);

  const poll = useCallback(async () => {
    const r = roomRef.current;
    if (!r) return;
    try {
      const j = await callSalle(r.base, 'etat', { code: r.code, joueur: r.playerId }, 'GET');
      if (!j?.salle) return;
      setRoom(prev => (prev && prev.code === r.code ? { ...prev, salle: j.salle } : prev));
      recordIfDone(j.salle);
    } catch { /* réseau coupé entre deux sondages : on réessaie */ }
  }, [recordIfDone]);

  const startPolling = useCallback(() => {
    stop();
    timer.current = setInterval(poll, POLL_MS);
  }, [poll, stop]);

  const wrap = useCallback(async (fn) => {
    setBusy(true); setErr(null);
    try { return await fn(); } catch (e) { setErr(e.message || String(e)); return null; } finally { setBusy(false); }
  }, []);

  /** PC : héberge une salle (le serveur local tourne déjà). */
  // baseOverride : le serveur du téléphone hôte (salleHostBridge.phoneHostBase), sinon le PC.
  const heberger = useCallback((name, baseOverride) => wrap(async () => {
    const playerId = salleIdOf();
    const base = baseOverride || (typeof window !== 'undefined' && window.location?.origin) || 'http://127.0.0.1:47321';
    const j = await callSalle(base, 'creer', { hostId: playerId, name });
    const next = { base, code: j.code, playerId, name: readPlayerName() || name || tx('Hôte'), salle: j.salle, qr: salleQrPayload({ code: j.code, host: j.host, port: j.port }) };
    recordedRef.current = '';
    setRoom(next);
    startPolling();
    return next;
  }), [wrap, startPolling]);

  /** Rejoindre une salle du Wi-Fi (QR scanné ou code saisi). */
  const rejoindre = useCallback((qr, name) => wrap(async () => {
    const base = salleBase(qr);
    const playerId = salleIdOf();
    const j = await callSalle(base, 'rejoindre', { code: qr.code, id: playerId, name: name || readPlayerName() || tx('Joueur') });
    const next = { base, code: qr.code, playerId, name: j.player?.name || name, salle: j.salle };
    recordedRef.current = '';
    setRoom(next);
    startPolling();
    return next;
  }), [wrap, startPolling]);

  const post = useCallback((path, body) => wrap(async () => {
    const r = roomRef.current;
    if (!r) return null;
    const j = await callSalle(r.base, path, { code: r.code, hostId: r.playerId, ...body });
    if (j?.salle) { setRoom(prev => (prev ? { ...prev, salle: j.salle } : prev)); recordIfDone(j.salle); }
    return j;
  }), [wrap, recordIfDone]);

  const quitter = useCallback(() => wrap(async () => {
    const r = roomRef.current;
    if (r) await callSalle(r.base, 'quitter', { code: r.code, id: r.playerId }).catch(() => {});
    stop();
    setRoom(null);
  }), [wrap, stop]);

  return {
    room, busy, err,
    heberger, rejoindre, quitter,
    demarrer: () => post('demarrer', {}),
    resultat: (match, score) => post('resultat', { by: roomRef.current?.playerId, match, score }),
    ronde: () => post('ronde', {}),
    terminer: () => post('terminer', {}),
    supprimer: () => post('supprimer', {}).then(() => { stop(); setRoom(null); }),
    refresh: poll,
  };
}
