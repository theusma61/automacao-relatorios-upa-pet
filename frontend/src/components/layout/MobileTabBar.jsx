import React from 'react';
import { Home, FileText, Clock, Settings, Wallet } from 'lucide-react';

export default function MobileTabBar({ activeNav, setActiveNav, newUiEnabled = false }) {
  if (newUiEnabled) {
    const items = [
      { id: 'inicio', label: 'Início', icon: Home, active: activeNav === 'inicio' },
      {
        id: 'ultrassom',
        label: 'Laudos',
        icon: FileText,
        active: activeNav === 'ultrassom' || activeNav === 'relatorio'
      },
      { id: 'historico', label: 'Histórico', icon: Clock, active: activeNav === 'historico' },
      { id: 'volante', label: 'Volante', icon: Wallet, active: activeNav === 'volante' },
      {
        id: 'configuracoes',
        label: 'Ajustes',
        icon: Settings,
        active: activeNav === 'configuracoes' || activeNav === 'meus-padroes'
      }
    ];

    return (
      <nav
        translate="no"
        aria-label="Navegação principal mobile"
        className="notranslate border-t border-vetaro-border bg-vetaro-surface/95 backdrop-blur-md pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] px-2 grid grid-cols-5 items-center gap-1 transition-colors"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={item.active ? 'page' : undefined}
              onClick={() => setActiveNav(item.id)}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] min-w-0 px-1 rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-vetaro-accent ${
                item.active
                  ? 'text-vetaro-accent'
                  : 'text-vetaro-muted hover:text-vetaro-ink'
              }`}
            >
              <span
                className={`px-3 py-1 rounded-md transition-colors flex items-center justify-center ${
                  item.active ? 'bg-vetaro-accent-soft' : 'bg-transparent'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
              </span>
              <span className="text-[11px] font-medium truncate max-w-full leading-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      translate="no"
      aria-label="Navegação principal mobile"
      className="notranslate border-t border-vetaro-border bg-vetaro-surface py-2.5 px-2 grid grid-cols-3 items-center gap-1 text-xs font-medium text-vetaro-muted"
    >
      <button
        type="button"
        aria-current={activeNav === 'inicio' ? 'page' : undefined}
        onClick={() => setActiveNav('inicio')}
        className={`flex flex-col items-center justify-center gap-1 min-h-[44px] min-w-0 px-1 ${
          activeNav === 'inicio' ? 'text-vetaro-accent font-semibold' : ''
        }`}
      >
        <Home className="w-5 h-5 shrink-0" />
        <span className="truncate max-w-full leading-tight">Início</span>
      </button>
      <button
        type="button"
        aria-current={activeNav === 'historico' ? 'page' : undefined}
        onClick={() => setActiveNav('historico')}
        className={`flex flex-col items-center justify-center gap-1 min-h-[44px] min-w-0 px-1 ${
          activeNav === 'historico' ? 'text-vetaro-accent font-semibold' : ''
        }`}
      >
        <Clock className="w-5 h-5 shrink-0" />
        <span className="truncate max-w-full leading-tight">Histórico</span>
      </button>
      <button
        type="button"
        aria-current={activeNav === 'configuracoes' ? 'page' : undefined}
        onClick={() => setActiveNav('configuracoes')}
        className={`flex flex-col items-center justify-center gap-1 min-h-[44px] min-w-0 px-1 ${
          activeNav === 'configuracoes' ? 'text-vetaro-accent font-semibold' : ''
        }`}
      >
        <Settings className="w-5 h-5 shrink-0" />
        <span className="truncate max-w-full leading-tight">Configurações</span>
      </button>
    </nav>
  );
}
