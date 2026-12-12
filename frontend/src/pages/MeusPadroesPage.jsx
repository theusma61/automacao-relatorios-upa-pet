import React, { useState, useEffect, useCallback } from 'react';
import {
  Stethoscope,
  Building2,
  ArrowUpRight,
  GitCompareArrows
} from 'lucide-react';
import { UltrasoundIcon } from '../components/icons/VetaroIcons';
import EstiloLaudoTab from '../components/EstiloLaudoTab';
import EstiloCirurgiaTab from '../components/EstiloCirurgiaTab';
import AprendizadoContinuoTab from '../components/AprendizadoContinuoTab';

export default function MeusPadroesPage({
  darkMode,
  isMobileLayout = false,
  padroesTab = 'ultrassom',
  setPadroesTab,
  userProfile,
  setUserProfile,
  onOpenPerfilMarca,
  onToast
}) {
  // Lazy-mount + preservação de estado: evita descartar edições não salvas ao alternar entre abas
  const [abasMontadas, setAbasMontadas] = useState(() => ({
    ultrassom: padroesTab === 'ultrassom',
    cirurgia: padroesTab === 'cirurgia',
    aprendizado: padroesTab === 'aprendizado'
  }));
  const [abasComAlteracoes, setAbasComAlteracoes] = useState({
    ultrassom: false,
    cirurgia: false
  });

  useEffect(() => {
    setAbasMontadas((prev) => (prev[padroesTab] ? prev : { ...prev, [padroesTab]: true }));
  }, [padroesTab]);

  const handleDirtyUltrassom = useCallback((dirty) => {
    setAbasComAlteracoes((prev) =>
      prev.ultrassom === dirty ? prev : { ...prev, ultrassom: dirty }
    );
  }, []);

  const handleDirtyCirurgia = useCallback((dirty) => {
    setAbasComAlteracoes((prev) =>
      prev.cirurgia === dirty ? prev : { ...prev, cirurgia: dirty }
    );
  }, []);

  return (
    <div className="space-y-5">
      {/* Barra de alternância Ultrassom / Cirurgia + atalho de Marca */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-vetaro-border pb-3">
        <div
          role="tablist"
          aria-label="Tipo de padrão de documento"
          className="inline-flex items-center p-1 rounded-lg border border-vetaro-border bg-vetaro-surface gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={padroesTab === 'ultrassom'}
            onClick={() => setPadroesTab('ultrassom')}
            className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors ${
              padroesTab === 'ultrassom'
                ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                : 'text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle'
            }`}
          >
            <UltrasoundIcon className="w-4 h-4 shrink-0" />
            <span>Laudo de Ultrassom</span>
            {abasComAlteracoes.ultrassom && (
              <span
                title="Alterações não salvas"
                className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={padroesTab === 'cirurgia'}
            onClick={() => setPadroesTab('cirurgia')}
            className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors ${
              padroesTab === 'cirurgia'
                ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                : 'text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle'
            }`}
          >
            <Stethoscope className="w-4 h-4 shrink-0" />
            <span>Relatório Cirúrgico</span>
            {abasComAlteracoes.cirurgia && (
              <span
                title="Alterações não salvas"
                className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={padroesTab === 'aprendizado'}
            onClick={() => setPadroesTab('aprendizado')}
            className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors ${
              padroesTab === 'aprendizado'
                ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                : 'text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle'
            }`}
          >
            <GitCompareArrows className="w-4 h-4 shrink-0" />
            <span>Aprendizado da IA</span>
          </button>
        </div>

        {onOpenPerfilMarca && (
          <button
            type="button"
            onClick={onOpenPerfilMarca}
            className="px-3.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-subtle text-xs font-medium text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
          >
            <Building2 className="w-3.5 h-3.5 text-vetaro-accent" />
            <span>Marca, logo e assinatura</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-vetaro-muted" />
          </button>
        )}
      </div>

      {/* Conteúdo do Padrão Selecionado (mantém abas já visitadas montadas para preservar edições pendentes) */}
      {abasMontadas.ultrassom && (
        <div className={padroesTab === 'ultrassom' ? '' : 'hidden'}>
          <EstiloLaudoTab
            darkMode={darkMode}
            isMobileLayout={isMobileLayout}
            isVisible={padroesTab === 'ultrassom'}
            onToast={onToast}
            userProfile={userProfile}
            setUserProfile={setUserProfile}
            onOpenPerfilMarca={onOpenPerfilMarca}
            onDirtyChange={handleDirtyUltrassom}
          />
        </div>
      )}
      {abasMontadas.cirurgia && (
        <div className={padroesTab === 'cirurgia' ? '' : 'hidden'}>
          <EstiloCirurgiaTab
            darkMode={darkMode}
            isMobileLayout={isMobileLayout}
            isVisible={padroesTab === 'cirurgia'}
            onToast={onToast}
            userProfile={userProfile}
            setUserProfile={setUserProfile}
            onOpenPerfilMarca={onOpenPerfilMarca}
            onDirtyChange={handleDirtyCirurgia}
          />
        </div>
      )}
      {abasMontadas.aprendizado && (
        <div className={padroesTab === 'aprendizado' ? '' : 'hidden'}>
          <AprendizadoContinuoTab onToast={onToast} />
        </div>
      )}
    </div>
  );
}
