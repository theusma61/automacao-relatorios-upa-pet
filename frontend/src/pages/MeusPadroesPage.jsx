import React, { useState, useEffect, useCallback } from 'react';
import {
  Palette,
  Stethoscope,
  Building2,
  ArrowUpRight
} from 'lucide-react';
import { UltrasoundIcon } from '../components/icons/VetaroIcons';
import EstiloLaudoTab from '../components/EstiloLaudoTab';
import EstiloCirurgiaTab from '../components/EstiloCirurgiaTab';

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
    cirurgia: padroesTab === 'cirurgia'
  }));
  const [abasComAlteracoes, setAbasComAlteracoes] = useState({
    ultrassom: false,
    cirurgia: false
  });

  useEffect(() => {
    setAbasMontadas((prev) => (prev[padroesTab] ? prev : { ...prev, [padroesTab]: true }));
  }, [padroesTab]);

  const handleDirtyUltrassom = useCallback((dirty) => {
    setAbasComAlteracoes((prev) => (prev.ultrassom === dirty ? prev : { ...prev, ultrassom: dirty }));
  }, []);

  const handleDirtyCirurgia = useCallback((dirty) => {
    setAbasComAlteracoes((prev) => (prev.cirurgia === dirty ? prev : { ...prev, cirurgia: dirty }));
  }, []);

  return (
    <div className="space-y-4">
      {/* Cabeçalho compacto e unificado do Hub Meus Padrões */}
      <div
        className={`px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl border transition ${
          darkMode ? 'bg-[#0F1C26] border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#00D296]/15 text-[#00D296] flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight leading-tight">
                Meus Padrões
              </h2>
              <p
                className={`text-xs truncate mt-0.5 ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Diagramação, tipografia, assinatura e estrutura com pré-visualização A4 ao vivo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            {/* Seletor Segmentado: Ultrassom vs Cirurgia */}
            <div
              className={`p-1 rounded-xl border inline-flex items-center gap-1 ${
                darkMode
                  ? 'bg-[#0A141D] border-slate-800'
                  : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setPadroesTab('ultrassom')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                  padroesTab === 'ultrassom'
                    ? 'bg-[#00D296] text-[#062E2B] shadow-xs'
                    : darkMode
                    ? 'text-slate-300 hover:text-white hover:bg-white/5'
                    : 'text-slate-600 hover:text-[#0A141D] hover:bg-white/70'
                }`}
              >
                <UltrasoundIcon className="w-3.5 h-3.5" />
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
                onClick={() => setPadroesTab('cirurgia')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                  padroesTab === 'cirurgia'
                    ? 'bg-[#00D296] text-[#062E2B] shadow-xs'
                    : darkMode
                    ? 'text-slate-300 hover:text-white hover:bg-white/5'
                    : 'text-slate-600 hover:text-[#0A141D] hover:bg-white/70'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Relatório Cirúrgico</span>
                {abasComAlteracoes.cirurgia && (
                  <span
                    title="Alterações não salvas"
                    className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                  />
                )}
              </button>
            </div>

            {onOpenPerfilMarca && (
              <button
                type="button"
                onClick={onOpenPerfilMarca}
                className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  darkMode
                    ? 'bg-[#0A141D] border-slate-700 text-slate-200 hover:border-[#00D296] hover:text-[#00D296]'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0D5C56] hover:text-[#0D5C56]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 text-[#00D296]" />
                <span>Marca & Logo</span>
                <ArrowUpRight className="w-3 h-3 opacity-70" />
              </button>
            )}
          </div>
        </div>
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
    </div>
  );
}
