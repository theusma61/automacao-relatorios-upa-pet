import React from 'react';
import { Bell, ChevronDown, Cpu, FlaskConical, Moon, Sun } from 'lucide-react';
import ProfileDropdown from './ProfileDropdown';

function getPageHeaderCopy(activeNav, greetingName) {
  switch (activeNav) {
    case 'ultrassom':
      return {
        eyebrow: 'Vetaro Studio · Diagnóstico por imagem',
        title: 'Laudo de Ultrassom',
        subtitle: 'Envie as capturas do aparelho para gerar e revisar no seu padrão.'
      };
    case 'relatorio':
      return {
        eyebrow: 'Vetaro Studio · Cirurgia',
        title: 'Relatório Cirúrgico',
        subtitle: 'Digite, dite ou anexe a ficha para estruturar no seu padrão oficial.'
      };
    case 'historico':
      return {
        eyebrow: 'Arquivo clínico',
        title: 'Histórico de Documentos',
        subtitle: 'Consulte, baixe em PDF ou Word e acompanhe links enviados.'
      };
    case 'meus-padroes':
      return {
        eyebrow: 'Personalização técnica',
        title: 'Meus Padrões',
        subtitle: 'Defina ordem dos órgãos, estilo textual, cabeçalho e modelos.'
      };
    case 'volante':
      return {
        eyebrow: 'Rotina volante',
        title: 'Clínicas & Financeiro',
        subtitle: 'Controle clínicas parceiras, repasses e extratos mensais em PDF.'
      };
    case 'configuracoes':
      return {
        eyebrow: 'Conta e preferências',
        title: 'Configurações',
        subtitle: 'Dados profissionais, assinatura e preferências do sistema.'
      };
    case 'inicio':
    default:
      return {
        eyebrow: 'Bancada clínica',
        title: `Olá, ${greetingName}`,
        subtitle: 'Inicie um novo exame ou retome seus documentos recentes.'
      };
  }
}

export default function TopHeader({
  darkMode,
  setDarkMode,
  userProfile,
  activeNav,
  settingsTab,
  profileMenuOpen,
  setProfileMenuOpen,
  onSelectTab,
  onOpenAdminModal,
  onLogout,
  onBellClick,
  newUiEnabled = false,
  onToggleNewUi,
  localMockState = null,
  onToggleLocalMock,
  compact = false
}) {
  const headerCopy = getPageHeaderCopy(activeNav, userProfile.greetingName);

  return (
    <header
      className={`flex items-start justify-between gap-4 pb-6 border-b border-vetaro-border ${
        compact ? 'mb-6' : 'mb-8'
      } relative`}
    >
      <div className="min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-vetaro-accent mb-1">
          {headerCopy.eyebrow}
        </p>
        <h1
          className={`font-serif ${
            compact ? 'text-2xl' : 'text-3xl'
          } font-normal tracking-[-0.02em] leading-tight text-vetaro-ink truncate`}
        >
          {headerCopy.title}
        </h1>
        <p className="text-xs sm:text-sm text-vetaro-muted mt-1 leading-relaxed">
          {headerCopy.subtitle}
        </p>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 relative pt-1">
        {localMockState?.disponivel && onToggleLocalMock && (
          <button
            type="button"
            disabled={localMockState.salvando}
            onClick={onToggleLocalMock}
            title={
              localMockState.ativo
                ? 'Modo Simulação Local ativo (0 tokens). Clique para ativar chamadas reais à IA Gemini.'
                : 'IA Real Gemini ativa neste ambiente local (consome tokens). Clique para voltar à simulação de 0 tokens.'
            }
            className={`px-3 py-2 rounded-lg border font-mono text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 ${
              localMockState.ativo
                ? 'bg-vetaro-accent-soft border-vetaro-accent/40 text-vetaro-accent hover:border-vetaro-accent'
                : 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-300 hover:border-amber-500'
            }`}
          >
            {localMockState.ativo ? (
              <>
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Simulação local (0 tokens)</span>
              </>
            ) : (
              <>
                <Cpu className="w-3.5 h-3.5" />
                <span>IA Real (Gemini)</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setDarkMode(!darkMode)}
          aria-label={darkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
          title={darkMode ? 'Modo Claro (Papel Clínico)' : 'Modo Escuro (Sala de Exame)'}
          className="p-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onBellClick}
          aria-label="Notificações"
          title="Notificações"
          className="p-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
        >
          <Bell className="w-4 h-4" />
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-vetaro-signal"
          />
        </button>

        <button
          type="button"
          aria-expanded={profileMenuOpen}
          aria-haspopup="menu"
          onClick={(e) => {
            e.stopPropagation();
            setProfileMenuOpen(!profileMenuOpen);
          }}
          className="pl-1.5 pr-2.5 py-1 rounded-lg border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-subtle transition-colors flex items-center gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
        >
          {userProfile.foto ? (
            <img
              src={userProfile.foto}
              alt={userProfile.name}
              className="w-7 h-7 rounded-md object-cover border border-vetaro-border"
            />
          ) : (
            <div className="w-7 h-7 rounded-md bg-vetaro-accent text-[var(--vetaro-accent-contrast)] flex items-center justify-center font-mono text-xs font-semibold">
              {userProfile.initials || 'VT'}
            </div>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-vetaro-muted transition-transform duration-150 ${
              profileMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {profileMenuOpen && (
          <ProfileDropdown
            isStandalone={false}
            darkMode={darkMode}
            setDarkMode={setDarkMode}
            userProfile={userProfile}
            activeNav={activeNav}
            settingsTab={settingsTab}
            onSelectTab={onSelectTab}
            newUiEnabled={newUiEnabled}
            onToggleNewUi={onToggleNewUi}
            onOpenAdminModal={onOpenAdminModal}
            onLogout={onLogout}
          />
        )}
      </div>
    </header>
  );
}
