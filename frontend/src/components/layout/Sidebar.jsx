import React from 'react';
import {
  Home,
  FileText,
  Clock,
  Settings,
  HelpCircle,
  Palette,
  ArrowUpRight,
  Wallet
} from 'lucide-react';
import { VetaroLogo, UltrasoundIcon } from '../icons/VetaroIcons';

export default function Sidebar({
  darkMode,
  activeNav,
  setActiveNav,
  compact = false,
  newUiEnabled = false,
  onHelpClick
}) {
  const emissionItems = [
    { id: 'inicio', label: 'Início', icon: Home },
    { id: 'ultrassom', label: 'Ultrassom', icon: UltrasoundIcon },
    { id: 'relatorio', label: 'Cirurgia', icon: FileText }
  ];

  const managementItems = [
    { id: 'historico', label: 'Histórico', icon: Clock },
    ...(newUiEnabled ? [{ id: 'meus-padroes', label: 'Meus Padrões', icon: Palette }] : []),
    { id: 'volante', label: 'Modo Volante', icon: Wallet },
    { id: 'configuracoes', label: 'Configurações', icon: Settings }
  ];

  const renderGroup = (title, items) => (
    <div className="space-y-1">
      {!compact && (
        <p className="px-3 pb-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-vetaro-muted">
          {title}
        </p>
      )}
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeNav === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => setActiveNav(item.id)}
            className={`w-full flex items-center ${
              compact ? 'gap-2.5 px-3 py-2 text-xs' : 'gap-3 px-3 py-2.5 text-sm'
            } rounded-lg font-medium transition-colors relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent ${
              active
                ? 'bg-vetaro-accent-soft text-vetaro-accent font-semibold'
                : 'text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-vetaro-accent"
              />
            )}
            <Icon className={compact ? 'w-4 h-4 shrink-0' : 'w-[18px] h-[18px] shrink-0'} />
            <span className="flex-1 text-left truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <aside
      aria-label="Menu lateral"
      className={`${
        compact ? 'w-52 px-4 py-5' : 'w-64 px-5 py-6'
      } shrink-0 border-r border-vetaro-border bg-vetaro-surface flex flex-col justify-between transition-colors sticky top-0 h-screen overflow-y-auto vetaro-scrollbar`}
    >
      <div className="space-y-7">
        <button
          type="button"
          onClick={() => setActiveNav('inicio')}
          aria-label="Ir para a página inicial"
          className="px-1 inline-flex items-center rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-vetaro-accent"
        >
          <VetaroLogo
            size={compact ? 24 : 28}
            dark={darkMode}
            textSize={compact ? 'text-lg' : 'text-xl'}
          />
        </button>

        <nav aria-label="Navegação principal" className="space-y-6">
          {renderGroup('Emissão', emissionItems)}
          <div className="border-t border-vetaro-border-subtle pt-5">
            {renderGroup('Gestão', managementItems)}
          </div>
        </nav>
      </div>

      <div className="pt-6 border-t border-vetaro-border-subtle space-y-2.5">
        <button
          type="button"
          onClick={onHelpClick}
          className={`w-full flex items-center justify-between ${
            compact ? 'px-3 py-2 text-xs' : 'px-3 py-2.5 text-xs'
          } rounded-lg border border-vetaro-border bg-vetaro-subtle text-vetaro-ink hover:bg-vetaro-bg font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent`}
        >
          <span className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-vetaro-muted shrink-0" />
            <span>Ajuda e suporte</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 text-vetaro-muted shrink-0" />
        </button>
        <p className="font-mono text-[11px] text-vetaro-muted px-1 tabular-nums">
          Vetaro Studio · v2.1
        </p>
      </div>
    </aside>
  );
}
