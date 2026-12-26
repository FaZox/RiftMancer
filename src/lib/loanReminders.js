// @ts-check
/**
 * Rappels « à rendre » des emprunts, sur le téléphone (archive/maquettes/PLAN-bourse-cercle.md § 4) :
 * à chaque changement des prêts (ici ou venu de la synchro), tous les rappels
 * programmés sont remplacés. Toucher la notification ouvre Prêts.
 */
import { Capacitor } from '@capacitor/core';
import { Notify } from './actusNotify.js';
import { loanReminders } from './bourse.js';
import { getMatcher } from './cardMatcher.js';
import { getLocalizedName, displayLanguage } from './cardLocale.js';
import { t } from './i18n.js';

export function syncLoanReminders(org) {
  if (!Capacitor.isNativePlatform()) return;
  const reminders = loanReminders(org.loans.items, {
    personName: (id) => org.people.byId.get(id)?.name || t('valeur.ami'),
    nameOf: (id) => { const c = getMatcher().getCardData(id); return c ? getLocalizedName(c, displayLanguage()) : id; },
    deckName: (id) => org.decks.byId.get(id)?.name || '',
  });
  Notify.sync({ reminders }).catch(() => {}); // permission refusée : la date reste visible dans Prêts
}

export function watchLoanTaps(open) {
  if (!Capacitor.isNativePlatform()) return () => {};
  const handle = Notify.addListener('openLoans', open);
  return () => { Promise.resolve(handle).then(h => h?.remove()).catch(() => {}); };
}
