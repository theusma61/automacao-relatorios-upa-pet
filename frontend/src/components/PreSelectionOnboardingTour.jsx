import React, { useEffect, useLayoutEffect, useState, useCallback, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  MessageSquarePlus,
  Maximize2,
  Keyboard,
  Mic,
  FileText,
  SlidersHorizontal
} from 'lucide-react';

export const PRESELECTION_TOUR_STORAGE_KEY = 'vetaro_us_preselection_tour_v2_seen';
export const AUDIO_TOUR_STORAGE_KEY = PRESELECTION_TOUR_STORAGE_KEY;

const TOUR_STEPS = [
  {
    id: 'intro',
    selector: '[data-tour="preselection-toolbar"]',
    fallbackSelector: '[data-tour="image-grid"]',
    requiresPreSelection: true,
    tag: 'Precisão do laudo',
    title: 'Quanto mais informação, mais preciso o laudo',
    body: 'A pré-seleção vai além de escolher fotos: combinar capturas bem selecionadas, comentários clínicos por imagem e áudio auxiliar entrega um laudo muito mais fiel ao seu exame.',
    preferredPlacement: 'bottom'
  },
  {
    id: 'add-comment',
    selector: '[data-tour="card-add-comment"]',
    requiresPreSelection: true,
    tag: 'Adicionar comentário',
    title: 'Adicione comentários direto na captura',
    body: 'Clique neste botão em qualquer imagem para registrar um achado ou orientação vinculada àquele órgão. Depois você pode revisar tudo pelo filtro "Com obs." no topo.',
    hint: 'Clique no ícone destacado ou no botão "Abrir comentário" para testar agora.',
    primaryLabel: 'Abrir comentário',
    preferredPlacement: 'bottom'
  },
  {
    id: 'inline-comments',
    selector: '[data-tour="card-inline-obs"]',
    requiresPreSelection: true,
    tag: 'Comentários e atalhos rápidos',
    title: 'Atalhos clínicos em 1 clique e observação livre',
    body: 'Os botões "+ ..." trazem achados prontos para o órgão identificado e o campo abaixo aceita texto livre. Tudo é salvo na hora e enviado com prioridade máxima na geração do laudo.',
    hint: 'Experimente clicar em um atalho "+ ..." ou digitar uma observação no campo destacado.',
    preferredPlacement: 'right'
  },
  {
    id: 'expand-screen',
    selector: '[data-tour="card-expand"]',
    requiresPreSelection: true,
    tag: 'Expandir a tela',
    title: 'Inspecione em tela cheia (Sala de Exame)',
    body: 'Expandir abre a captura em tela cheia com controles de zoom, brilho, contraste, barra de miniaturas e o painel lateral completo para revisar cada detalhe com calma.',
    hint: 'Clique no botão de expandir destacado ou em "Abrir tela cheia".',
    primaryLabel: 'Abrir tela cheia',
    preferredPlacement: 'bottom'
  },
  {
    id: 'lightbox-comments',
    selector: '[data-tour="lightbox-obs-panel"]',
    requiresPreSelection: true,
    inLightbox: true,
    tag: 'Painel de comentários',
    title: 'Comentários completos, ditado por voz e órgão',
    body: 'No painel lateral você ajusta o órgão identificado, usa o botão "Ditar" para falar a observação, aplica atalhos rápidos ou escreve livremente. Quanto mais detalhe, menor a chance de frase genérica no laudo.',
    hint: 'Você pode trocar o órgão, clicar nos atalhos ou ditar uma observação agora.',
    preferredPlacement: 'left'
  },
  {
    id: 'lightbox-shortcuts',
    selector: '[data-tour="lightbox-header-actions"]',
    requiresPreSelection: true,
    inLightbox: true,
    tag: 'Atalhos de teclado',
    title: 'Navegue e revise em segundos pelo teclado',
    body: 'Use o teclado para percorrer as capturas rapidamente e focar seu tempo nos achados clínicos que aumentam a precisão do laudo.',
    hint: 'Teste agora pressionando as setas ← / → ou Espaço com a tela cheia aberta.',
    preferredPlacement: 'bottom'
  },
  {
    id: 'audio-card',
    selector: '[data-tour="audio-card"]',
    tag: 'Áudio clínico auxiliar',
    title: 'Complete o contexto com um áudio de ~30s',
    body: 'Nem todo achado cabe em uma foto estática. Grave pelo microfone (Alt + R) ou anexe um áudio citando achados dinâmicos (lama móvel, peristaltismo, Doppler, dor à palpação), órgãos sem foto e a suspeita clínica — a IA cruza tudo com as imagens.',
    hint: 'Clique em "O que falar no áudio?" dentro da área destacada para ver exemplos reais.',
    preferredPlacement: 'top'
  },
  {
    id: 'precision-summary',
    selector: '[data-tour="generate-cta"]',
    tag: 'Pronto para gerar',
    title: 'Mais contexto clínico = laudo mais preciso',
    body: 'A Vetaro integra suas capturas selecionadas, comentários por imagem e áudio clínico sem apagar nenhum dado das fotos — quanto mais completo o contexto, mais preciso nasce o laudo.',
    primaryLabel: 'Começar a revisar',
    preferredPlacement: 'top'
  }
];

const SHORTCUTS_LIST = [
  { keys: ['←', '→'], label: 'Alternar entre capturas na tela cheia' },
  { keys: ['Espaço'], label: 'Incluir ou remover a captura do laudo' },
  { keys: ['Esc'], label: 'Fechar a tela cheia ou sair deste guia' },
  { keys: ['Alt + R'], label: 'Iniciar ou concluir gravação do áudio clínico' }
];

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function isEditableElement(el) {
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

function resolveTargetElement(step) {
  if (!step) return null;
  return (
    document.querySelector(step.selector) ||
    (step.fallbackSelector ? document.querySelector(step.fallbackSelector) : null)
  );
}

function rectsOverlap(a, b, pad = 10) {
  return !(
    a.left + a.width <= b.left - pad ||
    a.left >= b.left + b.width + pad ||
    a.top + a.height <= b.top - pad ||
    a.top >= b.top + b.height + pad
  );
}

function overlapArea(a, b) {
  const xOverlap = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left));
  const yOverlap = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
  return xOverlap * yOverlap;
}

function computePopoverCoords(rect, popW, popH, viewportW, viewportH, preferredPlacement) {
  const margin = 12;
  const gap = 14;
  const maxTop = Math.max(margin, viewportH - popH - margin);
  const maxLeft = Math.max(margin, viewportW - popW - margin);

  if (!rect) {
    return {
      top: clamp((viewportH - popH) / 2, margin, maxTop),
      left: clamp((viewportW - popW) / 2, margin, maxLeft)
    };
  }

  const defaultOrder =
    viewportW < 1024
      ? ['bottom', 'top', 'left', 'right']
      : ['bottom', 'top', 'right', 'left'];

  const order = [];
  if (preferredPlacement) {
    if (viewportW < 1024 && (preferredPlacement === 'left' || preferredPlacement === 'right')) {
      order.push('top', 'bottom', preferredPlacement);
    } else {
      order.push(preferredPlacement);
    }
  }
  for (const dir of defaultOrder) {
    if (!order.includes(dir)) order.push(dir);
  }

  const placeForDir = (dir) => {
    let top = margin;
    let left = margin;
    if (dir === 'left') {
      left = rect.left - gap - popW;
      top = rect.top + rect.height / 2 - popH / 2;
    } else if (dir === 'right') {
      left = rect.left + rect.width + gap;
      top = rect.top + rect.height / 2 - popH / 2;
    } else if (dir === 'top') {
      top = rect.top - gap - popH;
      left = rect.left + rect.width / 2 - popW / 2;
    } else {
      top = rect.top + rect.height + gap;
      left = rect.left + rect.width / 2 - popW / 2;
    }
    return {
      top: clamp(top, margin, maxTop),
      left: clamp(left, margin, maxLeft),
      width: popW,
      height: popH
    };
  };

  // Escolhe a primeira direção cuja posição final (já dentro da viewport) NÃO sobrepõe o alvo
  for (const dir of order) {
    const candidate = placeForDir(dir);
    if (!rectsOverlap(candidate, rect, 10)) {
      return { top: candidate.top, left: candidate.left };
    }
  }

  // Fallback quando o alvo é grande demais para evitar sobreposição total: menor área de sobreposição
  let best = placeForDir(order[0]);
  let bestArea = overlapArea(best, rect);
  for (let i = 1; i < order.length; i += 1) {
    const candidate = placeForDir(order[i]);
    const area = overlapArea(candidate, rect);
    if (area < bestArea) {
      best = candidate;
      bestArea = area;
    }
  }
  return { top: best.top, left: best.left };
}

function scrollTargetIntoComfortableView(el, preferredPlacement) {
  if (!el || typeof el.scrollIntoView !== 'function') return;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const isNarrow = vw < 768;
  const headerClearance = isNarrow ? 76 : 24;
  const bottomClearance = isNarrow ? 148 : 24;

  const r = el.getBoundingClientRect();
  const topSafe = preferredPlacement === 'top' ? Math.min(340, vh * 0.44) : headerClearance + 16;
  const bottomSafe = preferredPlacement === 'bottom' ? Math.min(380, vh * 0.48) : bottomClearance + 16;

  if (r.top >= topSafe && r.bottom <= vh - bottomSafe) {
    return;
  }

  let block = 'center';
  if (preferredPlacement === 'bottom') block = 'start';
  else if (preferredPlacement === 'top') block = 'end';

  el.scrollIntoView({ behavior: 'auto', block, inline: 'nearest' });

  const after = el.getBoundingClientRect();
  let scrollParent = el.parentElement;
  while (scrollParent && scrollParent !== document.body) {
    const style = window.getComputedStyle(scrollParent);
    if (/(auto|scroll)/.test(style.overflowY) && scrollParent.scrollHeight > scrollParent.clientHeight) {
      break;
    }
    scrollParent = scrollParent.parentElement;
  }

  const desiredTop = headerClearance + 24;
  const desiredBottom = vh - bottomClearance - 24;
  const deltaY =
    block === 'start' && after.top < desiredTop
      ? after.top - desiredTop
      : block === 'end' && after.bottom > desiredBottom
      ? after.bottom - desiredBottom
      : 0;

  if (deltaY !== 0) {
    if (scrollParent && scrollParent !== document.body) {
      scrollParent.scrollTop += deltaY;
    } else {
      window.scrollBy(0, deltaY);
    }
  }
}

export default function PreSelectionOnboardingTour({
  open = false,
  darkMode = false,
  preSelectionEnabled = true,
  firstImageId = null,
  editingObsId = null,
  lightboxImageId = null,
  selectedCount = 0,
  annotatedCount = 0,
  hasAudio = false,
  onSetEditingObsId,
  onOpenLightbox,
  onCloseLightbox,
  onResetFilter,
  onStepChange,
  onClose
}) {
  const titleId = useId();
  const descId = useId();
  const popoverRef = useRef(null);
  const previousFocusRef = useRef(null);
  const openedInlineByTourRef = useRef(false);
  const openedLightboxByTourRef = useRef(false);
  const prevStepIdRef = useRef(null);
  const wasOpenRef = useRef(false);

  const onResetFilterRef = useRef(onResetFilter);
  const onStepChangeRef = useRef(onStepChange);
  onResetFilterRef.current = onResetFilter;
  onStepChangeRef.current = onStepChange;

  const [activeSteps, setActiveSteps] = useState(TOUR_STEPS);
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState(null);
  const [popoverBox, setPopoverBox] = useState({ width: 380, height: 280 });
  const [testedShortcuts, setTestedShortcuts] = useState([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(Boolean(mq.matches));
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const currentStep = activeSteps[stepIdx] || activeSteps[0];

  const finishTour = useCallback(() => {
    try {
      localStorage.setItem(PRESELECTION_TOUR_STORAGE_KEY, '1');
    } catch (_) {}

    if (openedInlineByTourRef.current && typeof onSetEditingObsId === 'function') {
      onSetEditingObsId(null);
      openedInlineByTourRef.current = false;
    }
    if (openedLightboxByTourRef.current && typeof onCloseLightbox === 'function') {
      onCloseLightbox();
      openedLightboxByTourRef.current = false;
    }

    if (typeof onStepChangeRef.current === 'function') {
      onStepChangeRef.current(null);
    }

    const prevFocus = previousFocusRef.current;
    previousFocusRef.current = null;

    if (onClose) onClose();

    if (prevFocus && typeof prevFocus.focus === 'function') {
      requestAnimationFrame(() => {
        try {
          prevFocus.focus({ preventScroll: true });
        } catch (_) {}
      });
    }
  }, [onClose, onCloseLightbox, onSetEditingObsId]);

  // Inicializa passos disponíveis apenas na transição open: false -> true
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      prevStepIdRef.current = null;
      setRect(null);
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    if (!previousFocusRef.current && typeof document !== 'undefined') {
      previousFocusRef.current = document.activeElement;
    }

    if (typeof onResetFilterRef.current === 'function') {
      onResetFilterRef.current();
    }

    const canRunPreSelection = Boolean(preSelectionEnabled && firstImageId);
    const filtered = TOUR_STEPS.filter((s) => {
      if (s.requiresPreSelection && !canRunPreSelection) return false;
      if (!s.requiresPreSelection) {
        return Boolean(resolveTargetElement(s));
      }
      return true;
    });

    setActiveSteps(filtered.length > 0 ? filtered : TOUR_STEPS.filter((s) => !s.requiresPreSelection));
    setStepIdx(0);
    setTestedShortcuts([]);
    openedInlineByTourRef.current = false;
    openedLightboxByTourRef.current = false;
  }, [open, preSelectionEnabled, firstImageId]);

  // Sincroniza callbacks de estado externo conforme o passo ativo
  const goToStepIndex = useCallback(
    (nextIndex) => {
      const target = activeSteps[nextIndex];
      if (!target) return;

      const prev = activeSteps[stepIdx];

      // Saindo do editor inline -> fecha o editor sem apagar o texto
      if (prev?.id === 'inline-comments' && target.id !== 'inline-comments') {
        if (typeof onSetEditingObsId === 'function') {
          onSetEditingObsId(null);
        }
        openedInlineByTourRef.current = false;
      }

      // Entrando no editor inline -> garante editor aberto na primeira imagem
      if (target.id === 'inline-comments' && firstImageId && typeof onSetEditingObsId === 'function') {
        if (!editingObsId) {
          onSetEditingObsId(firstImageId);
          openedInlineByTourRef.current = true;
        }
      }

      // Entrando em passos dentro do Lightbox -> garante tela cheia aberta
      if (target.inLightbox && firstImageId && typeof onOpenLightbox === 'function') {
        if (!lightboxImageId) {
          onOpenLightbox(firstImageId);
          openedLightboxByTourRef.current = true;
        }
      }

      // Saindo de passos do Lightbox para fora -> fecha tela cheia
      if (!target.inLightbox && lightboxImageId && typeof onCloseLightbox === 'function') {
        onCloseLightbox();
        openedLightboxByTourRef.current = false;
      }

      setStepIdx(nextIndex);
    },
    [
      activeSteps,
      stepIdx,
      firstImageId,
      editingObsId,
      lightboxImageId,
      onSetEditingObsId,
      onOpenLightbox,
      onCloseLightbox
    ]
  );

  // Notifica pai sobre o passo atual (para coordenar atalhos do Lightbox) e atualiza aria-live
  useEffect(() => {
    if (!open || !currentStep) return;
    if (typeof onStepChangeRef.current === 'function') {
      onStepChangeRef.current(currentStep.id);
    }
    setLiveAnnouncement(`Passo ${stepIdx + 1} de ${activeSteps.length}: ${currentStep.title}`);

    // Move foco para o card do diálogo apenas quando trocou de passo e usuário não está digitando
    if (prevStepIdRef.current !== currentStep.id) {
      prevStepIdRef.current = currentStep.id;
      const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
      if (!isEditableElement(activeEl)) {
        requestAnimationFrame(() => {
          popoverRef.current?.focus({ preventScroll: true });
        });
      }
    }
  }, [open, currentStep, stepIdx, activeSteps.length]);

  // Avanço automático interativo quando o usuário clica no ícone real de comentário (passo 2)
  useEffect(() => {
    if (!open || currentStep?.id !== 'add-comment') return;
    if (editingObsId) {
      openedInlineByTourRef.current = true;
      const nextIdx = activeSteps.findIndex((s) => s.id === 'inline-comments');
      if (nextIdx >= 0) setStepIdx(nextIdx);
    }
  }, [open, currentStep?.id, editingObsId, activeSteps]);

  // Avanço automático interativo quando o usuário clica no ícone real de expandir (passo 4)
  useEffect(() => {
    if (!open || currentStep?.id !== 'expand-screen') return;
    if (lightboxImageId) {
      openedLightboxByTourRef.current = true;
      const nextIdx = activeSteps.findIndex((s) => s.id === 'lightbox-comments');
      if (nextIdx >= 0) setStepIdx(nextIdx);
    }
  }, [open, currentStep?.id, lightboxImageId, activeSteps]);

  // Rastreamento do elemento-alvo com ResizeObserver + retry curto para elementos recém-montados
  useLayoutEffect(() => {
    if (!open || !currentStep) return undefined;

    let rafId = null;
    let resizeObs = null;
    let pollTimer = null;
    let attempts = 0;

    setRect(null);

    const measureTarget = (shouldScroll) => {
      const el = resolveTargetElement(currentStep);
      if (!el) {
        setRect(null);
        return false;
      }
      if (shouldScroll && !currentStep.inLightbox) {
        scrollTargetIntoComfortableView(el, currentStep.preferredPlacement);
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setRect(null);
        return false;
      }
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      return true;
    };

    const attachObserver = () => {
      const el = resolveTargetElement(currentStep);
      if (!el || typeof ResizeObserver === 'undefined') return;
      if (resizeObs) resizeObs.disconnect();
      resizeObs = new ResizeObserver(() => measureTarget(false));
      resizeObs.observe(el);
    };

    measureTarget(true);
    attachObserver();

    // Re-mede após montagem de portal/modal ou expansão de gaveta
    pollTimer = setInterval(() => {
      attempts += 1;
      const ok = measureTarget(false);
      if (ok && !resizeObs) attachObserver();
      if (attempts >= 12) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }, 60);

    const handleViewportChange = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => measureTarget(false));
    };

    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (pollTimer) clearInterval(pollTimer);
      if (resizeObs) resizeObs.disconnect();
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, currentStep, editingObsId, lightboxImageId]);

  // Mede o tamanho real do cartão do tour de forma contínua para evitar cortes na viewport
  useLayoutEffect(() => {
    if (!open || !popoverRef.current) return undefined;
    const node = popoverRef.current;
    const updateSize = () => {
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setPopoverBox((prev) =>
          Math.abs(prev.width - r.width) < 1 && Math.abs(prev.height - r.height) < 1
            ? prev
            : { width: r.width, height: r.height }
        );
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const obs = new ResizeObserver(updateSize);
    obs.observe(node);
    return () => obs.disconnect();
  }, [open, stepIdx, testedShortcuts.length, annotatedCount, lightboxImageId]);

  // Atalhos de teclado do tour + detector de prática ao vivo no passo 6
  useEffect(() => {
    if (!open || !currentStep) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishTour();
        return;
      }

      if (isEditableElement(e.target)) return;

      if (currentStep.id === 'lightbox-shortcuts') {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          setTestedShortcuts((prev) =>
            prev.includes('Setas ←/→') ? prev : [...prev, 'Setas ←/→']
          );
          setLiveAnnouncement('Atalho de navegação com setas testado.');
          return;
        }
        if (e.key === ' ') {
          setTestedShortcuts((prev) =>
            prev.includes('Espaço') ? prev : [...prev, 'Espaço']
          );
          setLiveAnnouncement('Atalho de inclusão com Espaço testado.');
          return;
        }
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIdx < activeSteps.length - 1) goToStepIndex(stepIdx + 1);
        else finishTour();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIdx > 0) goToStepIndex(stepIdx - 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, currentStep, stepIdx, activeSteps.length, finishTour, goToStepIndex]);

  if (!open || !currentStep) return null;

  const isLast = stepIdx === activeSteps.length - 1;
  const stepCounter = `${String(stepIdx + 1).padStart(2, '0')} / ${String(activeSteps.length).padStart(2, '0')}`;
  const missingLightboxTarget = Boolean(currentStep.inLightbox && !lightboxImageId);

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const popoverW = Math.min(396, viewportW - 24);
  const coords = computePopoverCoords(
    rect,
    popoverW,
    Math.min(popoverBox.height || 300, viewportH - 24),
    viewportW,
    viewportH,
    currentStep.preferredPlacement
  );

  // Recorte do spotlight (deixa o alvo 100% clicável e editável)
  const pad = 6;
  const hole = rect
    ? {
        top: Math.max(0, rect.top - pad),
        left: Math.max(0, rect.left - pad),
        right: Math.min(viewportW, rect.left + rect.width + pad),
        bottom: Math.min(viewportH, rect.top + rect.height + pad),
        width: Math.max(0, rect.width + pad * 2),
        height: Math.max(0, rect.height + pad * 2)
      }
    : null;

  const backdropColor = darkMode ? 'rgba(8, 13, 17, 0.62)' : 'rgba(15, 27, 29, 0.44)';

  const handlePrimaryAction = () => {
    if (missingLightboxTarget && firstImageId && typeof onOpenLightbox === 'function') {
      onOpenLightbox(firstImageId);
      openedLightboxByTourRef.current = true;
      return;
    }

    if (currentStep.id === 'add-comment' && firstImageId && typeof onSetEditingObsId === 'function') {
      onSetEditingObsId(firstImageId);
      openedInlineByTourRef.current = true;
      const nextIdx = activeSteps.findIndex((s) => s.id === 'inline-comments');
      if (nextIdx >= 0) {
        setStepIdx(nextIdx);
        return;
      }
    }

    if (currentStep.id === 'expand-screen' && firstImageId && typeof onOpenLightbox === 'function') {
      onOpenLightbox(firstImageId);
      openedLightboxByTourRef.current = true;
      const nextIdx = activeSteps.findIndex((s) => s.id === 'lightbox-comments');
      if (nextIdx >= 0) {
        setStepIdx(nextIdx);
        return;
      }
    }

    if (isLast) {
      finishTour();
    } else {
      goToStepIndex(stepIdx + 1);
    }
  };

  const renderStepIcon = () => {
    switch (currentStep.id) {
      case 'add-comment':
        return <MessageSquarePlus className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />;
      case 'inline-comments':
      case 'lightbox-comments':
        return <FileText className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />;
      case 'expand-screen':
        return <Maximize2 className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />;
      case 'lightbox-shortcuts':
        return <Keyboard className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />;
      case 'audio-card':
        return <Mic className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />;
      default:
        return <SlidersHorizontal className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />;
    }
  };

  const content = (
    <>
      {/* Região para leitores de tela */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* 4 painéis de backdrop ao redor do recorte: o alvo permanece 100% interativo */}
      {hole ? (
        <>
          <div
            aria-hidden="true"
            style={{ top: 0, left: 0, right: 0, height: `${hole.top}px`, backgroundColor: backdropColor }}
            className="fixed z-[90]"
          />
          <div
            aria-hidden="true"
            style={{ top: `${hole.bottom}px`, left: 0, right: 0, bottom: 0, backgroundColor: backdropColor }}
            className="fixed z-[90]"
          />
          <div
            aria-hidden="true"
            style={{
              top: `${hole.top}px`,
              left: 0,
              width: `${hole.left}px`,
              height: `${Math.max(0, hole.bottom - hole.top)}px`,
              backgroundColor: backdropColor
            }}
            className="fixed z-[90]"
          />
          <div
            aria-hidden="true"
            style={{
              top: `${hole.top}px`,
              left: `${hole.right}px`,
              right: 0,
              height: `${Math.max(0, hole.bottom - hole.top)}px`,
              backgroundColor: backdropColor
            }}
            className="fixed z-[90]"
          />

          {/* Borda clínica de destaque ao redor do alvo (sincronizada 1:1 com o recorte) */}
          <div
            aria-hidden="true"
            style={{
              top: `${hole.top}px`,
              left: `${hole.left}px`,
              width: `${hole.width}px`,
              height: `${hole.height}px`
            }}
            className="fixed z-[91] rounded-xl border-2 border-vetaro-accent pointer-events-none"
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          style={{ backgroundColor: backdropColor }}
          className="fixed inset-0 z-[90]"
        />
      )}

      {/* Cartão editorial do passo */}
      <div
        ref={popoverRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        style={{
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          width: `${popoverW}px`
        }}
        className={`fixed z-[95] max-h-[calc(100dvh-24px)] overflow-y-auto vetaro-scrollbar rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink p-4 shadow-lg focus:outline-none ${
          prefersReducedMotion ? '' : 'transition-[top,left] duration-150'
        }`}
      >
        {/* Cabeçalho com contador mono e categoria */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-vetaro-border-subtle">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-vetaro-accent-soft text-vetaro-accent font-mono tabular-nums text-[11px] font-semibold shrink-0">
              {stepCounter}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-vetaro-muted truncate">
              {renderStepIcon()}
              <span className="truncate">{currentStep.tag}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={finishTour}
            aria-label="Fechar guia interativo"
            className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vetaro-accent)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Título e explicação principal */}
        <div className="mt-3">
          <h3 id={titleId} className="font-serif text-[17px] font-medium tracking-[-0.02em] leading-snug text-vetaro-ink">
            {currentStep.title}
          </h3>
          <p id={descId} className="text-xs mt-1.5 leading-relaxed text-vetaro-muted">
            {currentStep.body}
          </p>
        </div>

        {/* Conteúdo específico de apoio por passo */}
        {currentStep.id === 'intro' && (
          <div className="mt-3 rounded-lg border border-vetaro-border bg-vetaro-subtle divide-y divide-vetaro-border-subtle text-[11px]">
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-vetaro-ink font-medium">
                <span className="font-mono tabular-nums text-vetaro-accent mr-1.5">01</span>
                Capturas selecionadas
              </span>
              <span className="font-mono tabular-nums text-vetaro-muted">{selectedCount}</span>
            </div>
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-vetaro-ink font-medium">
                <span className="font-mono tabular-nums text-vetaro-accent mr-1.5">02</span>
                Comentários por imagem
              </span>
              <span className="font-mono tabular-nums text-vetaro-muted">{annotatedCount}</span>
            </div>
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-vetaro-ink font-medium">
                <span className="font-mono tabular-nums text-vetaro-accent mr-1.5">03</span>
                Áudio clínico auxiliar
              </span>
              <span className="font-mono tabular-nums text-vetaro-muted">
                {hasAudio ? 'Anexado' : 'Opcional'}
              </span>
            </div>
          </div>
        )}

        {currentStep.id === 'lightbox-shortcuts' && (
          <div className="mt-3 rounded-lg border border-vetaro-border bg-vetaro-subtle divide-y divide-vetaro-border-subtle">
            {SHORTCUTS_LIST.map((item) => (
              <div key={item.label} className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-vetaro-muted leading-snug">{item.label}</span>
                <span className="flex items-center gap-1 shrink-0">
                  {item.keys.map((k) => (
                    <kbd
                      key={k}
                      className="px-1.5 py-0.5 rounded-md border border-vetaro-border bg-vetaro-surface text-vetaro-ink font-mono tabular-nums text-[10px] font-semibold"
                    >
                      {k}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </div>
        )}

        {currentStep.id === 'precision-summary' && (
          <div className="mt-3 space-y-2">
            <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle divide-y divide-vetaro-border-subtle text-[11px]">
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-vetaro-muted">Capturas incluídas no exame</span>
                <span className="font-mono tabular-nums font-semibold text-vetaro-ink">{selectedCount}</span>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-vetaro-muted">Comentários clínicos salvos</span>
                <span className="font-mono tabular-nums font-semibold text-vetaro-ink">{annotatedCount}</span>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-vetaro-muted">Áudio clínico auxiliar</span>
                <span className="font-mono tabular-nums font-semibold text-vetaro-ink">
                  {hasAudio ? 'Anexado' : 'Opcional (Alt + R)'}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-vetaro-muted">
              Você pode reabrir este guia a qualquer momento em <strong className="font-medium text-vetaro-ink">Tour guiado</strong> no topo da pré-seleção.
            </p>
          </div>
        )}

        {/* Dica interativa + feedback em tempo real */}
        {currentStep.hint && (
          <div className="mt-3 px-2.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle text-[11px] text-vetaro-ink leading-snug">
            {currentStep.hint}
          </div>
        )}

        {(currentStep.id === 'inline-comments' || currentStep.id === 'lightbox-comments') && annotatedCount > 0 && (
          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-vetaro-accent">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Observação clínica registrada — será priorizada no laudo.</span>
          </div>
        )}

        {currentStep.id === 'lightbox-shortcuts' && testedShortcuts.length > 0 && (
          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-vetaro-accent">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Atalho testado: {testedShortcuts.join(' · ')}</span>
          </div>
        )}

        {missingLightboxTarget && (
          <div className="mt-2.5 px-2.5 py-2 rounded-lg border border-amber-500/35 bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300">
            A tela cheia foi fechada. Clique em "Reabrir tela cheia" abaixo para visualizar este recurso.
          </div>
        )}

        {/* Barra de progresso clicável + Navegação */}
        <div className="mt-4 pt-3 border-t border-vetaro-border-subtle flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="group" aria-label="Etapas do guia">
            {activeSteps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStepIndex(idx)}
                aria-label={`Ir para passo ${idx + 1}: ${s.tag}`}
                aria-current={idx === stepIdx ? 'step' : undefined}
                className="py-2 px-0.5 group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--vetaro-accent)] rounded-sm"
              >
                <span
                  className={`block h-1.5 rounded-sm transition-all ${
                    idx === stepIdx
                      ? 'w-5 bg-vetaro-accent'
                      : idx < stepIdx
                      ? 'w-2 bg-vetaro-accent/45 group-hover:bg-vetaro-accent'
                      : 'w-1.5 bg-vetaro-border group-hover:bg-vetaro-muted'
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {stepIdx > 0 ? (
              <button
                type="button"
                onClick={() => goToStepIndex(stepIdx - 1)}
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vetaro-accent)]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={finishTour}
                className="min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-vetaro-muted hover:text-vetaro-ink transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vetaro-accent)]"
              >
                Pular
              </button>
            )}

            <button
              type="button"
              onClick={handlePrimaryAction}
              className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-vetaro-accent text-[var(--vetaro-accent-contrast)] hover:bg-vetaro-accent-hover transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vetaro-accent)]"
            >
              <span>
                {missingLightboxTarget
                  ? 'Reabrir tela cheia'
                  : currentStep.primaryLabel || (isLast ? 'Começar a revisar' : 'Próximo')}
              </span>
              {!isLast && !missingLightboxTarget && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
