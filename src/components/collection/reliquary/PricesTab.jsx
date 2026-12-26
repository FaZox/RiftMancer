import React from 'react';
import ReliquaryPrice from '../ReliquaryPrice.jsx';
import { PurchaseEditor } from '../PurchaseEditor.jsx';
import { GradingEditor } from '../GradingEditor.jsx';

/** « Prix » tab of the Reliquary: paid-price editor, grading editor and the price panel. */
export default function PricesTab({ prices, cardId, cardData, byCard, owned, onUpdateCard, showPaid, setShowPaid, paidAvg, paidDate }) {
  return (
  <>
    {showPaid && owned.length > 0 && onUpdateCard && (
      <div className="mb-4"><PurchaseEditor key={cardId} owned={owned} paid={paidAvg} paidAt={paidDate} onSave={(paid, paidAt) => { owned.forEach(s => onUpdateCard(s, { ...s, paid, paidAt })); setShowPaid(false); }} /></div>
    )}
    {owned.length > 0 && onUpdateCard && <div className="mb-4"><GradingEditor key={cardId} owned={owned} onSave={(s, grade) => onUpdateCard(s, { ...s, grade })} /></div>}
    <ReliquaryPrice prices={prices} cardId={cardId} cardData={cardData} paidAvg={paidAvg} hasOwned={owned.length > 0 && !!onUpdateCard} onEditPaid={() => setShowPaid(s => !s)} threshold={byCard?.get(cardId)?.maxPrice > 0 ? byCard.get(cardId).maxPrice : null} />
  </>
  );
}
