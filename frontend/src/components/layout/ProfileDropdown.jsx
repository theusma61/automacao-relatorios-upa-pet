import React from 'react';
import {
  User,
  Settings,
  LogOut,
  ShieldCheck,
  LayoutGrid
} from 'lucide-react';
import { PlanBoxIcon, MoonStarIcon } from '../icons/VetaroIcons';

export default function ProfileDropdown({
  isStandalone = false,
  darkMode,
  setDarkMode,
  userProfile,
  activeNav,
  settingsTab,
  onSelectTab,
  newUiEnabled = false,
  onToggleNewUi,
  onOpenAdminModal,
  onLogout
}) {
  const planLabel =
    userProfile.plano === 'CLINICA'
      ? 'Clínica'
      : userProfile.plano === 'PRO'
      ? 'Pro'
      : userProfile.plano === 'SOLO'
      ? 'Solo'
      : 'Degustação';

  return (
    <div
      role="menu"
      onClick={(e) => e.stopPropagation()}
      className={`${
        isStandalone ? 'w-72' : 'absolute right-0 top-12 w-72 z-50'
      } rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink shadow-lg overflow-hidden`}
    >
      {/* Cabeçalho com identificação profissional */}
      <div className="p-4 bg-vetaro-subtle border-b border-vetaro-border-subtle flex items-center gap-3">
        {userProfile.foto ? (
          <img
            src={userProfile.foto}
            alt={userProfile.name}
            className="w-10 h-10 rounded-lg object-cover border border-vetaro-border shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-vetaro-accent text-[var(--vetaro-accent-contrast)] flex items-center justify-center font-mono font-semibold text-sm shrink-0">
            {userProfile.initials || 'VT'}
          </div>
        )}
        <div className="min-w-0 text-left flex-1">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-sm leading-tight truncate text-vetaro-ink">
              {userProfile.name}
            </p>
            <span className="px-1.5 py-0.5 rounded-md font-mono text-[10px] font-medium bg-vetaro-accent-soft text-vetaro-accent shrink-0">
              {planLabel}
            </span>
          </div>
          <p className="text-xs text-vetaro-muted mt-0.5 truncate">
            {userProfile.email}
          </p>
        </div>
      </div>

      {/* Navegação da conta */}
      <div className="p-2 space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => onSelectTab('perfil')}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeNav === 'configuracoes' && settingsTab === 'perfil'
              ? 'bg-vetaro-accent-soft text-vetaro-accent font-semibold'
              : 'text-vetaro-ink hover:bg-vetaro-subtle'
          }`}
        >
          <User className="w-4 h-4 text-vetaro-muted shrink-0" />
          <span>Meu perfil</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => onSelectTab('assinatura')}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeNav === 'configuracoes' && settingsTab === 'assinatura'
              ? 'bg-vetaro-accent-soft text-vetaro-accent font-semibold'
              : 'text-vetaro-ink hover:bg-vetaro-subtle'
          }`}
        >
          <PlanBoxIcon className="w-4 h-4 text-vetaro-muted shrink-0" />
          <span>Plano e assinatura</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => onSelectTab('preferencias')}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeNav === 'configuracoes' && settingsTab === 'preferencias'
              ? 'bg-vetaro-accent-soft text-vetaro-accent font-semibold'
              : 'text-vetaro-ink hover:bg-vetaro-subtle'
          }`}
        >
          <Settings className="w-4 h-4 text-vetaro-muted shrink-0" />
          <span>Configurações</span>
        </button>

        {userProfile.role === 'admin' && onOpenAdminModal && (
          <button
            type="button"
            role="menuitem"
            onClick={onOpenAdminModal}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-vetaro-ink hover:bg-vetaro-subtle transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-vetaro-accent shrink-0" />
            <span>Acessos (Admin)</span>
          </button>
        )}
      </div>

      <div className="border-t border-vetaro-border-subtle p-2 space-y-0.5">
        {onToggleNewUi && (
          <button
            type="button"
            role="switch"
            aria-checked={newUiEnabled}
            onClick={() => onToggleNewUi(!newUiEnabled)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-vetaro-ink hover:bg-vetaro-subtle transition-colors"
          >
            <span className="flex items-center gap-3 min-w-0">
              <LayoutGrid className="w-4 h-4 text-vetaro-muted shrink-0" />
              <span className="truncate">Hub Meus Padrões</span>
            </span>
            <span
              aria-hidden="true"
              className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                newUiEnabled ? 'bg-vetaro-accent' : 'bg-vetaro-border'
              }`}
            >
              <span
                className="w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-150"
                style={{
                  transform: newUiEnabled ? 'translateX(16px)' : 'translateX(0px)'
                }}
              />
            </span>
          </button>
        )}

        <button
          type="button"
          role="switch"
          aria-checked={darkMode}
          onClick={() => setDarkMode(!darkMode)}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-vetaro-ink hover:bg-vetaro-subtle transition-colors"
        >
          <span className="flex items-center gap-3">
            <MoonStarIcon className="w-4 h-4 text-vetaro-muted shrink-0" />
            <span>Sala de Exame (Escuro)</span>
          </span>
          <span
            aria-hidden="true"
            className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
              darkMode ? 'bg-vetaro-accent' : 'bg-vetaro-border'
            }`}
          >
            <span
              className="w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-150"
              style={{
                transform: darkMode ? 'translateX(16px)' : 'translateX(0px)'
              }}
            />
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-vetaro-muted hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sair da conta</span>
        </button>
      </div>
    </div>
  );
}
