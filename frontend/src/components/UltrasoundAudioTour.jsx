import React, { useEffect, useState, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

export const AUDIO_TOUR_STORAGE_KEY = 'vetaro_us_audio_tour_v1_seen';

const TOUR_STEPS = [
  {
    selector: '[data-tour="image-grid"]',
    title: 'Sua pré-seleção continua igual',
    body: 'Continue marcando e organizando aqui as imagens finais que vão para o laudo. Nada mudou no seu fluxo de seleção.'
  },
  {
    selector: '[data-tour="audio-card"]',
    title: 'Novidade: Áudio clínico auxiliar',
    body: 'Logo abaixo das imagens, você pode gravar um resumo rápido (~30s) ou enviar um áudio para deixar o laudo ainda mais preciso.'
  },
  {
    selector: '[data-tour="audio-examples"]',
    title: 'Não precisa ditar o laudo inteiro',
    body: 'Clique em "O que falar no áudio?" para ver exemplos. Basta citar achados dinâmicos (lama móvel, peristaltismo, Doppler), órgãos sem foto ou a suspeita clínica.'
  },
  {
    selector: '[data-tour="generate-cta"]',
    title: 'Laudo integrado em 1 clique',
    body: 'A Vetaro analisa as imagens e o áudio em paralelo, cruza os achados sem apagar nada das fotos e destaca no editor o que veio do áudio.'
  }
];

export default function UltrasoundAudioTour({
  open = false,
  darkMode = true,
  onClose
}) {
  const [activeSteps, setActiveSteps] = useState(TOUR_STEPS);
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState(null);

  const finishTour = useCallback(() => {
    try {
      localStorage.setItem(AUDIO_TOUR_STORAGE_KEY, '1');
    } catch (_) {}
    if (onClose) onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    // Filtra apenas os passos cujos elementos existem no DOM atual (ex.: quando pré-seleção está desativada)
    const disponiveis = TOUR_STEPS.filter((s) => Boolean(document.querySelector(s.selector)));
    setActiveSteps(disponiveis.length > 0 ? disponiveis : TOUR_STEPS);
    setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const step = activeSteps[stepIdx];
    let delayedTimer = null;

    const updateRect = () => {
      const el = step ? document.querySelector(step.selector) : null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };

    const targetEl = step ? document.querySelector(step.selector) : null;
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      updateRect();
      delayedTimer = setTimeout(updateRect, 280);
    } else {
      setRect(null);
    }

    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    return () => {
      if (delayedTimer) clearTimeout(delayedTimer);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [open, stepIdx, activeSteps]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        finishTour();
      } else if (e.key === 'ArrowRight') {
        if (stepIdx < activeSteps.length - 1) setStepIdx((s) => s + 1);
        else finishTour();
      } else if (e.key === 'ArrowLeft') {
        if (stepIdx > 0) setStepIdx((s) => s - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stepIdx, activeSteps.length, finishTour]);

  if (!open) return null;

  const step = activeSteps[stepIdx] || activeSteps[0];
  const isLast = stepIdx === activeSteps.length - 1;
  const badgeLabel = `Passo ${stepIdx + 1} de ${activeSteps.length}`;

  // Calcula posição segura do popover (abaixo ou acima do alvo)
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const popoverW = Math.min(360, viewportW - 24);

  let popoverStyle = {
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: `${popoverW}px`
  };

  if (rect) {
    const spaceBelow = viewportH - (rect.top + rect.height);
    const preferBelow = spaceBelow >= 220;
    const topPos = preferBelow
      ? Math.min(viewportH - 220, rect.top + rect.height + 14)
      : Math.max(16, rect.top - 210);
    const leftPos = Math.max(
      12,
      Math.min(viewportW - popoverW - 12, rect.left + rect.width / 2 - popoverW / 2)
    );
    popoverStyle = {
      top: `${topPos}px`,
      left: `${leftPos}px`,
      width: `${popoverW}px`
    };
  }

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label={step.title}>
      {/* Backdrop clicável — transparente quando há spotlight para não borrar/escurecer o elemento destacado */}
      <div
        onClick={finishTour}
        className={`fixed inset-0 transition-opacity ${
          rect ? 'bg-transparent' : 'bg-slate-950/55'
        }`}
      />

      {/* Destaque Spotlight (recorte 100% nítido sobre o alvo + escurecimento suave apenas ao redor) */}
      {rect && (
        <div
          style={{
            top: `${Math.max(4, rect.top - 6)}px`,
            left: `${Math.max(4, rect.left - 6)}px`,
            width: `${rect.width + 12}px`,
            height: `${rect.height + 12}px`,
            boxShadow: darkMode
              ? '0 0 0 9999px rgba(8, 13, 17, 0.56)'
              : '0 0 0 9999px rgba(15, 27, 29, 0.40)'
          }}
          className="fixed rounded-xl border-2 border-vetaro-accent pointer-events-none transition-all duration-200"
        />
      )}

      {/* Cartão do Passo */}
      <div
        style={popoverStyle}
        className="fixed z-[95] rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink p-4 shadow-lg transition-all duration-200"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-vetaro-accent-soft text-vetaro-accent font-mono tabular-nums text-[11px] font-medium">
            {badgeLabel}
          </span>
          <button
            type="button"
            onClick={finishTour}
            aria-label="Fechar guia"
            className="p-1 rounded-lg text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h4 className="font-serif text-base font-medium tracking-tight text-vetaro-ink">{step.title}</h4>
        <p className="text-xs mt-1.5 leading-relaxed text-vetaro-muted">
          {step.body}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          {/* Indicador de passos */}
          <div className="flex items-center gap-1.5">
            {activeSteps.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-sm transition-all ${
                  idx === stepIdx
                    ? 'w-5 bg-vetaro-accent'
                    : 'w-1.5 bg-vetaro-border'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 ? (
              <button
                type="button"
                onClick={() => setStepIdx((s) => s - 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={finishTour}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-vetaro-muted hover:text-vetaro-ink transition"
              >
                Pular
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) finishTour();
                else setStepIdx((s) => s + 1);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover transition"
            >
              <span>{isLast ? 'Entendi' : 'Próximo'}</span>
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
