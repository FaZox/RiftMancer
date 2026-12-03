import React, { useCallback, useEffect, useRef } from 'react';

import { animate, motionOk } from '../../lib/motion.js';

/**
 * Le passage « Volet » entre les deux univers (PLAN-jeux-arene.md § 2.2,
 * maquette archive/maquettes/jeux/passages.html → RUN.volet) : 5 bandes
 * inclinées balaient l'écran aux couleurs de l'univers d'arrivée, son nom
 * apparaît en grand (mix-blend-mode: difference), puis les bandes repartent.
 *
 * Monté une seule fois (DesktopApp.jsx et App.jsx). API impérative :
 *
 *   playVolet({ to: 'jeux' | 'collection', onCovered }) → Promise
 *
 * onCovered() est appelé quand l'écran est entièrement couvert : c'est le
 * moment de changer d'univers (aucun clignotement de l'ancienne page).
 * Sans animation (motionOk() faux) : fondu de 150 ms, onCovered() immédiat.
 * Une seule bascule à la fois : les appels pendant l'animation sont ignorés.
 */

// Couleurs de l'univers d'arrivée ; bandes dans l'ordre [c0, c2, c1, c0, c2]
const VOLET_COLORS = {
  jeux: ['#16e0ff', '#ff2e63', '#07080b'],
  collection: ['#e8c973', '#18263c', '#0a1220'],
};
const VOLET_LABEL = { jeux: 'JEUX', collection: 'COLLECTION' };

let player = null; // enregistré par le composant monté

/** Joue le Volet vers l'univers `to`. Sans composant monté : bascule immédiate. */
export function playVolet({ to, onCovered }) {
  if (player) return player({ to, onCovered });
  try { onCovered?.(); } catch { /* ignore */ }
  return Promise.resolve();
}

export default function UniverseVolet() {
  const boxRef = useRef(null);
  const busyRef = useRef(false);

  const play = useCallback(async ({ to, onCovered }) => {
    if (busyRef.current) return;
    busyRef.current = true;
    const box = boxRef.current;
    try {
      if (!box) { onCovered?.(); return; }
      const c = VOLET_COLORS[to] || VOLET_COLORS.collection;
      const cols = [c[0], c[2], c[1], c[0], c[2]];
      box.innerHTML = '';
      box.style.display = 'block';
      if (!motionOk()) {
        // Fondu de 150 ms (mouvement réduit ou « Animations des cartes » off)
        const veil = document.createElement('i');
        veil.style.cssText = `position:absolute;inset:0;background:${c[0]};opacity:0;transition:opacity 150ms linear`;
        box.appendChild(veil);
        await new Promise((r) => setTimeout(r, 20)); // laisse le style s'appliquer
        veil.style.opacity = '1';
        await new Promise((r) => setTimeout(r, 160));
        onCovered?.();
        veil.style.opacity = '0';
        await new Promise((r) => setTimeout(r, 160));
      } else {
        // Entrée : 5 bandes skewX(-14deg), de translateX(-110%) à 0.
        // Sur téléphone les bandes sont plus larges (160 %) et le nom en 44 px
        // (PLAN-mobile-univers.md § 1, maquette mobile-univers.html .vfx) ; mêmes durées que sur PC.
        const phone = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          && window.matchMedia('(max-width: 1023px)').matches;
        const bandW = phone ? 160 : 150;
        const bandL = phone ? -30 : -25;
        const bands = cols.map((col, i) => {
          const b = document.createElement('i');
          b.style.cssText = `position:absolute;left:${bandL}%;width:${bandW}%;top:${i * 20}%;height:calc(20% + 2px);background:${col}`;
          box.appendChild(b);
          return b;
        });
        const label = document.createElement('i');
        label.textContent = VOLET_LABEL[to] || 'JEUX';
        label.style.cssText = 'position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;' +
          `font:italic 700 ${phone ? 44 : 64}px "Barlow Condensed",Bahnschrift,"Segoe UI",sans-serif;letter-spacing:.08em;` +
          'color:#fff;text-transform:uppercase;mix-blend-mode:difference;opacity:0';
        box.appendChild(label);
        await Promise.all(bands.map((b, i) => animate(b,
          [{ transform: 'skewX(-14deg) translateX(-110%)' }, { transform: 'skewX(-14deg) translateX(0)' }],
          { duration: 340, delay: i * 50, easing: 'cubic-bezier(.75,0,.25,1)', fill: 'forwards' })));
        // L'écran est couvert : l'interface change dessous
        onCovered?.();
        // Le nom de l'univers en grand : apparition 160 ms, disparition 200 ms
        await animate(label,
          [{ opacity: 0, transform: 'translateY(-50%) scale(1.3)' }, { opacity: 1, transform: 'translateY(-50%) scale(1)' }],
          { duration: 160, fill: 'forwards' });
        animate(label, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: 80, fill: 'forwards' });
        // Sortie : les bandes repartent vers la droite
        await Promise.all(bands.map((b, i) => animate(b,
          [{ transform: 'skewX(-14deg) translateX(0)' }, { transform: 'skewX(-14deg) translateX(110%)' }],
          { duration: 340, delay: 120 + i * 50, easing: 'cubic-bezier(.75,0,.25,1)', fill: 'forwards' })));
      }
    } finally {
      if (box) { box.style.display = 'none'; box.innerHTML = ''; }
      busyRef.current = false;
    }
  }, []);

  useEffect(() => {
    player = play;
    return () => { if (player === play) player = null; };
  }, [play]);

  return (
    <div ref={boxRef} aria-hidden="true" data-volet
      style={{ position: 'fixed', inset: 0, zIndex: 200, pointerEvents: 'none', display: 'none', overflow: 'hidden' }} />
  );
}
