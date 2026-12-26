/**
 * Screen of the scanner's photo mode (split out of ScanTab.jsx, lot 11.5):
 * the photo with the cards found, their identification, and the bulk actions.
 * State and handlers: usePhotoScan.js.
 */
import React from 'react';
import { Loader2, RotateCcw, ScanLine, Download, Plus, CheckSquare, Square } from 'lucide-react';
import ImageDropZone from '../identify/ImageDropZone.jsx';
import DetectionCanvas, { DETECTION_COLORS } from '../identify/DetectionCanvas.jsx';

import CardDetailPanel from '../identify/CardDetailPanel.jsx';
import { t } from '../../lib/i18n.js';

export default function PhotoScanView({ photo, header: scanHeader, language }) {
  const {
    uploadedImage,
    fileName,
    detections,
    isProcessing,
    selectedDetection,
    setSelectedDetection,
    checkedIndices,
    mobileDetectionRefs,
    desktopDetectionRefs,
    handleImageSelected,
    runDetection,
    handleReset,
    handleAddToExport,
    toggleCheck,
    toggleSelectAll,
    addCheckedToExport,
    exportCheckedCSV,
    handleMatchChange,
    handleCornersChange,
    matchedCount,
    allChecked,
  } = photo;

  const bulkActionsBar = matchedCount > 0 && (
    <div className="flex items-center gap-2">
      <button onClick={toggleSelectAll} className="btn-ghost text-xs py-1.5 px-2.5 rounded-xl">
        {allChecked ? <CheckSquare className="w-3.5 h-3.5 text-gold-400" /> : <Square className="w-3.5 h-3.5" />}
        {allChecked ? t('scanner.tout_deselectionner') : t('scanner.tout_selectionner')}
      </button>
      <div className="flex-1" />
      {checkedIndices.size > 0 && (
        <>
          <button onClick={addCheckedToExport} className="btn-primary text-xs py-1.5 px-3 rounded-xl">
            <Plus className="w-3.5 h-3.5" />
            {t('scanner.ajouter')}{checkedIndices.size})
          </button>
          <button onClick={exportCheckedCSV} className="btn-secondary text-xs py-1.5 px-3 rounded-xl">
            <Download className="w-3.5 h-3.5" />
            {t('scanner.csv')}
          </button>
        </>
      )}
    </div>
  );

  const renderDetectionCards = (refsArray) => (
    <div className="space-y-2">
      {detections.map((det, idx) => {
        const color = DETECTION_COLORS[idx % DETECTION_COLORS.length];
        return (
          <div key={idx} ref={el => { if (refsArray) refsArray.current[idx] = el; }}>
            <CardDetailPanel
              detection={det}
              index={idx}
              onAddToScanner={handleAddToExport}
              language={language}
              isChecked={checkedIndices.has(idx)}
              onToggleCheck={() => toggleCheck(idx)}
              onMatchChange={handleMatchChange}
              color={color}
              isSelected={selectedDetection === idx}
              onSelect={() => setSelectedDetection(selectedDetection === idx ? null : idx)}
            />
          </div>
        );
      })}
    </div>
  );

  // --- Mode switcher ---

  const desktopResultsContent = detections.length > 0 ? (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-rift-100">{t('scanner.resultats')}{detections.length})</h2>
        <button onClick={() => runDetection(uploadedImage)} disabled={isProcessing} className="btn-ghost text-xs py-1 px-2 rounded-lg">
          <RotateCcw className="w-3 h-3" />
          {t('scanner.relancer')}
        </button>
      </div>
      {bulkActionsBar}
      {renderDetectionCards(desktopDetectionRefs)}
    </div>
  ) : (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center py-12">
        <p className="text-sm text-rift-400">{t('scanner.aucun_resultat_pour_l_instant')}</p>
        <p className="text-xs text-rift-500 mt-1">{t('scanner.importez_une_image_pour_detecter_des')}</p>
      </div>
    </div>
  );

  return (
    <div key="upload" className="flex-1 min-h-0 flex flex-col">
    {scanHeader}
    <div className="flex-1 relative overflow-hidden lg:flex lg:flex-row">

      {/* Left column: upload + canvas + mobile results */}
      <div className={`h-full overflow-y-auto pb-4 lg:flex-1 lg:min-w-0 ${!uploadedImage ? 'flex flex-col' : ''}`}>
        <div className={`px-4 pt-4 pb-4 lg:px-8 lg:pt-6 space-y-4 ${!uploadedImage ? 'flex-1 flex flex-col' : ''}`}>
          {/* Upload area or canvas */}
          {!uploadedImage ? (
            <div className="flex-1 flex items-center justify-center lg:items-stretch">
              <ImageDropZone onImageSelected={handleImageSelected} isProcessing={isProcessing} />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <ScanLine className="w-4 h-4 text-gold-400 flex-shrink-0" />
                  <span className="text-xs text-rift-300 truncate">{fileName}</span>
                </div>
                <button onClick={handleReset} className="btn-ghost text-xs py-1.5 px-3 rounded-xl flex-shrink-0">
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('scanner.nouvelle')}
                </button>
              </div>

              <DetectionCanvas
                image={uploadedImage}
                detections={detections}
                selectedIndex={selectedDetection}
                onSelectDetection={(idx) => setSelectedDetection(idx)}
                onCornersChange={handleCornersChange}
              />

              {isProcessing && (
                <div className="flex items-center justify-center gap-2 py-4">
                  <Loader2 className="w-5 h-5 text-gold-400 animate-spin" />
                  <span className="text-sm text-rift-300">{t('scanner.detection_des_cartes_2')}</span>
                </div>
              )}
            </div>
          )}

          {/* Detection results — mobile only */}
          {detections.length > 0 && (
            <div className="space-y-3 lg:hidden">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-rift-100">{t('scanner.resultats')}{detections.length})</h2>
                <button onClick={() => runDetection(uploadedImage)} disabled={isProcessing} className="btn-ghost text-xs py-1 px-2 rounded-lg">
                  <RotateCcw className="w-3 h-3" />
                  {t('scanner.relancer')}
                </button>
              </div>
              {bulkActionsBar}
              {renderDetectionCards(mobileDetectionRefs)}
            </div>
          )}

          {/* Empty detection state */}
          {uploadedImage && !isProcessing && detections.length === 0 && (
            <div className="text-center py-6">
              <p className="text-sm text-rift-400">{t('scanner.aucune_carte_detectee_dans_cette_image')}</p>
              <p className="text-xs text-rift-500 mt-1">{t('scanner.essayez_avec_une_image_plus_nette')}</p>
            </div>
          )}
        </div>
      </div>

      {/* Desktop results panel */}
      <div className="hidden lg:flex flex-col w-[400px] xl:w-[460px] flex-shrink-0 border-l border-gold-500/20 bg-rift-800/60">
        {desktopResultsContent}
      </div>
    </div>
    </div>
  );
}
