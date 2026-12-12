import React, { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';

export default function AdminUsersModal({ isOpen, onClose, onToast }) {
  const dialogRef = useRef(null);
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(false);
  const [usarHydrogenPago, setUsarHydrogenPago] = useState(true);
  const [salvandoIa, setSalvandoIa] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      if (isOpen) onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [isOpen, onClose]);

  const carregarUsuarios = async () => {
    setLoading(true);
    try {
      const res = await api.getAdminUsuarios();
      if (res && Array.isArray(res.usuarios)) {
        setUsuarios(res.usuarios);
      }
    } catch (err) {
      onToast('Aviso ao carregar usuários: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      carregarUsuarios();
      api
        .getAdminIaConfig()
        .then((res) => {
          if (res && typeof res.usarHydrogenPago === 'boolean') {
            setUsarHydrogenPago(res.usarHydrogenPago);
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  const handleToggleHydrogen = async () => {
    const proximo = !usarHydrogenPago;
    setSalvandoIa(true);
    try {
      const res = await api.updateAdminIaConfig(proximo);
      setUsarHydrogenPago(Boolean(res?.usarHydrogenPago));
      onToast(
        proximo
          ? 'Gemini 4 Hydrogen ativado como 1º modelo da chave paga (fallback: 3.8 Flash).'
          : 'Gemini 4 Hydrogen desativado. Chave paga usando apenas Gemini 3.8 Flash.'
      );
    } catch (err) {
      onToast('Erro ao atualizar modelo de IA: ' + err.message);
    } finally {
      setSalvandoIa(false);
    }
  };

  const handleRoleChange = async (email, novoCargo) => {
    try {
      await api.updateAdminUserRole(email, novoCargo);
      onToast(`Permissões de ${email} atualizadas para: ${novoCargo}.`);
      await carregarUsuarios();
    } catch (err) {
      onToast('Erro ao alterar permissão: ' + err.message);
    }
  };

  const handlePlanoChange = async (email, novoPlano) => {
    try {
      await api.updateAdminUserPlano(email, novoPlano);
      onToast(`Licença/Plano de ${email} atualizado para: ${novoPlano}.`);
      await carregarUsuarios();
    } catch (err) {
      onToast('Erro ao alterar plano: ' + err.message);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="admin-users-modal-title"
      {...{ closedby: 'any' }}
      className="vetaro-dialog w-[calc(100%-1.5rem)] max-w-3xl rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink p-0 shadow-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-vetaro-border bg-vetaro-subtle flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent">
            Administração · Governança
          </p>
          <h1
            id="admin-users-modal-title"
            className="font-serif text-xl font-normal text-vetaro-ink mt-0.5"
          >
            Controle de acessos e licenças
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="Fechar controle de acessos"
          className="p-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto vetaro-scrollbar">
        {/* Toggle do motor de IA na chave paga */}
        <div className="p-4 rounded-lg border border-vetaro-border bg-vetaro-subtle flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-vetaro-ink">
                Gemini 4 Hydrogen na chave paga
              </p>
              <span
                className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-medium ${
                  usarHydrogenPago
                    ? 'bg-vetaro-accent-soft text-vetaro-accent'
                    : 'bg-vetaro-surface border border-vetaro-border text-vetaro-muted'
                }`}
              >
                {usarHydrogenPago ? 'ATIVO' : '3.8 FLASH'}
              </span>
            </div>
            <p className="text-xs text-vetaro-muted mt-1">
              {usarHydrogenPago
                ? 'Chave paga tenta gemini-4-hydrogen primeiro (fallback para gemini-3.8-flash).'
                : 'Desativado: chave paga chama diretamente gemini-3.8-flash.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={usarHydrogenPago}
            disabled={salvandoIa}
            onClick={handleToggleHydrogen}
            aria-label="Alternar Gemini 4 Hydrogen na chave paga"
            className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 disabled:opacity-50 ${
              usarHydrogenPago ? 'bg-vetaro-accent' : 'bg-vetaro-border'
            }`}
          >
            <span
              className="w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
              style={{ transform: usarHydrogenPago ? 'translateX(16px)' : 'translateX(0px)' }}
            />
          </button>
        </div>

        {/* Tabela de Usuários */}
        <div className="rounded-lg border border-vetaro-border overflow-x-auto">
          {loading ? (
            <div className="py-10 text-center text-xs text-vetaro-muted">
              Carregando usuários...
            </div>
          ) : usuarios.length === 0 ? (
            <div className="py-10 text-center text-xs text-vetaro-muted">
              Nenhum usuário listado ou sessão em modo demonstração.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-vetaro-border bg-vetaro-subtle font-mono text-[11px] uppercase tracking-wider text-vetaro-muted">
                  <th className="py-2.5 px-3.5 font-medium">Usuário</th>
                  <th className="py-2.5 px-3.5 font-medium">E-mail</th>
                  <th className="py-2.5 px-3.5 font-medium">Cargo</th>
                  <th className="py-2.5 px-3.5 font-medium">Licença / Cota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vetaro-border-subtle bg-vetaro-surface">
                {usuarios.map((u) => {
                  const planoAtual = (
                    u.plano || (u.role === 'admin' ? 'ILIMITADO' : 'GRATUITO')
                  ).toUpperCase();
                  return (
                    <tr key={u.email} className="hover:bg-vetaro-subtle/60 transition-colors">
                      <td className="py-2.5 px-3.5 font-medium text-vetaro-ink">{u.nome}</td>
                      <td className="py-2.5 px-3.5 text-vetaro-muted font-mono text-[11px]">
                        {u.email}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <select
                          aria-label={`Cargo de ${u.nome}`}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.email, e.target.value)}
                          className="text-xs border border-vetaro-border bg-vetaro-bg text-vetaro-ink rounded-lg px-2 py-1.5 font-medium focus:outline-none focus:border-vetaro-accent"
                        >
                          <option value="admin">Administrador (Total)</option>
                          <option value="veterinario">Veterinário (Gera laudos)</option>
                          <option value="assistente">Assistente (Consulta)</option>
                          <option value="pendente">Suspensa (Somente Consulta)</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3.5">
                        <select
                          aria-label={`Plano de ${u.nome}`}
                          value={planoAtual}
                          onChange={(e) => handlePlanoChange(u.email, e.target.value)}
                          className={`text-xs border rounded-lg px-2 py-1.5 font-medium focus:outline-none focus:border-vetaro-accent ${
                            planoAtual === 'ILIMITADO' || u.role === 'admin'
                              ? 'bg-vetaro-accent-soft border-vetaro-accent/40 text-vetaro-accent'
                              : 'bg-vetaro-bg border-vetaro-border text-vetaro-ink'
                          }`}
                        >
                          <option value="ILIMITADO">Ilimitado (Licença Admin)</option>
                          <option value="CLINICA">Clínica &amp; Hosp (350 laudos)</option>
                          <option value="PRO">Especialista Pro (150 laudos)</option>
                          <option value="SOLO">Solo / Volante (40 laudos)</option>
                          <option value="GRATUITO">Degustação (5 laudos)</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="px-6 py-4 border-t border-vetaro-border bg-vetaro-subtle flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors"
        >
          Fechar
        </button>
      </div>
    </dialog>
  );
}
