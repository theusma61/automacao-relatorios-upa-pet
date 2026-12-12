import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  PlusCircle,
  ZoomIn,
  Sun,
  Contrast,
  Check,
  FileText,
  EyeOff
} from 'lucide-react';
import VoiceDictationButton from '../VoiceDictationButton';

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

export const CHIPS_OBSERVACAO_POR_ORGAO = {
  'Bexiga': [
    'Espessamento parietal',
    'Irregularidade de mucosa',
    'Sedimento ecogênico em suspensão',
    'Estrutura hiperecogênica com sombra acústica (litíase)',
    'Baixa repleção'
  ],
  'Fígado': [
    'Hepatomegalia (ultrapassa bordo costal)',
    'Ecogenicidade aumentada',
    'Parênquima heterogêneo',
    'Nódulo focal',
    'Dilatação de vias biliares'
  ],
  'Vesícula Biliar': [
    'Parede espessada',
    'Lama biliar / sedimento',
    'Colelitíase',
    'Ducto colédoco dilatado'
  ],
  'Baço': [
    'Esplenomegalia',
    'Ecotextura heterogênea',
    'Nódulo esplênico',
    'Contornos irregulares'
  ],
  'Rim Esquerdo': [
    'Perda de definição corticomedular',
    'Ecogenicidade cortical aumentada',
    'Pielectasia / dilatação pélvica',
    'Nefrolitíase',
    'Cisto renal'
  ],
  'Rim Direito': [
    'Perda de definição corticomedular',
    'Ecogenicidade cortical aumentada',
    'Pielectasia / dilatação pélvica',
    'Nefrolitíase',
    'Cisto renal'
  ],
  'Estômago': [
    'Parede espessada',
    'Conteúdo gasoso acentuado',
    'Corpo estranho suspeito',
    'Perda de estratificação parietal'
  ],
  'Alças Intestinais': [
    'Espessamento de camada muscular',
    'Perda de estratificação',
    'Corrugamento de alças',
    'Hipomotilidade / íleo'
  ],
  'Adrenal Esquerda': [
    'Adrenomegalia',
    'Nódulo em polo adrenal',
    'Contornos irregulares'
  ],
  'Adrenal Direita': [
    'Adrenomegalia',
    'Nódulo em polo adrenal',
    'Contornos irregulares'
  ],
  'Pâncreas': [
    'Parênquima hipoecoico e aumentado',
    'Reatividade de mesentério adjacente',
    'Ecotextura heterogênea'
  ],
  'Próstata / Útero': [
    'Conteúdo intraluminal anecogênico',
    'Cistos prostáticos',
    'Aumento de volume',
    'Paredes espessadas'
  ],
  default: [
    'Alteração focal',
    'Aumento de ecogenicidade',
    'Espessamento de parede',
    'Presença de líquido livre adjacente'
  ]
};

export function obterChipsObservacaoPorOrgao(organ) {
  return CHIPS_OBSERVACAO_POR_ORGAO[organ] || CHIPS_OBSERVACAO_POR_ORGAO.default;
}

export function anexarTrechoObservacao(textoAtual = '', trecho = '', limite = 500) {
  const base = String(textoAtual || '').trim();
  const add = String(trecho || '').trim();
  if (!add) return base.slice(0, limite);
  if (!base) return add.slice(0, limite);
  if (base.toLowerCase().includes(add.toLowerCase())) return base.slice(0, limite);
  const sep = base.endsWith('.') || base.endsWith(';') || base.endsWith(',') ? ' ' : '; ';
  return `${base}${sep}${add}`.slice(0, limite);
}

export default function UltrasoundLightboxModal({
  images = [],
  activeImageId,
  onClose,
  onSelectActiveId,
  onToggleSelected,
  onChangeOrgan,
  onChangeObservation,
  tourActive = false,
  allowTourShortcutPractice = false
}) {
  const [zoom, setZoom] = useState(100);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [dragDeltaPx, setDragDeltaPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, deltaX: 0 });
  const thumbRefs = useRef({});

  const currentIdx = images.findIndex((img) => img.id === activeImageId);
  const currentImg = currentIdx >= 0 ? images[currentIdx] : null;

  const resetFilters = useCallback(() => {
    setZoom(100);
    setBrightness(100);
    setContrast(100);
  }, []);

  // Auto-centraliza a miniatura ativa na barra inferior (igual Vetaro Studio)
  useEffect(() => {
    if (!activeImageId) return;
    const el = thumbRefs.current[activeImageId];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeImageId]);

  const goToIndex = useCallback(
    (targetIdx) => {
      if (images.length <= 1) return;
      const wrapped = ((targetIdx % images.length) + images.length) % images.length;
      const target = images[wrapped];
      if (!target || target.id === activeImageId) return;
      onSelectActiveId(target.id);
      resetFilters();
    },
    [images, activeImageId, onSelectActiveId, resetFilters]
  );

  const navigateDelta = useCallback(
    (delta) => {
      if (currentIdx < 0 || images.length <= 1) return;
      goToIndex(currentIdx + delta);
    },
    [currentIdx, images.length, goToIndex]
  );

  useEffect(() => {
    if (!currentImg) return undefined;
    const handleKeyDown = (e) => {
      if (tourActive && !allowTourShortcutPractice) return;
      if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        if (!tourActive) onClose();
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
  }, [currentImg, tourActive, allowTourShortcutPractice, onClose, navigateDelta, onToggleSelected]);

  if (!currentImg) return null;

  const selectedImages = images.filter((i) => i.selected);
  const selectedOrder = selectedImages.findIndex((i) => i.id === currentImg.id) + 1;
  const obsAtual = String(currentImg.observacao || '');
  const obsTrim = obsAtual.trim();
  const chipsAtuais = obterChipsObservacaoPorOrgao(currentImg.organ);

  const handlePointerDown = (e) => {
    if (e.target.closest('button') || zoom > 105 || images.length <= 1) return;
    dragRef.current = { active: true, startX: e.clientX, deltaX: 0 };
    setIsDragging(true);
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
    const clamped = Math.max(-width * 0.9, Math.min(width * 0.9, rawDelta));
    dragRef.current.deltaX = clamped;
    setDragDeltaPx(clamped);
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    const deltaX = dragRef.current.deltaX;
    dragRef.current.active = false;
    setIsDragging(false);
    setDragDeltaPx(0);

    const width = viewportRef.current?.clientWidth || 360;
    const threshold = Math.min(72, width * 0.14);
    if (deltaX <= -threshold) {
      navigateDelta(1);
    } else if (deltaX >= threshold) {
      navigateDelta(-1);
    }
  };

  const trackTransform = `translate3d(calc(-${currentIdx * 100}% + ${dragDeltaPx}px), 0, 0)`;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visualização expandida da imagem"
      className="fixed inset-0 z-50 bg-[#080D11] flex flex-col overscroll-contain"
    >
      {/* Cabeçalho — Sala de Exame */}
      <div className="px-3 sm:px-6 py-2.5 sm:py-3 border-b border-[#23313B] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-[#0D1317]">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md font-mono tabular-nums text-[11px] sm:text-xs font-semibold shrink-0 ${
              currentImg.selected
                ? 'bg-[#18C496] text-[#05241D]'
                : 'bg-[#131C22] text-[#94A6B0] border border-[#23313B]'
            }`}
          >
            {currentImg.selected ? `#${selectedOrder}` : 'Fora'}
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-[#EEF3F2] truncate">
              {currentImg.organ} — {currentImg.name}
            </div>
            <div className="text-[10px] sm:text-[11px] font-mono tabular-nums text-[#94A6B0] truncate">
              {currentImg.sizeLabel}
              {currentImg.measure ? ` · Medida: ${currentImg.measure}` : ''}
            </div>
          </div>
        </div>

        <div data-tour="lightbox-header-actions" className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleSelected(currentImg.id)}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap ${
              currentImg.selected
                ? 'bg-[#18C496] text-[#05241D] hover:bg-[#24D6A6]'
                : 'bg-[#131C22] text-[#EEF3F2] border border-[#23313B] hover:border-[#18C496] hover:text-[#18C496]'
            }`}
          >
            {currentImg.selected ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>No Laudo</span>
                <span className="hidden sm:inline opacity-75 font-mono">(Espaço)</span>
              </>
            ) : (
              <>
                <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>Incluir</span>
                <span className="hidden sm:inline opacity-75 font-mono">(Espaço)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Fechar (Esc)"
            className="p-2 rounded-lg bg-[#131C22] border border-[#23313B] text-[#94A6B0] hover:text-[#EEF3F2] hover:border-[#94A6B0] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Corpo principal: Carrossel + Painel lateral de Observação clínica */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Carrossel contínuo com TODAS as imagens montadas */}
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex-1 min-h-0 relative flex flex-col items-center justify-center overflow-hidden py-2 sm:py-3 select-none touch-pan-y cursor-grab active:cursor-grabbing"
        >
          {images.length > 1 && (
            <button
              type="button"
              onClick={() => navigateDelta(-1)}
              className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-20 p-2 sm:p-2.5 rounded-lg bg-[#0D1317]/90 border border-[#23313B] text-[#EEF3F2] hover:border-[#18C496] hover:text-[#18C496] transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <div className="w-full flex-1 min-h-0 overflow-hidden">
            <div
              className="flex w-full h-full will-change-transform"
              style={{
                transform: trackTransform,
                transition: isDragging ? 'none' : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              {images.map((item) => {
                const isCurrent = item.id === currentImg.id;
                return (
                  <div
                    key={item.id}
                    className="w-full h-full shrink-0 flex items-center justify-center px-4 sm:px-14 overflow-auto"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      draggable={false}
                      style={
                        isCurrent
                          ? {
                              transform: `scale(${zoom / 100})`,
                              filter: `brightness(${brightness}%) contrast(${contrast}%)`
                            }
                          : undefined
                      }
                      className={`max-h-full max-w-full w-auto h-full object-contain rounded-xl border transition-transform duration-150 ${
                        isCurrent ? 'border-[#23313B]' : 'border-[#1B262E] opacity-85'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-1.5 flex items-center gap-2 text-[10px] sm:text-[11px] font-mono tabular-nums text-[#94A6B0] z-10 shrink-0">
            <span>
              {currentIdx + 1} / {images.length}
            </span>
            {images.length > 1 && (
              <>
                <span>·</span>
                <span className="font-sans">Arraste para o lado ou use as setas</span>
              </>
            )}
          </div>

          {images.length > 1 && (
            <button
              type="button"
              onClick={() => navigateDelta(1)}
              className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-20 p-2 sm:p-2.5 rounded-lg bg-[#0D1317]/90 border border-[#23313B] text-[#EEF3F2] hover:border-[#18C496] hover:text-[#18C496] transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Painel lateral: Observação clínica */}
        {onChangeObservation && (
          <aside data-tour="lightbox-obs-panel" className="w-full lg:w-[350px] xl:w-[380px] border-t lg:border-t-0 lg:border-l border-[#23313B] bg-[#0D1317] flex flex-col shrink-0 max-h-[38vh] lg:max-h-none overflow-y-auto vetaro-scrollbar">
            <div className="p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-[#EEF3F2] truncate">Observação clínica</h3>
                    <p className="text-[10px] text-[#94A6B0] truncate">Enviada com prioridade máxima no laudo</p>
                  </div>
                </div>
                <VoiceDictationButton
                  darkMode
                  compact
                  label="Ditar"
                  title="Ditar observação clínica para esta imagem"
                  onTranscript={(chunk) => {
                    onChangeObservation(currentImg.id, anexarTrechoObservacao(obsAtual, chunk));
                  }}
                />
              </div>

              {/* Órgão identificado */}
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#94A6B0]">Órgão identificado</label>
                <select
                  value={currentImg.organ || 'Sem identificação'}
                  onChange={(e) => onChangeOrgan(currentImg.id, e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#131C22] border border-[#23313B] text-xs font-medium text-[#EEF3F2] focus:outline-none focus:border-[#18C496]"
                >
                  {ORGAOS_PRE_SELECAO.map((org) => (
                    <option key={org} value={org}>
                      {org}
                    </option>
                  ))}
                </select>
              </div>

              {/* Atalhos clínicos rápidos por órgão */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#94A6B0]">Atalhos clínicos rápidos</span>
                  <span className="text-[10px] text-[#18C496] font-medium truncate">{currentImg.organ}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {chipsAtuais.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => onChangeObservation(currentImg.id, anexarTrechoObservacao(obsAtual, chip))}
                      className="px-2 py-1 rounded-md bg-[#131C22] border border-[#23313B] hover:border-[#18C496]/60 text-[11px] font-medium text-[#CBD5DC] hover:text-[#18C496] transition text-left"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Textarea da observação */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-[#CBD5DC]">Descrição do achado / orientação</label>
                  <span className="text-[10px] text-[#94A6B0] font-mono tabular-nums">{obsAtual.length}/500</span>
                </div>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={obsAtual}
                  onChange={(e) => onChangeObservation(currentImg.id, e.target.value)}
                  placeholder="Ex.: parede espessada e irregular em região cranioventral, sedimento ecogênico em suspensão..."
                  className="w-full rounded-lg bg-[#131C22] border border-[#23313B] focus:border-[#18C496] focus:outline-none p-2.5 text-xs text-[#EEF3F2] placeholder:text-[#94A6B0]/60 resize-none leading-relaxed"
                />
                <div className="flex items-center justify-between">
                  {obsTrim ? (
                    <button
                      type="button"
                      onClick={() => onChangeObservation(currentImg.id, '')}
                      className="text-[11px] font-medium text-rose-400 hover:text-rose-300 transition"
                    >
                      Limpar observação
                    </button>
                  ) : (
                    <span className="text-[10px] text-[#94A6B0]">Opcional</span>
                  )}
                  <span className="text-[10px] text-[#94A6B0]">Salvo automaticamente</span>
                </div>
              </div>

              {/* Mini-preview de interpretação */}
              <div className="rounded-lg border border-[#23313B] bg-[#131C22] p-2.5 space-y-1">
                {!currentImg.selected ? (
                  <div className="text-[11px] font-medium text-[#94A6B0] flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Imagem fora do laudo (não será enviada)</span>
                  </div>
                ) : obsTrim ? (
                  <>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>Contexto clínico ativo</span>
                    </div>
                    <p className="text-[11px] text-[#CBD5DC] leading-relaxed">
                      Esta anotação será vinculada à seção de{' '}
                      <strong className="text-[#18C496]">{String(currentImg.organ || 'órgão').toUpperCase()}</strong>{' '}
                      com prioridade máxima, sem substituir por frase de normalidade.
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] text-[#94A6B0] leading-relaxed">
                    Sem observação manual — esta captura será analisada apenas pela imagem.
                  </p>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Controles + Filmstrip */}
      <div className="px-3 sm:px-6 py-2.5 sm:py-3 border-t border-[#23313B] bg-[#0D1317] space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-0.5">
            <label className="flex items-center gap-1.5 text-[#CBD5DC] font-medium shrink-0">
              <ZoomIn className="w-3.5 h-3.5 text-[#18C496]" />
              <span className="text-[11px]">Zoom</span>
              <input
                type="range"
                min="100"
                max="240"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#18C496]"
              />
              <span className="w-8 font-mono tabular-nums text-[10px] text-[#94A6B0]">{zoom}%</span>
            </label>

            <label className="flex items-center gap-1.5 text-[#CBD5DC] font-medium shrink-0">
              <Sun className="w-3.5 h-3.5 text-[#18C496]" />
              <span className="text-[11px]">Brilho</span>
              <input
                type="range"
                min="60"
                max="160"
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#18C496]"
              />
            </label>

            <label className="flex items-center gap-1.5 text-[#CBD5DC] font-medium shrink-0">
              <Contrast className="w-3.5 h-3.5 text-[#18C496]" />
              <span className="text-[11px]">Contraste</span>
              <input
                type="range"
                min="60"
                max="180"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#18C496]"
              />
            </label>

            <button
              type="button"
              onClick={resetFilters}
              className="text-[11px] font-medium text-[#94A6B0] hover:text-[#18C496] underline shrink-0"
            >
              Resetar
            </button>
          </div>

          {!onChangeObservation && (
            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
              <span className="text-[11px] font-medium text-[#94A6B0] shrink-0">Órgão:</span>
              <select
                value={currentImg.organ || 'Sem identificação'}
                onChange={(e) => onChangeOrgan(currentImg.id, e.target.value)}
                className="flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg bg-[#131C22] border border-[#23313B] text-xs font-medium text-[#EEF3F2] focus:outline-none focus:border-[#18C496]"
              >
                {ORGAOS_PRE_SELECAO.map((org) => (
                  <option key={org} value={org}>
                    {org}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Barra de miniaturas */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-0.5">
          {images.map((item, idx) => {
            const isCurrent = item.id === currentImg.id;
            const hasObs = String(item.observacao || '').trim().length > 0;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  thumbRefs.current[item.id] = el;
                }}
                type="button"
                onClick={() => goToIndex(idx)}
                className={`relative w-20 h-14 sm:w-24 sm:h-16 rounded-lg overflow-hidden border-2 shrink-0 transition ${
                  isCurrent
                    ? 'border-[#18C496] ring-1 ring-[#18C496]/40 z-10'
                    : 'border-[#23313B] hover:border-[#94A6B0]'
                } ${!item.selected && !isCurrent ? 'opacity-45' : ''}`}
              >
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className="w-full h-full object-cover"
                />
                {hasObs && (
                  <span
                    title="Possui observação clínica"
                    className="absolute top-1 left-1 w-4 h-4 rounded-md bg-amber-400 text-slate-950 flex items-center justify-center"
                  >
                    <FileText className="w-2.5 h-2.5 stroke-[2.5]" />
                  </span>
                )}
                {item.selected && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-md bg-[#18C496]/90 text-[#05241D] flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
                <span className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent text-[9px] font-mono tabular-nums font-medium text-white px-1.5 py-0.5 truncate text-left">
                  {idx + 1}. {item.sigla || item.organ}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
