import React, { useState } from 'react';
import { Camera } from 'lucide-react';

import { BinderCover } from './BinderObject.jsx';
import RoomDialog from './RoomDialog.jsx';
import { BINDER_COLORS, BINDER_MODELS, binderModel, boxColor } from '../../lib/boxes.js';
import { readBoxPhoto } from '../../lib/boxPhoto.js';
import { t } from '../../lib/i18n.js';

const MODEL_NAME = {
  elastic: () => t('boites.modele_elastic'), zip: () => t('boites.modele_zip'), leather: () => t('boites.modele_leather'), quilted: () => t('boites.modele_quilted'), rings: () => t('boites.modele_rings'), box: () => t('boites.modele_box'),
};
const COLOR_NAME = {
  red: () => t('boites.teinte_red'), blue: () => t('boites.teinte_blue'), green: () => t('boites.teinte_green'), violet: () => t('boites.teinte_violet'), gold: () => t('boites.teinte_gold'), black: () => t('boites.teinte_black'),
};

/** Pochettes par page courantes : [lignes, colonnes]. */
const PAGE_SIZES = [[2, 2], [3, 3], [3, 4]];

/** Nombre entier ≥ 1 (vide ou invalide → null). */
const toCount = (v) => { const n = parseInt(v, 10); return n > 0 ? n : null; };

/**
 * Ajouter ou modifier un classeur / une boîte : modèle, couleur, nom, marque, taille des
 * pages et photo de la vraie couverture, avec l'aperçu en direct à côté.
 * `kind` : type actuel (déduit pour les anciennes boîtes) ; `onSave(champs)`, `onDelete()`.
 */
export default function BoxEditor({ box = null, kind: initialKind = 'binder', onSave, onDelete, onClose }) {
  const [f, setF] = useState(() => ({
    name: box?.name || '', brand: box?.brand || '', kind: initialKind, model: binderModel(box), color: box ? boxColor(box) : 'red',
    pageRows: box?.pageRows ?? null, pageCols: box?.pageCols ?? null, pages: box?.pages ?? null, photo: box?.photo ?? null,
  }));
  const [photoErr, setPhotoErr] = useState(false);
  const set = (patch) => setF(v => ({ ...v, ...patch }));
  const binder = f.kind === 'binder';
  const onPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { setPhotoErr(false); set({ photo: await readBoxPhoto(file) }); } catch { setPhotoErr(true); }
  };
  const save = (e) => {
    e?.preventDefault();
    if (!f.name.trim()) return;
    onSave({
      name: f.name.trim(), brand: f.brand.trim() || null, kind: f.kind, color: f.color, photo: f.photo, model: binder ? f.model : null,
      pageRows: binder ? f.pageRows : null, pageCols: binder ? f.pageCols : null, pages: binder ? f.pages : null,
    });
  };
  const title = box ? t('echanges.modifier_le_rangement') : t('boites.ajouter_un_classeur');

  return (
    <RoomDialog title={title} onClose={onClose}
      aside={<BinderCover key={`${f.kind}${f.model}`} box={f} kind={f.kind} />}
      footer={(
        <>
          {box && <button type="button" className="btn-ghost be-del" onClick={onDelete}>{t('collection.supprimer')}</button>}
          <span className="grow" />
          <button type="button" className="btn-ghost" onClick={onClose}>{t('collection.annuler')}</button>
          <button type="button" className="btn-primary" disabled={!f.name.trim()} onClick={save}>{box ? t('collection.enregistrer') : t('boites.poser_sur_l_etagere')}</button>
        </>
      )}>
      <form className="be" onSubmit={save}>
        <fieldset>
          <legend>{t('boites.quel_genre')}</legend>
          <div className="be-models">
            {[...BINDER_MODELS, 'box'].map(m => {
              const on = m === 'box' ? !binder : binder && f.model === m;
              return (
                <button key={m} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => set(m === 'box' ? { kind: 'box' } : { kind: 'binder', model: m })}>
                  <BinderCover box={{ model: m, color: f.color }} kind={m === 'box' ? 'box' : 'binder'} named={false} />
                  <b>{MODEL_NAME[m]()}</b>
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="be-two">
          <label>{t('cartes.nom')}
            <input className="input-field" value={f.name} maxLength={60} autoFocus={!box} placeholder={t('echanges.ex_classeur_rouge')} onChange={e => set({ name: e.target.value })} />
          </label>
          <label>{t('boites.marque_et_modele')}
            <input className="input-field" value={f.brand} maxLength={60} placeholder={t('boites.facultatif')} onChange={e => set({ brand: e.target.value })} />
          </label>
        </div>
        <fieldset>
          <legend>{t('boites.couleur')}</legend>
          <div className="be-colors">
            {BINDER_COLORS.map(c => (
              <button key={c} type="button" className={`${c} ${f.color === c ? 'on' : ''}`} aria-pressed={f.color === c}
                aria-label={COLOR_NAME[c]()} title={COLOR_NAME[c]()} onClick={() => set({ color: c })}><i /></button>
            ))}
          </div>
        </fieldset>
        {binder && (
          <fieldset>
            <legend>{t('boites.pochettes_par_page')}</legend>
            <div className="be-size">
              {PAGE_SIZES.map(([r, c]) => (
                <button key={`${r}${c}`} type="button" className={f.pageRows === r && f.pageCols === c ? 'on' : ''} aria-pressed={f.pageRows === r && f.pageCols === c}
                  onClick={() => set({ pageRows: r, pageCols: c })}>{r * c}</button>
              ))}
              <label>{t('scanner.lignes')}<input className="input-field" type="number" min="1" max="9" inputMode="numeric" value={f.pageRows ?? ''} onChange={e => set({ pageRows: toCount(e.target.value) })} /></label>
              <label>{t('scanner.colonnes')}<input className="input-field" type="number" min="1" max="9" inputMode="numeric" value={f.pageCols ?? ''} onChange={e => set({ pageCols: toCount(e.target.value) })} /></label>
              <label>{t('boites.nombre_de_pages')}<input className="input-field" type="number" min="1" inputMode="numeric" value={f.pages ?? ''} onChange={e => set({ pages: toCount(e.target.value) })} /></label>
            </div>
          </fieldset>
        )}
        <div className="be-photo">
          <Camera size={22} aria-hidden="true" />
          <p><b>{t('boites.pas_dans_la_liste')}</b>{photoErr ? <em>{t('scanner.image_illisible')}</em> : t('boites.prends_sa_couverture')}</p>
          {f.photo && <button type="button" className="btn-ghost" onClick={() => set({ photo: null })}>{t('collection.retirer')}</button>}
          <label className="btn-secondary">
            {f.photo ? t('boites.changer_la_photo') : t('boites.ajouter_une_photo')}
            <input type="file" accept="image/*" className="sr-only" onChange={onPhoto} />
          </label>
        </div>
        <button type="submit" hidden />
      </form>
    </RoomDialog>
  );
}
