// @ts-check
import { useCallback, useEffect, useRef, useState } from 'react';
import { saveSoiree, soireeFromSalle } from './soirees.js';
import { t } from './i18n.js';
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
  if (json?.salle?.serverNow) json.salle.skew = json.salle.serverNow - Date.now();
  return json;
}

/** Secondes restantes de la ronde, à l'heure de l'hôte (`skew` = son avance sur cet appareil). */
export function timeLeft(salle, now = Date.now()) {
  return salle?.timerEndsAt ? Math.max(0, Math.round((salle.timerEndsAt - now - (salle.skew || 0)) / 1000)) : 0;
}

/** « 2-1 » vu par l'adversaire : « 1-2 ». */
export const mirrorScore = (s) => String(s || '').split('-').reverse().join('-');

/** Ma table de la ronde en cours : { i, pair, opp (id ou null = exempt), iAmA, call } ou null. */
export function myTable(salle, playerId) {
  if (salle?.status !== 'running') return null;
  const i = (salle.pairs || []).findIndex(p => p.a === playerId || p.b === playerId);
  if (i < 0) return null;
  const pair = salle.pairs[i];
  const iAmA = pair.a === playerId;
  return { i, pair, iAmA, opp: iAmA ? pair.b : pair.a, call: (salle.calls || []).find(c => c.match === i) || null };
}

/**
 * Les matchs d'un joueur à la clôture de la salle, prêts pour org.matches
 * (même forme que electron/salle.cjs matchesFor ; id déterministe `salle:<code>:r<r>:m<i>`).
 */
export function salleMatchesFor(snap, playerId, { deckId = null, myLegendId = null, oppLegends = {} } = /** @type {any} */ ({})) {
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
      ...(snap.rounds ? { rounds: snap.rounds } : {}),
      deckId, myLegendId, oppLegendId: oppLegends[aIsMe ? r.b : r.a] || null, wentFirst: null, notes: '',
    });
  }
  return out;
}

export const SALLE_ROOM_KEY = 'rb.salle.room';

/** Retient la salle en cours sur cet appareil ; une salle terminée (ou null) est oubliée. */
export function saveRoom(room, storage = globalThis.localStorage) {
  try {
    if (!room || room.salle?.status === 'done') storage?.removeItem(SALLE_ROOM_KEY);
    else storage?.setItem(SALLE_ROOM_KEY, JSON.stringify(room));
  } catch { /* stockage indisponible : la salle ne sera pas reprise */ }
}

/** La salle retenue, ou null (rien, ou contenu illisible). */
export function loadRoom(storage = globalThis.localStorage) {
  try {
    const r = JSON.parse(storage?.getItem(SALLE_ROOM_KEY) || 'null');
    return r && typeof r.base === 'string' && typeof r.code === 'string' && typeof r.playerId === 'string' ? r : null;
  } catch { return null; }
}

/** Le serveur de ce téléphone (chargé à la demande : plugin natif). */
const phoneBridge = () => import('./salleHostBridge.js');

const POLL_MS = 2000;

/**
 * Hook React : la salle rejointe/hébergée. `org` = contrôleur (org.matches pour
 * la clôture), `notify` = showNotification.
 * room = { base, code, playerId, name, salle (snapshot), qr?, phone? } | null
 * La salle est retenue sur l'appareil : elle est reprise au retour sur la page,
 * même après un arrêt de l'appli (le téléphone hôte relance alors son serveur).
 */
export function useSalle(org, notify) {
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const roomRef = useRef(null);
  const timer = useRef(null);
  const recordedRef = useRef(''); // code de la salle déjà enregistrée dans Matchs
  roomRef.current = room;
  const pollRef = useRef(null);

  useEffect(() => { if (room) saveRoom(room); }, [room]);

  const stop = useCallback(() => { if (timer.current) clearInterval(timer.current); timer.current = null; }, []);
  useEffect(() => stop, [stop]);

  /** Oublie la salle : écran, sondage et mémoire de l'appareil. */
  const forget = useCallback(() => {
    stop();
    roomRef.current = null;
    saveRoom(null);
    setRoom(null);
  }, [stop]);

  /** À la clôture : enregistre mes matchs de la salle dans Matchs (une seule fois). */
  const recordIfDone = useCallback((snap) => {
    if (!snap || snap.status !== 'done' || !roomRef.current) return;
    if (recordedRef.current === snap.code) return;
    recordedRef.current = snap.code;
    saveSoiree(soireeFromSalle(snap, roomRef.current.playerId));
    const mine = salleMatchesFor(snap, roomRef.current.playerId, roomRef.current.mine);
    let n = 0;
    for (const m of mine) {
      if (org?.matches?.byId?.has(m.id)) continue; // déjà enregistré
      org?.matches?.save(m);
      n++;
    }
    if (n > 0) notify?.(t('cercle.matchs_de_la_salle_enregistres_dans', { n }), 'success');
  }, [org, notify]);

  const poll = useCallback(async () => {
    const r = roomRef.current;
    if (!r) return;
    try {
      const j = await callSalle(r.base, 'etat', { code: r.code, joueur: r.playerId }, 'GET');
      if (!j?.salle || roomRef.current?.code !== r.code) return;
      setRoom(prev => (prev && prev.code === r.code ? { ...prev, salle: j.salle } : prev));
      recordIfDone(j.salle);
    } catch (e) {
      // 404 : la salle n'existe plus chez l'hôte. Sinon, réseau coupé : on réessaie.
      if (e.status !== 404 || roomRef.current?.code !== r.code) return;
      forget();
      if (r.phone) phoneBridge().then(b => b.stopPhoneHost()).catch(() => {});
      notify?.(t('cercle.la_salle_n_existe_plus'), 'error');
    }
  }, [recordIfDone, forget, notify]);
  pollRef.current = poll;

  const startPolling = useCallback(() => {
    stop();
    timer.current = setInterval(() => pollRef.current(), POLL_MS);
  }, [stop]);

  // Reprise de la salle retenue (retour sur la page, ou appli relancée).
  useEffect(() => {
    const saved = loadRoom();
    if (!saved) return undefined;
    let alive = true;
    (async () => {
      let next = saved;
      if (saved.phone) {
        try {
          const bridge = await phoneBridge();
          const info = await bridge.startPhoneHost();
          // L'adresse Wi-Fi a pu changer : nouveau QR.
          next = { ...saved, base: bridge.phoneHostBase(), qr: salleQrPayload({ code: saved.code, host: info.host, port: info.port }) };
        } catch (e) {
          if (alive) setErr(t('cercle.serveur_du_telephone_impossible', { m: String(e?.message || e) }));
          return;
        }
      }
      if (!alive || roomRef.current) return;
      roomRef.current = next;
      recordedRef.current = '';
      setRoom(next);
      startPolling();
      pollRef.current();
    })();
    return () => { alive = false; };
  }, [startPolling]);

  const wrap = useCallback(async (fn) => {
    setBusy(true); setErr(null);
    try { return await fn(); } catch (e) { setErr(e.message || String(e)); return null; } finally { setBusy(false); }
  }, []);

  /** PC : héberge une salle (le serveur local tourne déjà). */
  // baseOverride : le serveur du téléphone hôte (salleHostBridge.phoneHostBase), sinon le PC.
  const heberger = useCallback((name, baseOverride) => wrap(async () => {
    const playerId = salleIdOf();
    const base = baseOverride || (typeof window !== 'undefined' && window.location?.origin) || 'http://127.0.0.1:47321';
    const j = await callSalle(base, 'creer', { hostId: playerId, name, hostName: readPlayerName() });
    const next = { base, phone: !!baseOverride, code: j.code, playerId, name: readPlayerName() || name || t('cercle.hote'), salle: j.salle, qr: salleQrPayload({ code: j.code, host: j.host, port: j.port }) };
    recordedRef.current = '';
    setRoom(next);
    startPolling();
    return next;
  }), [wrap, startPolling]);

  /** Rejoindre une salle du Wi-Fi (QR scanné ou code saisi). */
  const rejoindre = useCallback((qr, name) => wrap(async () => {
    const base = salleBase(qr);
    const playerId = salleIdOf();
    const j = await callSalle(base, 'rejoindre', { code: qr.code, id: playerId, name: name || readPlayerName() || t('decks.joueur') });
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
    forget();
  }), [wrap, forget]);

  /** Mon deck et les Légendes adverses : gardés sur cet appareil, ajoutés à mes matchs à la clôture. */
  const setMine = useCallback((patch) => {
    if (roomRef.current) roomRef.current = { ...roomRef.current, mine: { ...roomRef.current.mine, ...patch } };
    setRoom(prev => (prev ? { ...prev, mine: { ...prev.mine, ...patch } } : prev));
  }, []);

  return {
    room, busy, err, setMine,
    heberger, rejoindre, quitter,
    demarrer: () => post('demarrer', {}),
    resultat: (match, score) => post('resultat', { by: roomRef.current?.playerId, match, score }),
    confirmer: (match, ok) => post('confirmer', { by: roomRef.current?.playerId, match, ok }),
    appeler: () => post('appel', { by: roomRef.current?.playerId }),
    finAppel: (match) => post('appel-fin', { by: roomRef.current?.playerId, match }),
    ronde: () => post('ronde', {}),
    terminer: () => post('terminer', {}),
    supprimer: () => post('supprimer', {}).then(forget),
    refresh: poll,
  };
}
