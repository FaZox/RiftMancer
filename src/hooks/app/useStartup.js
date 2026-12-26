/**
 * Start-up of the app (part of useAppController, split in lot 11.5): the card
 * catalogue, the collection, then the background services
 * (sync, weekly checks, automatic backups, prices). Each step is named for the
 * loading screen; a failed step is shown by StartupError (lot 5.2).
 */
import { useState, useEffect } from 'react';
import { logError } from '../../lib/errorLog.js';
import { runWeeklyChecks } from '../../lib/contentNotices.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { loadBanlist } from '../../lib/banlist.js';
import { loadCardTextsFr } from '../../lib/cardLocale.js';
import { loadRulingsFr } from '../../lib/rulingsFr.js';
import { reloadAllViews } from '../../lib/collectionDB.js';
import { initLearning } from '../../lib/learning.js';
import { restartRecognition } from '../../lib/recognition.js';
import { initSync } from '../../lib/syncClient.js';
import { initPrices } from '../../lib/prices.js';
import { initAutoBackup } from '../../lib/localBackup.js';
import { refreshWorld } from '../../lib/worldSources.js';
import { notifyAfterRefresh } from '../../lib/actusNotify.js';
import { initNativeAssets, removeDownloadedModels } from '../../lib/nativeAssets.js';
import { t } from '../../lib/i18n.js';
import { initSymbols } from '../../lib/symbols.js';
import { initSetImages } from '../../lib/setImages.js';

export function useStartup({ loadCollection }) {
  const [isLoading, setIsLoading] = useState(true);
  // Lot 5.2: the start-up step that failed ({ stage: 'detector' | 'catalog' | 'db', error }), shown instead of the app
  const [startupError, setStartupError] = useState(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadStage, setLoadStage] = useState('db');

  useEffect(() => {
    async function init() {
      let stage = 'catalog';
      try {
        // The scanner (detector, AI engine) is not prepared here: ensureScanner()
        // does it when a scan screen opens (recognition.js).
        stage = 'catalog';
        setLoadProgress(0.3);

        // Stage 1: Initialize card matcher (loads card-hashes.json)
        setLoadStage('matcher');
        await initNativeAssets();
        await initSymbols(); // Riftbound's symbols (rarity gems, Might) when the app has them
        await initSetImages(); // booster pictures of the sets (PC « Collection »), when present
        // Preferences v4: models downloaded from the PC by older versions
        removeDownloadedModels().then(gone => { if (gone) console.log('[App] Old downloaded detection models removed'); });
        const matcher = getMatcher();
        await matcher.initialize();
        loadBanlist();
        loadCardTextsFr(); // unofficial French texts of the cards riftboundfr.fr does not cover
        loadRulingsFr();
        // PC: content updated (Réglages → Contenu, lot 4) → new catalog and banned list at once
        window.riftboundDesktop?.content?.onChanged(async () => {
          await matcher.initialize();
          await loadBanlist();
          restartRecognition();
          reloadAllViews();
        });
        initLearning(); // examples learned from the user's corrections
        setLoadProgress(0.85);

        // Stage 2: Load the collection (needs the card catalog for names)
        stage = 'db';
        setLoadStage('collection');
        await loadCollection();
        setLoadProgress(0.95);

        // Phone ↔ PC sync state (manual sync; no-op on the PC app, which is the hub)
        initSync();
        if (window.riftboundDesktop) runWeeklyChecks(); // lot 4.3: at most once a week, nothing installed without a click
        // Jeux pages: world sources (Méta « Monde », Actus) read in the background at startup, at most once every 6 h (cache)
        if (window.riftboundDesktop) refreshWorld().then(notifyAfterRefresh).catch(() => { /* offline: the pages keep the cached layer */ }); // + PC notifications « banlist / règles » (PLAN-actus.md § 6.10)
        initAutoBackup(); // phone: daily backup when something changed (lot 3.1)
        initPrices();

        // Done
        setLoadStage('ready');
        setLoadProgress(1);
        // B.6.13 rule 5: start-up time, to compare before / after on a phone (diagnostic report)
        try { localStorage.setItem('rb.startupMs', JSON.stringify({ ms: Math.round(performance.now()), at: Date.now() })); } catch { /* ignore */ }
        setIsLoading(false); // no wait added: the loading screen handles its own durations (ForgeSplash)
      } catch (error) {
        console.error('[App] Initialization error:', error);
        logError(error, t('reglages.demarrage_2', { stage }));
        setStartupError({ stage, error });
        setIsLoading(false);
      }
    }
    init();
  }, [loadCollection]);

  return { isLoading, setIsLoading, startupError, setStartupError, loadProgress, setLoadProgress, loadStage, setLoadStage };
}
