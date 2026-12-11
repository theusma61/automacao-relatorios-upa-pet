import React, { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import { ZoomIn, ZoomOut, Maximize2, RefreshCw, AlertCircle, FileText } from 'lucide-react';

// 210mm em CSS px (96 DPI = 793.7px) + 40px de respiro lateral para sombra da folha A4
const PREVIEW_BASE_WIDTH = 834;
const DEFAULT_A4_HEIGHT = 1160;

function sanitizarNoPreview(rootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll('script, iframe, object, embed, base, meta').forEach((el) => el.remove());

  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    const attrs = Array.from(node.attributes || []);
    for (const attr of attrs) {
      const name = attr.name.toLowerCase();
      const val = String(attr.value || '').trim().toLowerCase();
      if (name.startsWith('on') || name === 'contenteditable') {
        node.removeAttribute(attr.name);
      } else if ((name === 'src' || name === 'href' || name === 'xlink:href') && /^(javascript|vbscript):/i.test(val)) {
        node.removeAttribute(attr.name);
      }
    }
    node = walker.nextNode();
  }
}

function escoparCssPreview(rawCss) {
  return String(rawCss || '').replace(
    /(^|[\s,}])(html|body)(?=[\s,{:])(?!-)/gim,
    '$1.vetaro-preview-body'
  );
}

function normalizarTextoComparacao(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .toUpperCase();
}

/**
 * Visualizador A4 em HTML ao vivo via Shadow DOM isolado.
 * - Zero Puppeteer / zero DOCX durante a edição
 * - Zero <iframe srcdoc> (elimina race conditions e erros de sandbox com extensões como AdBlock)
 * - Isolamento total de CSS em relação ao Tailwind/tema da aplicação
 * - Diff incremental por página (não pisca nem recarrega imagens ao digitar)
 * - API imperativa via ref: scrollToPage, scrollToFirstImagePage e highlightOrgan
 */
const LiveA4HtmlPreview = forwardRef(function LiveA4HtmlPreview(
  {
    html = '',
    loading = false,
    error = '',
    onRetry = null,
    darkMode = true,
    title = 'Pré-visualização A4 ao vivo',
    showToolbar = true,
    toolbarRightSlot = null,
    statusLabel = '',
    emptyMessage = 'Carregando pré-visualização A4...'
  },
  ref
) {
  const outerContainerRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const shadowHostRef = useRef(null);
  const shadowRefs = useRef({ root: null, styleEl: null, bodyEl: null });
  const docObserverRef = useRef(null);
  const lastStyleRef = useRef('');
  const highlightTimerRef = useRef(null);

  const [shadowReady, setShadowReady] = useState(false);
  const [containerWidth, setContainerWidth] = useState(0);
  const [docHeight, setDocHeight] = useState(DEFAULT_A4_HEIGHT);
  const [pageCount, setPageCount] = useState(0);
  const [zoomMode, setZoomMode] = useState('fit'); // 'fit' | 'manual'
  const [manualZoom, setManualZoom] = useState(1);

  const fitScale = containerWidth > 0
    ? Math.min(1.12, Math.max(0.32, (containerWidth - 28) / PREVIEW_BASE_WIDTH))
    : 0.72;
  const effectiveScale = zoomMode === 'fit' ? fitScale : manualZoom;
  const effectiveScaleRef = useRef(effectiveScale);
  effectiveScaleRef.current = effectiveScale;

  // Inicializa o Shadow DOM isolado uma única vez
  useEffect(() => {
    const host = shadowHostRef.current;
    if (!host) return undefined;

    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    let styleEl = root.querySelector('style[data-vetaro-preview-style="1"]');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.setAttribute('data-vetaro-preview-style', '1');
      root.appendChild(styleEl);
    }

    let bodyEl = root.querySelector('.vetaro-preview-body');
    if (!bodyEl) {
      bodyEl = document.createElement('div');
      bodyEl.className = 'vetaro-preview-body';
      root.appendChild(bodyEl);
    }

    shadowRefs.current = { root, styleEl, bodyEl };
    setShadowReady(true);

    return () => {
      if (docObserverRef.current) {
        docObserverRef.current.disconnect();
        docObserverRef.current = null;
      }
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Mede a largura do container externo (sem scrollbar) para evitar loop infinito de ResizeObserver
  // quando a barra de rolagem vertical aparece/desaparece no modo zoom "fit"
  useEffect(() => {
    const el = outerContainerRef.current;
    if (!el) return undefined;

    const updateWidth = () => {
      const w = Math.round(el.clientWidth || 0);
      if (w > 0) {
        setContainerWidth((prev) => (Math.abs(prev - w) >= 2 ? w : prev));
      }
    };
    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const remeasureDoc = useCallback(() => {
    const bodyEl = shadowRefs.current.bodyEl;
    if (!bodyEl) return;

    const pages = bodyEl.querySelectorAll('.cloned-page, .page-container, .preview-a4-sheet');
    if (pages.length > 0) {
      let totalPages = pages.length;
      // Para cirurgia (min-height: 297mm), estima páginas extras caso o texto ultrapasse 1 folha
      pages.forEach((p) => {
        if (p.classList.contains('preview-a4-sheet') && !p.classList.contains('preview-a4-anexo')) {
          const h = p.scrollHeight || p.offsetHeight || 0;
          if (h > 1150) {
            totalPages += Math.max(0, Math.ceil(h / 1123) - 1);
          }
        }
      });
      setPageCount(totalPages);
    } else {
      setPageCount(bodyEl.children.length > 0 ? 1 : 0);
    }

    const nextHeight = Math.round(
      Math.max(
        bodyEl.scrollHeight || 0,
        bodyEl.offsetHeight || 0,
        DEFAULT_A4_HEIGHT
      ) + 8
    );
    setDocHeight((prev) => (Math.abs(prev - nextHeight) >= 2 ? nextHeight : prev));
  }, []);

  // API imperativa para sincronizar navegação da coluna esquerda com a folha A4
  useImperativeHandle(ref, () => ({
    scrollToPage(pageNum = 1) {
      const container = scrollContainerRef.current;
      const bodyEl = shadowRefs.current.bodyEl;
      if (!container || !bodyEl) return;
      const pages = Array.from(bodyEl.querySelectorAll('.cloned-page, .page-container, .preview-a4-sheet'));
      const target = pages[Math.max(0, (Number(pageNum) || 1) - 1)];
      if (!target) {
        container.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const scale = effectiveScaleRef.current || 1;
      const topPx = Math.max(0, Math.round((target.offsetTop - 12) * scale));
      container.scrollTo({ top: topPx, behavior: 'smooth' });
    },
    scrollToFirstImagePage() {
      const container = scrollContainerRef.current;
      const bodyEl = shadowRefs.current.bodyEl;
      if (!container || !bodyEl) return;
      const pages = Array.from(bodyEl.querySelectorAll('.cloned-page, .page-container, .preview-a4-sheet'));
      const imgPage = pages.find(
        (p) => p.querySelector('.image-grid, .ultrasound-grid, .anexo-grade') || p.classList.contains('preview-a4-anexo')
      );
      if (!imgPage) return;
      const scale = effectiveScaleRef.current || 1;
      const topPx = Math.max(0, Math.round((imgPage.offsetTop - 12) * scale));
      container.scrollTo({ top: topPx, behavior: 'smooth' });
    },
    highlightOrgan(organName) {
      const container = scrollContainerRef.current;
      const bodyEl = shadowRefs.current.bodyEl;
      if (!container || !bodyEl || !organName) return;

      const alvoNorm = normalizarTextoComparacao(organName);
      if (!alvoNorm) return;

      // Remove destaque anterior
      bodyEl.querySelectorAll('.vetaro-organ-highlight').forEach((el) => {
        el.classList.remove('vetaro-organ-highlight');
      });

      const candidatos = Array.from(
        bodyEl.querySelectorAll('.content p, .organs-content p, .content-body p, .content-body > div, .organs-content > div')
      );
      const encontrado = candidatos.find((el) => {
        const strong = el.querySelector('strong, b, h3, h4');
        const label = normalizarTextoComparacao(strong ? strong.textContent : (el.textContent || '').slice(0, 45));
        return label && (label === alvoNorm || label.startsWith(alvoNorm) || alvoNorm.startsWith(label));
      });
      if (!encontrado) return;

      encontrado.classList.add('vetaro-organ-highlight');
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
        encontrado.classList.remove('vetaro-organ-highlight');
      }, 1500);

      // Rola suavemente apenas se o parágrafo estiver fora da área visível
      const rectEl = encontrado.getBoundingClientRect();
      const rectContainer = container.getBoundingClientRect();
      const foraCima = rectEl.top < rectContainer.top + 16;
      const foraBaixo = rectEl.bottom > rectContainer.bottom - 16;
      if (foraCima || foraBaixo) {
        const delta = rectEl.top - rectContainer.top - rectContainer.height * 0.25;
        container.scrollTo({
          top: Math.max(0, container.scrollTop + delta),
          behavior: 'smooth'
        });
      }
    }
  }), []);

  // Aplica o novo HTML no Shadow DOM com diff incremental por página
  useEffect(() => {
    if (!shadowReady || !html) return undefined;
    const { styleEl, bodyEl } = shadowRefs.current;
    if (!styleEl || !bodyEl) return undefined;

    try {
      const parser = new DOMParser();
      const parsed = parser.parseFromString(html, 'text/html');
      sanitizarNoPreview(parsed.body);

      const rawCss = Array.from(parsed.querySelectorAll('style'))
        .map((s) => s.textContent || '')
        .join('\n');

      const scopedCss = `
        :host {
          display: block;
          box-sizing: border-box;
          color: #111;
          font-family: Calibri, sans-serif;
          font-size: 11pt;
          font-weight: normal;
          font-style: normal;
          line-height: 1.4;
          letter-spacing: normal;
          text-align: left;
        }
        .vetaro-preview-body {
          width: 100% !important;
          margin: 0 !important;
          background: transparent !important;
          box-sizing: border-box;
        }
        @keyframes vetaroOrganPulse {
          0% { background-color: rgba(0, 210, 150, 0.28); box-shadow: -3px 0 0 0 #00D296; }
          75% { background-color: rgba(0, 210, 150, 0.14); box-shadow: -3px 0 0 0 #00D296; }
          100% { background-color: transparent; box-shadow: none; }
        }
        .vetaro-organ-highlight {
          animation: vetaroOrganPulse 1.5s ease-out forwards;
          border-radius: 3px;
          padding-left: 4px;
          margin-left: -4px;
        }
        ${escoparCssPreview(rawCss)}
      `;

      if (scopedCss !== lastStyleRef.current) {
        styleEl.textContent = scopedCss;
        lastStyleRef.current = scopedCss;
      }

      const incomingChildren = Array.from(parsed.body.children);
      const currentChildren = Array.from(bodyEl.children);

      const canPatchInPlace =
        incomingChildren.length > 0 &&
        incomingChildren.length === currentChildren.length &&
        incomingChildren.every((el, idx) => el.tagName === currentChildren[idx].tagName);

      if (canPatchInPlace) {
        incomingChildren.forEach((nextNode, idx) => {
          const currNode = currentChildren[idx];
          if (currNode.outerHTML !== nextNode.outerHTML) {
            bodyEl.replaceChild(document.importNode(nextNode, true), currNode);
          }
        });
      } else {
        const frag = document.createDocumentFragment();
        incomingChildren.forEach((node) => {
          frag.appendChild(document.importNode(node, true));
        });
        bodyEl.replaceChildren(frag);
      }

      remeasureDoc();
      const imgs = Array.from(bodyEl.querySelectorAll('img'));
      const onImgLoad = () => remeasureDoc();
      imgs.forEach((img) => {
        if (!img.complete) {
          img.addEventListener('load', onImgLoad, { once: true });
          img.addEventListener('error', onImgLoad, { once: true });
        }
      });

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => remeasureDoc()).catch(() => {});
      }

      if (docObserverRef.current) {
        docObserverRef.current.disconnect();
      }
      if (typeof ResizeObserver !== 'undefined') {
        const bodyRo = new ResizeObserver(() => remeasureDoc());
        bodyRo.observe(bodyEl);
        docObserverRef.current = bodyRo;
      }

      const rafId = requestAnimationFrame(() => remeasureDoc());
      return () => {
        cancelAnimationFrame(rafId);
      };
    } catch (err) {
      console.warn('Falha ao atualizar DOM do preview A4:', err);
      return undefined;
    }
  }, [html, shadowReady, remeasureDoc]);

  const scaledWidth = Math.round(PREVIEW_BASE_WIDTH * effectiveScale);
  const scaledHeight = Math.round(docHeight * effectiveScale);

  const handleZoomOut = () => {
    const base = zoomMode === 'fit' ? fitScale : manualZoom;
    setZoomMode('manual');
    setManualZoom(Math.max(0.35, Number((base - 0.1).toFixed(2))));
  };

  const handleZoomIn = () => {
    const base = zoomMode === 'fit' ? fitScale : manualZoom;
    setZoomMode('manual');
    setManualZoom(Math.min(1.5, Number((base + 0.1).toFixed(2))));
  };

  const handleResetFit = () => {
    setZoomMode('fit');
  };

  return (
    <div
      ref={outerContainerRef}
      className={`w-full h-full flex flex-col min-h-0 relative ${
        darkMode ? 'bg-[#111c27]' : 'bg-slate-200/90'
      }`}
    >
      {showToolbar && (
        <div
          className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 text-[11px] ${
            darkMode
              ? 'bg-[#0C1720] border-slate-800 text-slate-300'
              : 'bg-white/95 border-slate-300 text-slate-700'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-bold min-w-0">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  loading ? 'bg-[#00D296] animate-ping' : 'bg-[#00D296]'
                }`}
                title="Preview A4 sincronizado em tempo real"
              />
              <FileText className="w-3.5 h-3.5 text-[#00D296] shrink-0" />
              <span className="truncate">
                {pageCount > 0 ? (
                  <>
                    <span className="sm:hidden">{pageCount} pág.</span>
                    <span className="hidden sm:inline">
                      {pageCount} {pageCount === 1 ? 'página A4' : 'páginas A4'}
                    </span>
                  </>
                ) : (
                  'Folha A4'
                )}
              </span>
            </span>
            {statusLabel ? (
              <span className="text-[10px] font-bold text-[#00D296] animate-pulse shrink-0">
                {statusLabel}
              </span>
            ) : loading ? (
              <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                Atualizando...
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleZoomOut}
                title="Diminuir zoom"
                className={`p-1 rounded-md border transition ${
                  darkMode
                    ? 'border-slate-700/80 hover:border-[#00D296] text-slate-300 hover:text-white'
                    : 'border-slate-300 hover:border-[#0D5C56] text-slate-600 hover:text-slate-900'
                }`}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetFit}
                title="Ajustar à largura"
                className={`px-2 py-0.5 rounded-md border font-bold text-[10px] transition inline-flex items-center gap-1 ${
                  zoomMode === 'fit'
                    ? 'border-[#00D296]/50 bg-[#00D296]/15 text-[#00D296]'
                    : darkMode
                    ? 'border-slate-700/80 text-slate-300 hover:border-[#00D296]'
                    : 'border-slate-300 text-slate-700 hover:border-[#0D5C56]'
                }`}
              >
                <Maximize2 className="w-3 h-3" />
                <span>{Math.round(effectiveScale * 100)}%</span>
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                title="Aumentar zoom"
                className={`p-1 rounded-md border transition ${
                  darkMode
                    ? 'border-slate-700/80 hover:border-[#00D296] text-slate-300 hover:text-white'
                    : 'border-slate-300 hover:border-[#0D5C56] text-slate-600 hover:text-slate-900'
                }`}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
            {toolbarRightSlot && (
              <>
                <span className={`w-px h-4 ${darkMode ? 'bg-slate-800' : 'bg-slate-300'}`} />
                {toolbarRightSlot}
              </>
            )}
          </div>
        </div>
      )}

      {/* Área rolável com folha(s) A4 centralizadas e escaladas */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-auto relative vetaro-scrollbar"
        style={{ scrollbarGutter: 'stable' }}
      >
        {error && !html ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2">
            <AlertCircle className="w-7 h-7 text-rose-400" />
            <p className="text-xs font-bold text-rose-400">
              Não foi possível carregar a pré-visualização ao vivo.
            </p>
            <p className="text-[11px] text-slate-400 max-w-sm">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-2 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#00D296] text-[#062E2B] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            )}
          </div>
        ) : (
          <div
            className="w-full flex justify-center"
            style={{ minHeight: '100%' }}
          >
            {!html && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-400 text-xs gap-2 z-10">
                <RefreshCw className="w-6 h-6 animate-spin text-[#00D296]" />
                <p className="font-bold">{emptyMessage}</p>
              </div>
            )}

            <div
              style={{
                width: `${scaledWidth}px`,
                height: `${scaledHeight}px`,
                position: 'relative',
                flexShrink: 0,
                overflow: 'hidden',
                opacity: html ? 1 : 0,
                transition: 'opacity 120ms ease-out'
              }}
            >
              <div
                ref={shadowHostRef}
                aria-label={title}
                style={{
                  width: `${PREVIEW_BASE_WIDTH}px`,
                  transform: `scale(${effectiveScale})`,
                  transformOrigin: 'top left',
                  display: 'block'
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default LiveA4HtmlPreview;
