// @ts-check
/**
 * Endless CSS animations are paused while nobody can see them: hidden window
 * (data-rb-hidden on <html>) or scrolled out of view (data-rb-off), rules in
 * src/index.css. A data attribute, because React rewrites `class`.
 *
 * The element watched is the animated one's parent: the animated one may start
 * outside its box (rising dust, sweeping shine) and would never be resumed.
 * A ::before / ::after animation watches its own element.
 */
export function pauseIdleAnimations(doc = globalThis.document, Observer = globalThis.IntersectionObserver) {
  if (!doc?.addEventListener) return;
  const root = doc.documentElement;
  const visibility = () => { root.toggleAttribute('data-rb-hidden', doc.visibilityState === 'hidden'); };
  doc.addEventListener('visibilitychange', visibility);
  visibility();
  if (!Observer) return;
  const io = new Observer((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!target.isConnected) { io.unobserve(target); watched.delete(target); continue; }
      target.toggleAttribute('data-rb-off', !isIntersecting);
    }
  }, { rootMargin: '200px' });
  const watched = new WeakSet();
  doc.addEventListener('animationstart', (/** @type {any} */ e) => {
    const el = e.pseudoElement ? e.target : e.target.parentElement;
    if (!el || watched.has(el)) return;
    const endless = e.target.getAnimations?.({ subtree: true })
      .some((/** @type {any} */ a) => a.animationName === e.animationName && a.effect?.getTiming().iterations === Infinity);
    if (!endless) return;
    watched.add(el);
    io.observe(el);
  }, true);
}
