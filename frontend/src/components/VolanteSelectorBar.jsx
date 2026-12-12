import React, { useState, useEffect } from 'react';
import { Building2, Wallet } from 'lucide-react';
import { api } from '../services/api';

const STORAGE_KEY = 'vetaro_ultima_clinica_parceira';

export default function VolanteSelectorBar({
  tipo = 'ultrassom',
  value = { clinicaParceiraId: '', valorExame: '', quemPagou: 'CLINICA' },
  onChange,
  embedded = false,
  onClinicasLoaded
}) {
  const [clinicas, setClinicas] = useState([]);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    let ativo = true;
    api
      .listarClinicasParceiras()
      .then((res) => {
        if (!ativo) return;
        const lista = Array.isArray(res?.clinicas) ? res.clinicas : [];
        setClinicas(lista);
        setCarregado(true);
        if (onClinicasLoaded) onClinicasLoaded(lista);

        // Restaura última clínica usada no plantão se o campo ainda estiver vazio
        if (lista.length > 0 && !value?.clinicaParceiraId && onChange) {
          try {
            const ultimaId = localStorage.getItem(STORAGE_KEY) || '';
            const match = lista.find((c) => c.id === ultimaId);
            if (match) {
              const padrao =
                tipo === 'cirurgia'
                  ? match.valorPadraoCirurgia
                  : match.valorPadraoUltrassom;
              onChange({
                clinicaParceiraId: match.id,
                valorExame: padrao > 0 ? String(padrao) : '',
                quemPagou: value?.quemPagou || 'CLINICA'
              });
            }
          } catch (_) {}
        }
      })
      .catch(() => {
        if (ativo) {
          setCarregado(true);
          if (onClinicasLoaded) onClinicasLoaded([]);
        }
      });
    return () => {
      ativo = false;
    };
  }, [tipo]);

  const clinicaAtual = clinicas.find((c) => c.id === value?.clinicaParceiraId) || null;
  const valorNum = Number(String(value?.valorExame || '').replace(',', '.')) || 0;
  const repassePct = Number(clinicaAtual?.percentualRepasse || 0);
  const repasseEstimado =
    value?.quemPagou === 'TUTOR' && valorNum > 0 && repassePct > 0
      ? ((valorNum * repassePct) / 100).toFixed(2).replace('.', ',')
      : null;

  const handleSelectClinica = (novaId) => {
    try {
      if (novaId) localStorage.setItem(STORAGE_KEY, novaId);
      else localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}

    const encontrada = clinicas.find((c) => c.id === novaId);
    const valorPadrao = encontrada
      ? tipo === 'cirurgia'
        ? encontrada.valorPadraoCirurgia
        : encontrada.valorPadraoUltrassom
      : 0;

    if (onChange) {
      onChange({
        clinicaParceiraId: novaId,
        valorExame: valorPadrao > 0 ? String(valorPadrao) : '',
        quemPagou: value?.quemPagou || 'CLINICA'
      });
    }
  };

  if (!carregado || clinicas.length === 0) return null;

  return (
    <div
      className={
        embedded
          ? 'pt-3 border-t border-vetaro-border-subtle text-vetaro-ink'
          : 'mt-4 rounded-xl border border-vetaro-border bg-vetaro-subtle p-3.5 text-vetaro-ink'
      }
    >
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent font-medium inline-flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" />
            Modo Volante (opcional)
          </span>
          {clinicaAtual?.usarIdentidadePropria && (
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-vetaro-accent-soft text-vetaro-accent">
              Logo da clínica ativa no PDF
            </span>
          )}
        </div>
      )}

      {embedded && clinicaAtual?.usarIdentidadePropria && (
        <div className="flex justify-end mb-2">
          <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-vetaro-accent-soft text-vetaro-accent">
            Logo da clínica ativa no PDF
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
        <div className="sm:col-span-5">
          <select
            aria-label="Selecionar clínica parceira"
            value={value?.clinicaParceiraId || ''}
            onChange={(e) => handleSelectClinica(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-ink outline-none focus:border-vetaro-accent transition-colors"
          >
            <option value="">Atendimento particular / Sem clínica</option>
            {clinicas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3 relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-vetaro-muted">
            R$
          </span>
          <input
            type="text"
            inputMode="decimal"
            aria-label="Valor do exame"
            value={value?.valorExame || ''}
            onChange={(e) =>
              onChange && onChange({ ...value, valorExame: e.target.value })
            }
            placeholder="Valor"
            className="w-full pl-8 pr-3 py-2 rounded-lg font-mono text-xs tabular-nums font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-ink placeholder:text-vetaro-muted/70 outline-none focus:border-vetaro-accent transition-colors"
          />
        </div>

        <div
          role="group"
          aria-label="Responsável pelo pagamento"
          className="sm:col-span-4 flex p-0.5 rounded-lg border border-vetaro-border bg-vetaro-surface"
        >
          <button
            type="button"
            aria-pressed={(value?.quemPagou || 'CLINICA') === 'CLINICA'}
            onClick={() => onChange && onChange({ ...value, quemPagou: 'CLINICA' })}
            className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors ${
              (value?.quemPagou || 'CLINICA') === 'CLINICA'
                ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                : 'text-vetaro-muted hover:text-vetaro-ink'
            }`}
          >
            Clínica paga
          </button>
          <button
            type="button"
            aria-pressed={value?.quemPagou === 'TUTOR'}
            onClick={() => onChange && onChange({ ...value, quemPagou: 'TUTOR' })}
            className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors ${
              value?.quemPagou === 'TUTOR'
                ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                : 'text-vetaro-muted hover:text-vetaro-ink'
            }`}
          >
            Tutor pagou
          </button>
        </div>
      </div>

      {repasseEstimado && (
        <p className="mt-2 font-mono text-[11px] tabular-nums text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
          <Wallet className="w-3.5 h-3.5 shrink-0" />
          <span>
            Repasse automático para {clinicaAtual?.nome}: R$ {repasseEstimado} ({repassePct}%)
          </span>
        </p>
      )}
    </div>
  );
}
