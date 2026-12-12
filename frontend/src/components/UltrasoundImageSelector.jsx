import React, { useState, useEffect } from 'react';
import {
  Plus,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  ScanSearch,
  SlidersHorizontal,
  Loader2,
  ImagePlus,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  LayoutGrid,
  FileText,
  MessageSquarePlus,
  Compass
} from 'lucide-react';
import {
  ORGAOS_PRE_SELECAO,
  obterChipsObservacaoPorOrgao,
  anexarTrechoObservacao
} from './modals/UltrasoundLightboxModal';

export function ordenarImagensPorOrgao(imagens = []) {
  return [...imagens].sort((a, b) => {
    const ia = ORGAOS_PRE_SELECAO.indexOf(a.organ || 'Sem identificação');
    const ib = ORGAOS_PRE_SELECAO.indexOf(b.organ || 'Sem identificação');
    const pa = ia === -1 ? 99 : ia;
    const pb = ib === -1 ? 99 : ib;
    if (pa !== pb) return pa - pb;
    return (a.origIndex || 0) - (b.origIndex || 0);
  });
}

function extrairGradeLayout(layoutConfig) {
  const txt = String(layoutConfig?.gridColumns || '');
  if (txt.includes('12')) return { cols: 3, perPage: 12, label: '3×4' };
  if (txt.includes('6')) return { cols: 2, perPage: 6, label: '2×3' };
  return { cols: 2, perPage: 8, label: '2×4' };
}

export default function UltrasoundImageSelector({
  darkMode,
  images = [],
  autoOrganOrder = true,
  isTriaging = false,
  layoutConfig,
  onToggleSelected,
  onToggleOrganOrder,
  onChangeOrgan,
  onChangeObservation,
  onMoveImage,
  onReorderDrag,
  onSmartClean,
  onToggleSelectAll,
  onAddMoreFiles,
  onClearAll,
  onRetriage,
  onOpenLightbox,
  editingObsId: controlledEditingObsId,
  onChangeEditingObsId,
  resetFilterSignal = 0,
  onStartTour
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'selected' | 'excluded'
  const [thumbSize, setThumbSize] = useState('md'); // 'sm' | 'md' | 'lg'
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [internalEditingObsId, setInternalEditingObsId] = useState(null);

  const editingObsId = onChangeEditingObsId ? controlledEditingObsId : internalEditingObsId;
  const setEditingObsId = onChangeEditingObsId || setInternalEditingObsId;

  useEffect(() => {
    if (resetFilterSignal > 0) {
      setFilter('all');
    }
  }, [resetFilterSignal]);

  if (isTriaging) {
    return (
      <div className="relative z-10 py-10 space-y-4">
        <div className="max-w-lg mx-auto text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-vetaro-accent-soft border border-vetaro-accent/25 text-vetaro-accent text-xs font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Organizando suas capturas...</span>
          </div>
          <p className="text-xs text-vetaro-muted">
            Identificando automaticamente os órgãos e ordenando na sequência padrão do exame.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {[0, 1, 2, 3].map((n) => (
            <div
              key={n}
              className="aspect-[4/3] rounded-xl border border-vetaro-border bg-vetaro-subtle animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  const selectedImgs = images.filter((i) => i.selected);
  const excludedImgs = images.filter((i) => !i.selected);
  const annotatedImgs = images.filter((i) => String(i.observacao || '').trim().length > 0);
  const selectedWithObs = selectedImgs.filter((i) => String(i.observacao || '').trim().length > 0);
  const allSelected = images.length > 0 && selectedImgs.length === images.length;
  const gridCfg = extrairGradeLayout(layoutConfig);
  const pagesCount = selectedImgs.length ? Math.ceil(selectedImgs.length / gridCfg.perPage) : 0;
  const remainder = selectedImgs.length % gridCfg.perPage;

  const visibleImgs = images.filter((img) => {
    if (filter === 'selected') return img.selected;
    if (filter === 'excluded') return !img.selected;
    if (filter === 'annotated') return String(img.observacao || '').trim().length > 0;
    return true;
  });

  const colsMap = {
    sm: 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-5',
    md: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
    lg: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
  };

  return (
    <div
      className="relative z-10 space-y-3.5"
      onDragOver={(e) => {
        if (e.dataTransfer.types?.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          onAddMoreFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Barra de pré-seleção em 2 linhas organizadas */}
      <div data-tour="preselection-toolbar" className="rounded-xl border border-vetaro-border bg-vetaro-subtle divide-y divide-vetaro-border-subtle">
        {/* Linha 1: Filtros de status + Adicionar fotos */}
        <div className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 pb-0.5 sm:pb-0">
            {[
              { id: 'all', label: `Todas (${images.length})`, dot: null },
              { id: 'selected', label: `Selecionadas (${selectedImgs.length})`, dot: 'bg-vetaro-signal' },
              { id: 'annotated', label: `Com obs. (${annotatedImgs.length})`, dot: 'bg-amber-500' },
              { id: 'excluded', label: `Fora (${excludedImgs.length})`, dot: 'bg-vetaro-muted' }
            ].map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs tabular-nums transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    active
                      ? 'font-semibold bg-vetaro-accent text-white dark:text-[#05241D]'
                      : 'font-medium text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-surface'
                  }`}
                >
                  {pill.dot && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        active ? 'bg-current opacity-85' : pill.dot
                      }`}
                    />
                  )}
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          {images.length < 25 && (
            <button
              type="button"
              onClick={() => onAddMoreFiles(null)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-dashed border-vetaro-accent/50 bg-vetaro-surface text-vetaro-accent hover:bg-vetaro-accent-soft inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
              <span>+ Fotos</span>
            </button>
          )}
        </div>

        {/* Linha 2: Organização automática + Ações rápidas */}
        <div className="p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={autoOrganOrder}
              onClick={onToggleOrganOrder}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-2 transition select-none whitespace-nowrap ${
                autoOrganOrder
                  ? 'border-vetaro-accent/35 bg-vetaro-accent-soft text-vetaro-accent'
                  : 'border-vetaro-border bg-vetaro-surface text-vetaro-muted'
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full relative transition-colors flex items-center shrink-0 ${
                  autoOrganOrder ? 'bg-vetaro-accent' : 'bg-vetaro-border'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full shadow-xs transform transition-transform ${
                    autoOrganOrder
                      ? 'bg-white dark:bg-[#05241D] translate-x-3.5'
                      : 'bg-vetaro-surface translate-x-0.5'
                  }`}
                />
              </span>
              <span>Ordenar por órgão</span>
            </button>

            {onRetriage && images.some((i) => !i.organ || i.organ === 'Sem identificação') && (
              <button
                type="button"
                onClick={onRetriage}
                title="Identifica automaticamente os órgãos das capturas"
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-vetaro-accent/35 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <ScanSearch className="w-3.5 h-3.5 shrink-0" />
                <span>Identificar órgãos</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSmartClean}
              title="Desmarca automaticamente fotos borradas ou duplicadas"
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-ink hover:border-vetaro-accent hover:text-vetaro-accent inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-vetaro-accent" />
              <span>Tirar borradas</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {typeof onStartTour === 'function' && (
              <button
                type="button"
                onClick={onStartTour}
                title="Abrir guia interativo da pré-seleção"
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-accent hover:border-vetaro-accent inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>Tour guiado</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSelectAll}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink hover:border-vetaro-muted transition whitespace-nowrap shrink-0"
            >
              {allSelected ? 'Desmarcar todas' : 'Selecionar todas'}
            </button>
          </div>
        </div>
      </div>

      {/* Linha discreta de paginação A4 + densidade + limpar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          {selectedImgs.length === 0 ? (
            <span className="px-2.5 py-1 rounded-md border font-medium flex items-center gap-1.5 bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Selecione ao menos 1 imagem para gerar o laudo</span>
            </span>
          ) : remainder === 0 || remainder % gridCfg.cols === 0 ? (
            <span className="px-2.5 py-1 rounded-md border font-medium flex items-center gap-1.5 bg-vetaro-accent-soft text-vetaro-accent border-vetaro-accent/25 font-mono tabular-nums text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {selectedImgs.length} selecionadas → {pagesCount}{' '}
                {pagesCount === 1 ? 'página A4' : 'páginas A4'} (grade {gridCfg.label} fechada)
              </span>
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-md border font-medium flex items-center gap-1.5 bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30 font-mono tabular-nums text-[11px]">
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>
                {selectedImgs.length} selecionadas → {pagesCount} págs A4 (última linha: +
                {gridCfg.cols - (remainder % gridCfg.cols)} ou -1 p/ alinhar)
              </span>
            </span>
          )}

          {selectedWithObs.length > 0 && (
            <span className="px-2.5 py-1 rounded-md border font-medium flex items-center gap-1.5 bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[11px] tabular-nums">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>
                {selectedWithObs.length}{' '}
                {selectedWithObs.length === 1 ? 'imagem com observação' : 'imagens com observações'}
              </span>
            </span>
          )}

          <span className="text-[11px] text-vetaro-muted">
            {autoOrganOrder
              ? '· Ordem anatômica ativa (arraste p/ manual)'
              : '· Ordem manual ativa'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-medium mr-1 text-vetaro-muted">
              Grade:
            </span>
            {['sm', 'md', 'lg'].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setThumbSize(sz)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-medium transition ${
                  thumbSize === sz
                    ? 'bg-vetaro-accent-soft text-vetaro-accent'
                    : 'text-vetaro-muted hover:text-vetaro-ink'
                }`}
              >
                {sz === 'sm' ? 'P' : sz === 'md' ? 'M' : 'G'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline transition"
          >
            Limpar fotos
          </button>
        </div>
      </div>

      {/* Grade de capturas */}
      {visibleImgs.length === 0 ? (
        <div className="py-12 text-center rounded-xl border border-dashed border-vetaro-border text-vetaro-muted text-xs">
          Nenhuma captura encontrada neste filtro.
        </div>
      ) : (
        <div className={`grid ${colsMap[thumbSize]} gap-3`}>
          {visibleImgs.map((img, idx) => {
            const isSel = Boolean(img.selected);
            const obsAtual = String(img.observacao || '');
            const hasObs = obsAtual.trim().length > 0;
            const isEditingObs = editingObsId === img.id;
            const quickChips = obterChipsObservacaoPorOrgao(img.organ).slice(0, 3);
            const isDragging = draggedId === img.id;
            const isDragOver = dragOverId === img.id && draggedId !== img.id;

            return (
              <div
                key={img.id}
                draggable
                onDragStart={(e) => {
                  setDraggedId(img.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                onDragOver={(e) => {
                  if (draggedId && draggedId !== img.id) {
                    e.preventDefault();
                    setDragOverId(img.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === img.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  if (draggedId && draggedId !== img.id) {
                    e.preventDefault();
                    onReorderDrag(draggedId, img.id);
                    setDraggedId(null);
                    setDragOverId(null);
                  }
                }}
                className={`group relative rounded-xl border bg-vetaro-surface overflow-hidden transition duration-150 select-none flex flex-col ${
                  isSel
                    ? 'border-vetaro-accent ring-1 ring-vetaro-accent/25'
                    : 'border-vetaro-border opacity-60 hover:opacity-95'
                } ${isDragging ? 'opacity-35 scale-95' : ''} ${
                  isDragOver ? 'ring-2 ring-vetaro-accent' : ''
                }`}
              >
                {/* Imagem clicável */}
                <div
                  onClick={() => onToggleSelected(img.id)}
                  className="relative aspect-[4/3] bg-[#080D11] cursor-pointer overflow-hidden"
                >
                  <img
                    src={img.previewUrl}
                    alt={img.name}
                    className={`w-full h-full object-cover transition duration-200 ${
                      isSel ? 'group-hover:scale-[1.02]' : 'grayscale-[55%] brightness-75'
                    }`}
                  />

                  {/* Badges de status / alertas */}
                  {(!isSel || img.quality === 'borrada' || img.quality === 'duplicada' || hasObs) && (
                    <div className="absolute top-2 left-2 flex items-center gap-1.5 flex-wrap max-w-[78%]">
                      {!isSel && (
                        <span className="w-6 h-6 rounded-md bg-[#0D1317]/80 border border-[#94A6B0]/50 flex items-center justify-center text-[#EEF3F2] group-hover:border-[#18C496] transition">
                          <Plus className="w-3.5 h-3.5" />
                        </span>
                      )}

                      {img.quality === 'borrada' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-600/95 text-white text-[10px] font-semibold flex items-center gap-0.5">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          <span>Borrada</span>
                        </span>
                      )}
                      {img.quality === 'duplicada' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-semibold">
                          Duplicada
                        </span>
                      )}
                      {hasObs && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-semibold flex items-center gap-0.5">
                          <FileText className="w-2.5 h-2.5" />
                          <span>Obs.</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Botão ampliar */}
                  <button
                    type="button"
                    data-tour={idx === 0 ? 'card-expand' : undefined}
                    aria-label="Inspecionar em tela cheia"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLightbox(img.id);
                    }}
                    title="Inspecionar em tela cheia"
                    className="absolute top-2 right-2 p-1.5 rounded-md bg-[#0D1317]/80 text-[#EEF3F2] opacity-85 group-hover:opacity-100 hover:bg-vetaro-accent hover:text-white dark:hover:text-[#05241D] transition"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>

                  {/* Medida se detectada */}
                  {img.measure && (
                    <div className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-md bg-[#0D1317]/88 text-amber-300 font-mono tabular-nums text-[10px] font-medium border border-amber-400/25">
                      {img.measure}
                    </div>
                  )}
                </div>

                {/* Rodapé limpo */}
                <div className="p-2 sm:p-2.5 flex items-center justify-between gap-1 sm:gap-2">
                  <div className="min-w-0 flex-1">
                    <select
                      value={img.organ || 'Sem identificação'}
                      onChange={(e) => onChangeOrgan(img.id, e.target.value)}
                      title="Alterar órgão identificado"
                      className="w-full truncate text-[11px] sm:text-xs font-medium rounded-lg px-1.5 sm:px-2 py-1 border border-vetaro-border bg-vetaro-subtle text-vetaro-ink focus:outline-none focus:border-vetaro-accent cursor-pointer"
                    >
                      {ORGAOS_PRE_SELECAO.map((org) => (
                        <option key={org} value={org}>
                          {org}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center shrink-0 gap-0.5 text-vetaro-muted">
                    {onChangeObservation && (
                      <button
                        type="button"
                        data-tour={idx === 0 ? 'card-add-comment' : undefined}
                        aria-label={hasObs ? 'Editar observação clínica' : 'Adicionar observação clínica'}
                        onClick={() => setEditingObsId(isEditingObs ? null : img.id)}
                        title={hasObs ? 'Editar observação para a análise' : 'Adicionar observação para a análise'}
                        className={`p-1 rounded-md border transition ${
                          isEditingObs
                            ? 'bg-vetaro-accent text-white dark:text-[#05241D] border-vetaro-accent'
                            : hasObs
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 hover:bg-amber-500/25'
                            : 'bg-vetaro-subtle text-vetaro-muted border-vetaro-border hover:text-amber-600 dark:hover:text-amber-300 hover:border-amber-500/40'
                        }`}
                      >
                        {hasObs ? (
                          <FileText className="w-3.5 h-3.5" />
                        ) : (
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onMoveImage(img.id, -1)}
                      title="Mover antes"
                      className="p-0.5 sm:p-1 rounded-md hover:bg-vetaro-subtle hover:text-vetaro-ink transition"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveImage(img.id, 1)}
                      title="Mover depois"
                      className="p-0.5 sm:p-1 rounded-md hover:bg-vetaro-subtle hover:text-vetaro-ink transition"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Preview compacto da observação quando o editor inline está fechado */}
                {onChangeObservation && hasObs && !isEditingObs && (
                  <button
                    type="button"
                    onClick={() => setEditingObsId(img.id)}
                    title="Clique para editar observação"
                    className="mx-2 mb-2 px-2 py-1.5 rounded-lg border text-left transition flex items-start gap-1.5 bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/15 text-amber-900 dark:text-amber-200"
                  >
                    <FileText className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span className="text-[11px] line-clamp-2 leading-snug">{obsAtual}</span>
                  </button>
                )}

                {/* Editor inline rápido no card */}
                {onChangeObservation && isEditingObs && (
                  <div data-tour="card-inline-obs" className="mx-2 mb-2.5 p-2.5 rounded-lg border border-vetaro-accent/40 bg-vetaro-subtle space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <FileText className="w-3 h-3" />
                        <span>Observação clínica</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingObsId(null)}
                        className="text-[10px] font-medium text-vetaro-muted hover:text-vetaro-ink"
                      >
                        Fechar
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {quickChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => onChangeObservation(img.id, anexarTrechoObservacao(obsAtual, chip))}
                          className="px-1.5 py-0.5 rounded-md border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:border-vetaro-accent hover:text-vetaro-accent text-[10px] font-medium transition"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      maxLength={500}
                      value={obsAtual}
                      onChange={(e) => onChangeObservation(img.id, e.target.value)}
                      placeholder="Ex.: parede espessada e irregular, sedimento ecogênico..."
                      className="w-full rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink placeholder:text-vetaro-muted/70 p-2 text-[11px] focus:outline-none focus:border-vetaro-accent resize-none"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeObservation(img.id, '')}
                        className="text-[10px] font-medium text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        Limpar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingObsId(null)}
                        className="px-2.5 py-1 rounded-md bg-vetaro-accent text-white dark:text-[#05241D] text-[10px] font-semibold hover:bg-vetaro-accent-hover transition"
                      >
                        Concluir
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
