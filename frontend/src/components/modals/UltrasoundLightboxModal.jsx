import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  PlusCircle,
  ZoomIn,
  Sun,
  Contrast
} from 'lucide-react';

export const ORGAOS_PRE_SELECAO = [
  'Fígado',
  'Vesícula Biliar',
  'Baço',
  'Rim Esquerdo',
  'Rim Direito',
  'Bexiga',
  'Estômago',
  'Alças Intestinais',
  'Adrenal Esquerda',
  'Adrenal Direita',
  'Pâncreas',
  'Próstata / Útero',
  'Sem identificação'
];

export default function UltrasoundLightboxModal({
  images = [],
  activeImageId,
  onClose,
  onSelectActiveId,
  onToggleSelected,
  onChangeOrgan
}) {
  const [zoom, setZoom] = useState(100);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [trackOffsetPct, setTrackOffsetPct] = useState(-100);
  const [dragDeltaPx, setDragDeltaPx] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [overridePrevSrc, setOverridePrevSrc] = useState(null);
  const [overrideNextSrc, setOverrideNextSrc] = useState(null);

  const viewportRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, deltaX: 0 });
  const animTimerRef = useRef(null);

  const currentIdx = images.findIndex((img) => img.id === activeImageId);
  const currentImg = currentIdx >= 0 ? images[currentIdx] : null;

  const resetFilters = useCallback(() => {
    setZoom(100);
    setBrightness(100);
    setContrast(100);
  }, []);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  const slideToIndex = useCallback(
    (targetIdx, direction) => {
      if (isAnimating || images.length <= 1 || targetIdx < 0 || targetIdx >= images.length) return;
      const targetImg = images[targetIdx];
      if (!targetImg || targetImg.id === activeImageId) return;

      if (direction > 0) {
        setOverrideNextSrc(targetImg.previewUrl);
      } else {
        setOverridePrevSrc(targetImg.previewUrl);
      }

      setIsAnimating(true);
      setDragDeltaPx(0);
      setTrackOffsetPct(direction > 0 ? -200 : 0);

      if (animTimerRef.current) clearTimeout(animTimerRef.current);
      animTimerRef.current = setTimeout(() => {
        onSelectActiveId(targetImg.id);
        resetFilters();
        setIsAnimating(false);
        setTrackOffsetPct(-100);
        setOverridePrevSrc(null);
        setOverrideNextSrc(null);
      }, 275);
    },
    [isAnimating, images, activeImageId, onSelectActiveId, resetFilters]
  );

  const navigateDelta = useCallback(
    (delta) => {
      if (currentIdx < 0 || images.length <= 1) return;
      const nextIdx = (currentIdx + delta + images.length) % images.length;
      slideToIndex(nextIdx, delta >= 0 ? 1 : -1);
    },
    [currentIdx, images.length, slideToIndex]
  );

  useEffect(() => {
    if (!currentImg) return undefined;
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        navigateDelta(1);
      } else if (e.key === 'ArrowLeft') {
        navigateDelta(-1);
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onToggleSelected(currentImg.id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentImg, onClose, navigateDelta, onToggleSelected]);

  if (!currentImg) return null;

  const selectedImages = images.filter((i) => i.selected);
  const selectedOrder = selectedImages.findIndex((i) => i.id === currentImg.id) + 1;
  const prevImg = images[(currentIdx - 1 + images.length) % images.length];
  const nextImg = images[(currentIdx + 1) % images.length];

  const handlePointerDown = (e) => {
    if (isAnimating || e.target.closest('button') || zoom > 105 || images.length <= 1) return;
    dragRef.current = { active: true, startX: e.clientX, deltaX: 0 };
    if (viewportRef.current?.setPointerCapture) {
      try {
        viewportRef.current.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const width = viewportRef.current?.clientWidth || 360;
    const rawDelta = e.clientX - dragRef.current.startX;
    const clamped = Math.max(-width * 0.95, Math.min(width * 0.95, rawDelta));
    dragRef.current.deltaX = clamped;
    setDragDeltaPx(clamped);
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    const deltaX = dragRef.current.deltaX;
    dragRef.current.active = false;
    const width = viewportRef.current?.clientWidth || 360;
    const threshold = Math.min(72, width * 0.16);
    if (deltaX <= -threshold) {
      navigateDelta(1);
    } else if (deltaX >= threshold) {
      navigateDelta(-1);
    } else {
      setDragDeltaPx(0);
    }
  };

  const trackTransform =
    dragDeltaPx !== 0
      ? `translate3d(calc(-100% + ${dragDeltaPx}px), 0, 0)`
      : `translate3d(${trackOffsetPct}%, 0, 0)`;

  const trackTransition =
    dragRef.current.active
      ? 'none'
      : isAnimating || dragDeltaPx === 0
      ? 'transform 265ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'none';

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex flex-col">
      {/* Cabeçalho */}
      <div className="px-3 sm:px-6 py-2.5 sm:py-3 border-b border-slate-800 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-[#09121A]">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[11px] sm:text-xs font-extrabold shrink-0 ${
              currentImg.selected
                ? 'bg-[#00D296] text-[#052925]'
                : 'bg-slate-800 text-slate-300 border border-slate-600'
            }`}
          >
            {currentImg.selected ? `#${selectedOrder}` : 'Fora'}
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-white truncate">
              {currentImg.organ} — {currentImg.name}
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
              {currentImg.sizeLabel}
              {currentImg.measure ? ` • Medida: ${currentImg.measure}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleSelected(currentImg.id)}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold transition flex items-center gap-1.5 whitespace-nowrap ${
              currentImg.selected
                ? 'bg-[#00D296] text-[#052925] hover:brightness-110'
                : 'bg-slate-800 text-slate-200 border border-slate-600 hover:border-[#00D296] hover:text-[#00D296]'
            }`}
          >
            {currentImg.selected ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>No Laudo</span>
                <span className="hidden sm:inline opacity-75">(Espaço)</span>
              </>
            ) : (
              <>
                <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>Incluir</span>
                <span className="hidden sm:inline opacity-75">(Espaço)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Fechar (Esc)"
            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Trilha contínua de 3 slides com arraste fluido */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="flex-1 relative flex flex-col items-center justify-center overflow-hidden py-3 select-none touch-pan-y cursor-grab active:cursor-grabbing"
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => navigateDelta(-1)}
            className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-20 p-2 sm:p-3 rounded-full bg-[#0F1C26]/90 border border-[#1E3545] text-white hover:border-[#00D296] hover:text-[#00D296] transition shadow-lg"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        )}

        <div className="w-full flex-1 overflow-hidden flex items-center">
          <div
            className="flex w-full h-full items-center will-change-transform"
            style={{
              transform: trackTransform,
              transition: trackTransition
            }}
          >
            {/* Slide 0: Anterior */}
            <div className="w-full h-full shrink-0 flex items-center justify-center px-4 sm:px-14">
              {prevImg && (
                <img
                  src={overridePrevSrc || prevImg.previewUrl}
                  alt={prevImg.name}
                  draggable={false}
                  className="max-h-[54vh] sm:max-h-[62vh] max-w-full rounded-xl border border-slate-700/80 shadow-2xl opacity-90"
                />
              )}
            </div>

            {/* Slide 1: Atual */}
            <div className="w-full h-full shrink-0 flex items-center justify-center px-4 sm:px-14 overflow-auto">
              <img
                src={currentImg.previewUrl}
                alt={currentImg.name}
                draggable={false}
                style={{
                  transform: `scale(${zoom / 100})`,
                  filter: `brightness(${brightness}%) contrast(${contrast}%)`
                }}
                className="max-h-[54vh] sm:max-h-[62vh] max-w-full rounded-xl border border-slate-700 shadow-2xl transition-transform duration-150"
              />
            </div>

            {/* Slide 2: Próxima */}
            <div className="w-full h-full shrink-0 flex items-center justify-center px-4 sm:px-14">
              {nextImg && (
                <img
                  src={overrideNextSrc || nextImg.previewUrl}
                  alt={nextImg.name}
                  draggable={false}
                  className="max-h-[54vh] sm:max-h-[62vh] max-w-full rounded-xl border border-slate-700/80 shadow-2xl opacity-90"
                />
              )}
            </div>
          </div>
        </div>

        <div className="mt-1.5 flex items-center gap-2 text-[10px] sm:text-[11px] text-slate-400 font-semibold z-10">
          <span>
            {currentIdx + 1} / {images.length}
          </span>
          {images.length > 1 && (
            <>
              <span>•</span>
              <span>Arraste para o lado ou use as setas</span>
            </>
          )}
        </div>

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => navigateDelta(1)}
            className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-20 p-2 sm:p-3 rounded-full bg-[#0F1C26]/90 border border-[#1E3545] text-white hover:border-[#00D296] hover:text-[#00D296] transition shadow-lg"
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        )}
      </div>

      {/* Controles + Filmstrip */}
      <div className="px-3 sm:px-6 py-2.5 sm:py-3 border-t border-slate-800 bg-[#09121A] space-y-2.5 sm:space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-0.5">
            <label className="flex items-center gap-1.5 text-slate-300 font-semibold shrink-0">
              <ZoomIn className="w-3.5 h-3.5 text-[#00D296]" />
              <span className="text-[11px]">Zoom</span>
              <input
                type="range"
                min="100"
                max="240"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#00D296]"
              />
              <span className="w-8 text-[10px] text-slate-400">{zoom}%</span>
            </label>

            <label className="flex items-center gap-1.5 text-slate-300 font-semibold shrink-0">
              <Sun className="w-3.5 h-3.5 text-[#00D296]" />
              <span className="text-[11px]">Brilho</span>
              <input
                type="range"
                min="60"
                max="160"
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#00D296]"
              />
            </label>

            <label className="flex items-center gap-1.5 text-slate-300 font-semibold shrink-0">
              <Contrast className="w-3.5 h-3.5 text-[#00D296]" />
              <span className="text-[11px]">Contraste</span>
              <input
                type="range"
                min="60"
                max="180"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#00D296]"
              />
            </label>

            <button
              type="button"
              onClick={resetFilters}
              className="text-[11px] font-bold text-slate-400 hover:text-[#00D296] underline shrink-0"
            >
              Resetar
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <span className="text-[11px] font-bold text-slate-400 shrink-0">Órgão:</span>
            <select
              value={currentImg.organ || 'Sem identificação'}
              onChange={(e) => onChangeOrgan(currentImg.id, e.target.value)}
              className="flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg bg-[#0F1C26] border border-[#1E3545] text-xs font-bold text-white focus:outline-none focus:border-[#00D296]"
            >
              {ORGAOS_PRE_SELECAO.map((org) => (
                <option key={org} value={org}>
                  {org}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Barra de miniaturas */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {images.map((item, idx) => {
            const isCurrent = item.id === currentImg.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (idx === currentIdx) return;
                  slideToIndex(idx, idx > currentIdx ? 1 : -1);
                }}
                className={`relative w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 transition ${
                  item.selected ? 'border-[#00D296]' : 'border-slate-700 opacity-45'
                } ${isCurrent ? 'ring-2 ring-white scale-105 opacity-100' : ''}`}
              >
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] font-bold text-white px-1 truncate">
                  {item.sigla || item.organ}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
