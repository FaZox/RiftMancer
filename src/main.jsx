import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { applyPrefs } from './lib/uiPrefs.js';
import { markTestBuild } from './lib/variant.js';
import './styles/tokens.css';
import './index.css';
import './styles/arena-fields.css';
import './styles/effects.css';
import './styles/reliquary.css';
import './styles/mobile.css';
import './styles/valeur-boites-reglages.css';
import './styles/scanner.css';
import './styles/souhaits.css';
import './styles/touch.css';
import './styles/arena.css';
import './styles/arena-pages.css';
import './styles/arena-pages/arena-pages-1.css';
import './styles/arena-pages/arena-pages-2.css';
import './styles/arena-pages/arena-pages-3.css';
import './styles/arena-pages/arena-pages-4.css';
import './styles/arena-pages/arena-pages-5.css';
import './styles/arena-pages/refonte-nav.css';
import './styles/arena-pages/refonte-meta.css';
import './styles/arena-pages/refonte-matchs.css';
import './styles/arena-pages/refonte-tournois.css';
import './styles/arena-pages/refonte-cercle.css';
import './styles/arena-pages/refonte-codex.css';
import './styles/collection-barre.css';
import './styles/collection-souhaits.css';
import './styles/collection-boites.css';
import './styles/collection-quetes.css';
import './styles/arene-barre.css';
import './styles/arene-qg.css';
import './styles/arene-decks.css';
import './styles/arene-deckpage.css';
import './styles/arene-meta.css';
import './styles/arene-jouer.css';
import './styles/threshold.css';
import './styles/collection-look.css';
import './styles/sealed.css';
import './styles/player-tools.css';
import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/source-sans-3/300.css';
import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/500.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/source-sans-3/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
// Identité Arène (univers Jeux) : titres en capitales italiques
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/700-italic.css';
import { Capacitor } from '@capacitor/core';
import { usePcInterface } from './lib/pcInterface.js';
import { DialogProvider } from './components/common/Dialog.jsx';
import ErrorBoundary from './components/common/ErrorBoundary.jsx';
import { installErrorLog } from './lib/errorLog.js';
import { pauseIdleAnimations } from './lib/idleAnimations.js';

// ONNX Runtime (the detector's engine) is loaded by yoloDetector.js, which
// picks the build it needs (WebGPU or plain WASM).

// Two interfaces on the same data: the PC one (PC app, or a browser on a
// computer screen) and the Android one (phone, or a narrow browser window).
// Only the interface in use is downloaded / parsed.
const Root = lazy(() => (usePcInterface ? import('./desktop/DesktopApp.jsx') : import('./App.jsx')));
installErrorLog(); // lot 5: the last errors, for the diagnostic report
applyPrefs(); // card animations on / off
markTestBuild(); // « TEST » badge in the test apps
pauseIdleAnimations(); // nothing loops off screen or in a hidden window

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary where="appli">
      <DialogProvider>
        <Suspense fallback={<div className="h-[100dvh] bg-rift-900" />}>
          <Root />
        </Suspense>
      </DialogProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

// Offline cache (PWA) — only for the browser version. The Android and PC
// apps already ship their files and must not keep a stale cached copy.
if (!window.riftboundDesktop && !Capacitor.isNativePlatform()) {
  // loaded here only: the PC and Android apps never need it
  import('virtual:pwa-register').then(({ registerSW }) => {
    const updateSW = registerSW({
      onNeedRefresh() {
        updateSW(true);
      },
      onOfflineReady() {
        console.log('App ready (offline)');
      },
      immediate: true
    });
  });
}
