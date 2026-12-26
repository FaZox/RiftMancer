import React, { useRef, useState } from 'react';
import Dialog, { useDialog } from '../common/Dialog.jsx';
import { t } from '../../lib/i18n.js';
import { deckFormats } from '../../lib/deckRules.js';
import { eventTime } from '../../lib/eventDate.js';
import { tournamentBinding, bindingState } from '../../lib/playerReview.js';

export default function EventDialog({ ev, decks, selected, competition, onClose, onSave }) {
  const [f, setF] = useState(() => {
    const d = Number.isFinite(eventTime(ev?.dateIso)) ? new Date(eventTime(ev.dateIso)) : null;
    return {
      deckId: ev?.deckId && decks.some(d => !d.deleted && d.id === ev.deckId) ? ev.deckId : (ev?.deckId ? '' : selected?.id ?? ''),
      gameFormat: ev?.gameFormat || selected?.format || 'standard',
      name: ev?.name || '',
      date: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '',
      time: d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '20:00',
      place: ev?.place || '',
      participants: ev?.participants || '',
      format: ev?.format || '',
    };
  });
  // « Supprimer » : seulement sur un événement déjà prévu ; onSave(null) l'efface
  const { ask } = useDialog();
  const asking = useRef(false); // Échap ferme la confirmation, pas aussi ce formulaire
  const remove = async () => {
    asking.current = true;
    const yes = await ask({ title: competition ? t('tournois.supprimer_le_tournoi_prevu') : t('tournois.supprimer_la_soiree_prevue'), message: ev.name || '', confirmLabel: t('collection.supprimer'), destructive: true });
    asking.current = false;
    if (yes) onSave(null);
  };
  const set = (patch) => setF(x => ({ ...x, ...patch }));
  const deck = decks.find(d => d.id === f.deckId && !d.deleted);
  const dateIso = `${f.date}T${f.time || '20:00'}`;
  const formats = deckFormats();
  const ok = !!f.name.trim() && Number.isFinite(eventTime(dateIso))
    && (!competition || ((!f.deckId || deck) && formats.some(item => item.id === f.gameFormat)));
  const [update, setUpdate] = useState(false);
  const [tried, setTried] = useState(false); // le rappel n'apparaît qu'après un essai d'enregistrement
  const changed = competition && bindingState(ev, deck) === 'changed';
  const keep = changed && !update;
  const save = () => {
    if (!ok) { setTried(true); return; }
    const binding = keep ? { deckId: ev.deckId, deckVersion: ev.deckVersion, listKey: ev.listKey } : tournamentBinding(deck);
    onSave({ name: f.name.trim(), dateIso, place: f.place.trim(), format: f.format.trim(),
      type: competition ? 'tournament' : 'casual',
      ...(competition ? { ...binding, gameFormat: f.gameFormat } : { participants: f.participants.trim() }) });
  };
  return (
    <Dialog open title={competition ? t('tournois.planifier_un_tournoi') : t('tournois.prevoir_une_soiree')}
      confirmLabel={t('collection.enregistrer')} cancelLabel={t('collection.annuler')}
      onConfirm={save}
      alternativeLabel={ev?.dateIso ? t('collection.supprimer') : undefined} onAlternative={remove}
      onCancel={() => { if (!asking.current) onClose(); }}>
      <div className="play-tool event-fields grid gap-2.5 text-[14px] overflow-y-auto" style={{ maxHeight: '55dvh' }}>
        <label className="grid gap-1"><span>{t('cartes.nom')}</span>
          <input className="input-field" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={competition ? t('tournois.exemple_de_tournoi') : t('tournois.soiree_du_cercle_7')} autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="grid gap-1"><span>{t('decks.date')}</span>
            <input type="date" className="input-field" value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className="grid gap-1"><span>{t('tournois.heure')}</span>
            <input type="time" className="input-field" value={f.time} onChange={(e) => set({ time: e.target.value })} />
          </label>
        </div>
        <label className="grid gap-1"><span>{t('tournois.lieu')}</span>
          <input className="input-field" value={f.place} onChange={(e) => set({ place: e.target.value })} placeholder={competition ? t('tournois.exemple_de_boutique') : t('tournois.chez_hugo')} />
        </label>
        <label className="grid gap-1"><span>{competition ? t('tournois.format_des_rondes') : t('tournois.format')}</span>
          <input className="input-field" value={f.format} onChange={(e) => set({ format: e.target.value })} placeholder={competition ? t('tournois.exemple_de_rondes') : t('tournois.suisse_3_rondes_bo1')} />
        </label>
        {!competition && <label className="grid gap-1"><span>{t('tournois.participants_facultatif')}</span>
          <input className="input-field" value={f.participants} onChange={e => set({ participants: e.target.value })} />
        </label>}
        {competition && <>
          <label className="grid gap-1"><span>{t('tournois.format_de_jeu')}</span>
            <select className="input-field" value={f.gameFormat} onChange={e => set({ gameFormat: e.target.value })}>
              {formats.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1"><span>{t('tournois.deck_de_tournoi')}</span>
            <select className="input-field" value={f.deckId} onChange={e => { setUpdate(false); set({ deckId: e.target.value }); }}>
              <option value="">{t('tournois.choisir_plus_tard')}</option>
              {decks.filter(d => !d.deleted).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          {deck && <p>{deck.name} · {tournamentBinding(deck).deckVersion ? `V${tournamentBinding(deck).deckVersion}` : t('tournois.liste_actuelle_sans_version')}</p>}
          {changed && <label><input type="checkbox" checked={update} onChange={e => setUpdate(e.target.checked)} /> {t('tournois.remplacer_la_liste_preparee_par_cette')}</label>}
        </>}
        {!ok && tried && <p role="alert" className="ev-err">{t('tournois.verifie_le_nom_la_date_et')}</p>}
      </div>
    </Dialog>
  );
}
