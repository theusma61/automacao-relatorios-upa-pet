import React, { useState } from 'react';
import {
  Plus,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ImagePlus,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  LayoutGrid,
  FileText,
  MessageSquarePlus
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
  onOpenLightbox
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'selected' | 'excluded'
  const [thumbSize, setThumbSize] = useState('md'); // 'sm' | 'md' | 'lg'
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [editingObsId, setEditingObsId] = useState(null);

  if (isTriaging) {
    return (
      <div className="relative z-10 py-10 space-y-4">
        <div className="max-w-lg mx-auto text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00D296]/15 border border-[#00D296]/30 text-[#00D296] text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            <span>Organizando suas capturas...</span>
          </div>
          <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
            Identificando automaticamente os órgãos e ordenando na sequência padrão do exame.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {[0, 1, 2, 3].map((n) => (
            <div
              key={n}
              className={`aspect-[4/3] rounded-xl border animate-pulse ${
                darkMode ? 'bg-[#132330] border-[#1E3545]' : 'bg-slate-200 border-slate-300'
              }`}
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
      {/* Barra de pré-seleção em 2 linhas organizadas (sem corte nos filtros nem botão órfão em nenhum dispositivo) */}
      <div
        className={`rounded-xl border divide-y ${
          darkMode
            ? 'bg-[#0B1620] border-[#1E3545] divide-[#1E3545]/80'
            : 'bg-slate-50/90 border-slate-200 divide-slate-200/80'
        }`}
      >
        {/* Linha 1: Filtros de status + Adicionar fotos */}
        <div className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 pb-0.5 sm:pb-0">
            {[
              { id: 'all', label: `Todas (${images.length})`, dot: null },
              { id: 'selected', label: `Selecionadas (${selectedImgs.length})`, dot: 'bg-[#00D296]' },
              { id: 'annotated', label: `Com obs. (${annotatedImgs.length})`, dot: 'bg-amber-400' },
              { id: 'excluded', label: `Fora (${excludedImgs.length})`, dot: 'bg-slate-400' }
            ].map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    active
                      ? darkMode
                        ? 'font-extrabold bg-[#00D296] text-[#052925]'
                        : 'font-extrabold bg-[#0D5C56] text-white shadow-xs'
                      : darkMode
                      ? 'font-bold text-slate-300 hover:bg-slate-800/60'
                      : 'font-bold text-slate-600 hover:bg-white'
                  }`}
                >
                  {pill.dot && (
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        active && !darkMode ? 'bg-white/90' : pill.dot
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
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border border-dashed inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0 self-start sm:self-auto ${
                darkMode
                  ? 'border-[#00D296]/50 text-[#00D296] hover:bg-[#00D296]/15'
                  : 'border-[#0D5C56]/45 text-[#0D5C56] bg-white hover:bg-[#DDF7F0]/60'
              }`}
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
              className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border inline-flex items-center gap-2 transition select-none whitespace-nowrap ${
                autoOrganOrder
                  ? darkMode
                    ? 'border-[#00D296]/40 bg-[#00D296]/15 text-[#00D296]'
                    : 'border-[#0D5C56]/30 bg-[#DDF7F0] text-[#0D5C56]'
                  : darkMode
                  ? 'border-[#1E3545] bg-[#132330] text-slate-300'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full relative transition-colors flex items-center shrink-0 ${
                  autoOrganOrder
                    ? darkMode
                      ? 'bg-[#00D296]'
                      : 'bg-[#0D5C56]'
                    : 'bg-slate-400 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full shadow transform transition-transform ${
                    autoOrganOrder
                      ? darkMode
                        ? 'bg-[#052925] translate-x-3.5'
                        : 'bg-white translate-x-3.5'
                      : 'bg-white translate-x-0.5'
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
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                  darkMode
                    ? 'border-[#00D296]/40 bg-[#00D296]/15 text-[#00D296] hover:bg-[#00D296]/25'
                    : 'border-[#0D5C56]/30 bg-[#DDF7F0] text-[#0D5C56] hover:bg-[#c8f2e6]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Identificar órgãos</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSmartClean}
              title="Desmarca automaticamente fotos borradas ou duplicadas"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                darkMode
                  ? 'border-[#1E3545] bg-[#132330] text-slate-200 hover:border-[#00D296]/50 hover:text-[#00D296]'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-[#0D5C56] hover:text-[#0D5C56]'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 shrink-0 ${darkMode ? 'text-[#00D296]' : 'text-[#0D5C56]'}`} />
              <span>Tirar borradas</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleSelectAll}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition whitespace-nowrap shrink-0 ${
              darkMode
                ? 'border-[#1E3545] bg-[#132330] text-slate-300 hover:text-white hover:border-slate-500'
                : 'border-slate-300 bg-white text-slate-700 hover:text-slate-900 hover:border-slate-400'
            }`}
          >
            {allSelected ? 'Desmarcar todas' : 'Selecionar todas'}
          </button>
        </div>
      </div>

      {/* Linha discreta de paginação A4 + densidade + limpar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          {selectedImgs.length === 0 ? (
            <span
              className={`px-2.5 py-1 rounded-lg border font-bold flex items-center gap-1.5 ${
                darkMode
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Selecione ao menos 1 imagem para gerar o laudo</span>
            </span>
          ) : remainder === 0 || remainder % gridCfg.cols === 0 ? (
            <span
              className={`px-2.5 py-1 rounded-lg border font-bold flex items-center gap-1.5 ${
                darkMode
                  ? 'bg-[#00D296]/15 text-[#00D296] border-[#00D296]/30'
                  : 'bg-[#DDF7F0] text-[#0D5C56] border-[#0D5C56]/25'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {selectedImgs.length} selecionadas → {pagesCount}{' '}
                {pagesCount === 1 ? 'página A4' : 'páginas A4'} (grade {gridCfg.label} fechada)
              </span>
            </span>
          ) : (
            <span
              className={`px-2.5 py-1 rounded-lg border font-bold flex items-center gap-1.5 ${
                darkMode
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>
                {selectedImgs.length} selecionadas → {pagesCount} págs A4 (última linha incompleta: +
                {gridCfg.cols - (remainder % gridCfg.cols)} ou -1 para alinhar)
              </span>
            </span>
          )}

          {selectedWithObs.length > 0 && (
            <span
              className={`px-2.5 py-1 rounded-lg border font-bold flex items-center gap-1.5 ${
                darkMode
                  ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>
                {selectedWithObs.length}{' '}
                {selectedWithObs.length === 1 ? 'imagem com observação' : 'imagens com observações'} para a IA
              </span>
            </span>
          )}

          <span className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            {autoOrganOrder
              ? '• Ordem anatômica ativa (arraste p/ manual)'
              : '• Ordem manual ativa'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <span className={`text-[11px] font-semibold mr-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Grade:
            </span>
            {['sm', 'md', 'lg'].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setThumbSize(sz)}
                className={`px-2 py-0.5 rounded text-[11px] font-extrabold transition ${
                  thumbSize === sz
                    ? darkMode
                      ? 'bg-[#00D296]/20 text-[#00D296]'
                      : 'bg-[#DDF7F0] text-[#0D5C56]'
                    : darkMode
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {sz === 'sm' ? 'P' : sz === 'md' ? 'M' : 'G'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-bold text-rose-500 hover:text-rose-400 hover:underline transition"
          >
            Limpar fotos
          </button>
        </div>
      </div>

      {/* Grade de capturas */}
      {visibleImgs.length === 0 ? (
        <div className="py-12 text-center rounded-xl border border-dashed border-[#1E3545] text-slate-400 text-xs">
          Nenhuma captura encontrada neste filtro.
        </div>
      ) : (
        <div className={`grid ${colsMap[thumbSize]} gap-3`}>
          {visibleImgs.map((img) => {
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
                className={`group relative rounded-xl border overflow-hidden transition duration-150 select-none flex flex-col ${
                  darkMode ? 'bg-[#0B1620]' : 'bg-white'
                } ${
                  isSel
                    ? 'border-[#00D296] ring-1 ring-[#00D296]/35 shadow-md shadow-[#00D296]/5'
                    : darkMode
                    ? 'border-[#1E3545] opacity-55 hover:opacity-90'
                    : 'border-slate-200 opacity-60 hover:opacity-95'
                } ${isDragging ? 'opacity-35 scale-95' : ''} ${
                  isDragOver ? 'ring-2 ring-[#00D296] shadow-lg' : ''
                }`}
              >
                {/* Imagem clicável */}
                <div
                  onClick={() => onToggleSelected(img.id)}
                  className="relative aspect-[4/3] bg-black cursor-pointer overflow-hidden"
                >
                  <img
                    src={img.previewUrl}
                    alt={img.name}
                    className={`w-full h-full object-cover transition duration-200 ${
                      isSel ? 'group-hover:scale-[1.03]' : 'grayscale-[55%] brightness-75'
                    }`}
                  />

                  {/* Badges de status / alertas (quando selecionada, apenas borda verde sem #numero) */}
                  {(!isSel || img.quality === 'borrada' || img.quality === 'duplicada' || hasObs) && (
                    <div className="absolute top-2 left-2 flex items-center gap-1.5 flex-wrap max-w-[78%]">
                      {!isSel && (
                        <span className="w-6 h-6 rounded-lg bg-black/70 border border-slate-400/60 flex items-center justify-center text-slate-300 group-hover:border-[#00D296] transition">
                          <Plus className="w-3.5 h-3.5" />
                        </span>
                      )}

                      {img.quality === 'borrada' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-500/90 text-white text-[9px] font-extrabold flex items-center gap-0.5 shadow">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          <span>Borrada</span>
                        </span>
                      )}
                      {img.quality === 'duplicada' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[9px] font-extrabold shadow">
                          Duplicada
                        </span>
                      )}
                      {hasObs && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[9px] font-black flex items-center gap-0.5 shadow">
                          <FileText className="w-2.5 h-2.5" />
                          <span>Obs. IA</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Botão ampliar */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLightbox(img.id);
                    }}
                    title="Inspecionar em tela cheia"
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-white opacity-85 group-hover:opacity-100 hover:bg-[#00D296] hover:text-[#052925] transition shadow"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>

                  {/* Medida se detectada */}
                  {img.measure && (
                    <div className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/80 text-amber-300 font-mono text-[10px] font-bold border border-amber-400/25">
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
                      className={`w-full truncate text-[11px] sm:text-xs font-extrabold rounded-lg px-1.5 sm:px-2 py-1 border focus:outline-none focus:border-[#00D296] cursor-pointer ${
                        darkMode
                          ? 'bg-[#122230] border-[#1E3545] text-slate-100'
                          : 'bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      {ORGAOS_PRE_SELECAO.map((org) => (
                        <option key={org} value={org}>
                          {org}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center shrink-0 gap-0.5 text-slate-400">
                    {onChangeObservation && (
                      <button
                        type="button"
                        onClick={() => setEditingObsId(isEditingObs ? null : img.id)}
                        title={hasObs ? 'Editar observação para a IA' : 'Adicionar observação para a IA'}
                        className={`p-1 rounded-lg border transition ${
                          isEditingObs
                            ? 'bg-[#00D296] text-[#052925] border-[#00D296]'
                            : hasObs
                            ? 'bg-amber-400/15 text-amber-300 border-amber-400/40 hover:bg-amber-400/25'
                            : darkMode
                            ? 'bg-[#122230] text-slate-400 border-[#1E3545] hover:text-amber-300 hover:border-amber-400/40'
                            : 'bg-slate-100 text-slate-500 border-slate-300 hover:text-amber-600 hover:border-amber-400'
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
                      className="p-0.5 sm:p-1 rounded hover:bg-slate-700/50 hover:text-white transition"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveImage(img.id, 1)}
                      title="Mover depois"
                      className="p-0.5 sm:p-1 rounded hover:bg-slate-700/50 hover:text-white transition"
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
                    className={`mx-2 mb-2 px-2 py-1.5 rounded-lg border text-left transition flex items-start gap-1.5 ${
                      darkMode
                        ? 'bg-amber-400/10 border-amber-400/25 hover:bg-amber-400/15 text-amber-100/95'
                        : 'bg-amber-50 border-amber-300 hover:bg-amber-100/80 text-amber-950'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                    <span className="text-[11px] line-clamp-2 leading-snug">{obsAtual}</span>
                  </button>
                )}

                {/* Editor inline rápido no card */}
                {onChangeObservation && isEditingObs && (
                  <div
                    className={`mx-2 mb-2.5 p-2.5 rounded-xl border space-y-2 ${
                      darkMode
                        ? 'bg-[#09121A] border-[#00D296]/40'
                        : 'bg-slate-50 border-[#0D5C56]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-400 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>Observação para a IA</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingObsId(null)}
                        className="text-[10px] font-bold text-slate-400 hover:text-white"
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
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold transition ${
                            darkMode
                              ? 'bg-[#122230] border-[#1E3545] text-slate-300 hover:border-[#00D296]/60 hover:text-[#00D296]'
                              : 'bg-white border-slate-300 text-slate-700 hover:border-[#0D5C56] hover:text-[#0D5C56]'
                          }`}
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
                      className={`w-full rounded-lg border p-2 text-[11px] focus:outline-none focus:border-[#00D296] resize-none ${
                        darkMode
                          ? 'bg-[#0B1620] border-[#1E3545] text-slate-100 placeholder:text-slate-500'
                          : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400'
                      }`}
                    />

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeObservation(img.id, '')}
                        className="text-[10px] font-bold text-rose-400 hover:text-rose-300"
                      >
                        Limpar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingObsId(null)}
                        className="px-2.5 py-1 rounded-lg bg-[#00D296] text-[#052925] text-[10px] font-black hover:brightness-110 transition"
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
