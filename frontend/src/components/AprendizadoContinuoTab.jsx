import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  GitCompareArrows,
  RefreshCw,
  Check,
  Pause,
  Play,
  EyeOff,
  Edit3,
  Trash2,
  ChevronDown,
  ChevronRight,
  X,
  ArrowRight
} from 'lucide-react';
import { api } from '../services/api';

const LABELS_CATEGORIA = {
  TERMINOLOGIA: 'Terminologia',
  DIAG_DIF: 'Diag. Diferencial',
  DESCRICAO_NORMAL: 'Normalidade',
  DESCRICAO_AJUSTE: 'Ajuste de Redação'
};

const LABELS_STATUS = {
  ATIVA: 'Ativa na IA',
  EM_OBSERVACAO: 'Em observação',
  PAUSADA: 'Pausada',
  IGNORADA: 'Ignorada'
};

const FILTROS_STATUS = [
  { id: 'TODAS', label: 'Todas' },
  { id: 'ATIVA', label: 'Ativas na IA' },
  { id: 'EM_OBSERVACAO', label: 'Em observação' },
  { id: 'PAUSADA', label: 'Pausadas' },
  { id: 'IGNORADA', label: 'Ignoradas' }
];

function formatarDataCurta(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export default function AprendizadoContinuoTab({ onToast }) {
  const [preferencias, setPreferencias] = useState([]);
  const [resumo, setResumo] = useState({
    ativas: 0,
    emObservacao: 0,
    pausadas: 0,
    ignoradas: 0,
    totalExamesEditados: 0,
    limiarAtivacao: 3
  });
  const [carregando, setCarregando] = useState(true);
  const [reanalisando, setReanalisando] = useState(false);
  const [processandoId, setProcessandoId] = useState(null);

  const [filtroStatus, setFiltroStatus] = useState('TODAS');
  const [filtroCategoria, setFiltroCategoria] = useState('TODAS');
  const [filtroOrgao, setFiltroOrgao] = useState('TODOS');

  const [evidenciasAbertas, setEvidenciasAbertas] = useState({});
  const [editandoId, setEditandoId] = useState(null);
  const [textoInstrucaoEdit, setTextoInstrucaoEdit] = useState('');

  const carregarDados = useCallback(async () => {
    setCarregando(true);
    try {
      const res = await api.getAprendizadoLaudo(true);
      if (res?.sucesso) {
        setPreferencias(Array.isArray(res.preferencias) ? res.preferencias : []);
        if (res.resumo) setResumo(res.resumo);
      }
    } catch (err) {
      if (onToast) onToast('Erro ao carregar aprendizado contínuo: ' + err.message, 'error');
    } finally {
      setCarregando(false);
    }
  }, [onToast]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const handleReanalisar = async () => {
    if (reanalisando) return;
    setReanalisando(true);
    try {
      const res = await api.reanalisarAprendizadoLaudo();
      if (res?.sucesso) {
        setPreferencias(Array.isArray(res.preferencias) ? res.preferencias : []);
        if (res.resumo) setResumo(res.resumo);
        const total = res.resultado?.totalPadroes || 0;
        const ativas = res.resultado?.totalAtivas || 0;
        if (onToast) {
          onToast(`Histórico reanalisado: ${ativas} preferência(s) ativa(s) e ${total} padrão(ões) detectado(s).`);
        }
      }
    } catch (err) {
      if (onToast) onToast('Erro ao reanalisar histórico: ' + err.message, 'error');
    } finally {
      setReanalisando(false);
    }
  };

  const handleAtualizarStatus = async (pref, novoStatus) => {
    if (!pref?.id || processandoId) return;
    setProcessandoId(pref.id);
    try {
      const res = await api.atualizarPreferenciaAprendida(pref.id, { status: novoStatus });
      if (res?.sucesso) {
        await carregarDados();
        if (onToast) {
          if (novoStatus === 'ATIVA') onToast('Preferência ativada nas instruções da IA.');
          else if (novoStatus === 'PAUSADA') onToast('Preferência pausada.');
          else if (novoStatus === 'IGNORADA') onToast('Padrão marcado como ignorado.');
        }
      }
    } catch (err) {
      if (onToast) onToast('Erro ao atualizar preferência: ' + err.message, 'error');
    } finally {
      setProcessandoId(null);
    }
  };

  const handleIniciarEdicao = (pref) => {
    setEditandoId(pref.id);
    setTextoInstrucaoEdit(pref.instrucaoCustom || pref.instrucaoPrompt || '');
  };

  const handleSalvarInstrucao = async (pref) => {
    if (!pref?.id || processandoId) return;
    setProcessandoId(pref.id);
    try {
      const textoLimpo = textoInstrucaoEdit.trim();
      const igualAoPadrao = textoLimpo === String(pref.instrucaoPrompt || '').trim();
      const res = await api.atualizarPreferenciaAprendida(pref.id, {
        instrucaoCustom: igualAoPadrao ? '' : textoLimpo
      });
      if (res?.sucesso) {
        setEditandoId(null);
        setTextoInstrucaoEdit('');
        await carregarDados();
        if (onToast) onToast('Instrução da preferência atualizada.');
      }
    } catch (err) {
      if (onToast) onToast('Erro ao salvar instrução: ' + err.message, 'error');
    } finally {
      setProcessandoId(null);
    }
  };

  const handleExcluir = async (pref) => {
    if (!pref?.id || processandoId) return;
    setProcessandoId(pref.id);
    try {
      const res = await api.excluirPreferenciaAprendida(pref.id);
      if (res?.sucesso) {
        await carregarDados();
        if (onToast) onToast('Preferência removida.');
      }
    } catch (err) {
      if (onToast) onToast('Erro ao excluir preferência: ' + err.message, 'error');
    } finally {
      setProcessandoId(null);
    }
  };

  const orgaosDisponiveis = useMemo(() => {
    const setOrgs = new Set();
    for (const p of preferencias) {
      if (p.orgao) setOrgs.add(p.orgao);
    }
    return Array.from(setOrgs).sort((a, b) => {
      if (a === 'GERAL') return -1;
      if (b === 'GERAL') return 1;
      return a.localeCompare(b, 'pt-BR');
    });
  }, [preferencias]);

  const preferenciasFiltradas = useMemo(() => {
    return preferencias.filter((p) => {
      if (filtroStatus !== 'TODAS' && p.status !== filtroStatus) return false;
      if (filtroCategoria !== 'TODAS' && p.categoria !== filtroCategoria) return false;
      if (filtroOrgao !== 'TODOS' && p.orgao !== filtroOrgao) return false;
      return true;
    });
  }, [preferencias, filtroStatus, filtroCategoria, filtroOrgao]);

  const contagemPorStatus = useMemo(() => ({
    TODAS: preferencias.length,
    ATIVA: resumo.ativas || 0,
    EM_OBSERVACAO: resumo.emObservacao || 0,
    PAUSADA: resumo.pausadas || 0,
    IGNORADA: resumo.ignoradas || 0
  }), [preferencias.length, resumo]);

  return (
    <div className="space-y-5 pb-16">
      {/* Cabeçalho Editorial & Barra de Ações */}
      <section className="rounded-xl border border-vetaro-border bg-vetaro-surface p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-vetaro-accent">
              <GitCompareArrows className="w-4 h-4 shrink-0" />
              <span>Calibragem contínua por histórico de edições</span>
            </div>
            <h2 className="font-serif text-xl sm:text-2xl font-medium tracking-tight text-vetaro-ink leading-tight">
              Aprendizado da IA pelos seus ajustes no Studio
            </h2>
            <p className="text-xs sm:text-sm text-vetaro-muted leading-relaxed">
              Sempre que você edita e recompila um laudo no Vetaro Studio, o sistema compara o texto original da IA com a sua versão final por órgão. Padrões repetidos em{' '}
              <span className="font-mono tabular-nums font-semibold text-vetaro-ink">
                {resumo.limiarAtivacao || 3}+
              </span>{' '}
              exames distintos passam a orientar automaticamente os próximos laudos.
            </p>
          </div>

          <button
            type="button"
            onClick={handleReanalisar}
            disabled={reanalisando}
            className="px-4 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle hover:border-vetaro-accent text-vetaro-ink text-xs font-semibold inline-flex items-center justify-center gap-2 transition shrink-0 self-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-vetaro-accent ${reanalisando ? 'animate-spin' : ''}`} />
            <span>{reanalisando ? 'Analisando histórico...' : 'Reanalisar histórico'}</span>
          </button>
        </div>

        {/* Faixa de Métricas com Divisórias Finas */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-vetaro-border-subtle border border-vetaro-border-subtle rounded-lg bg-vetaro-subtle">
          <div className="px-4 py-3 flex items-center justify-between sm:block">
            <span className="text-[11px] font-medium text-vetaro-muted">Preferências ativas na IA</span>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-lg sm:text-xl font-semibold text-vetaro-ink">
                {resumo.ativas || 0}
              </span>
              {(resumo.ativas || 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-vetaro-accent">
                  <span className="w-1.5 h-1.5 rounded-full bg-vetaro-signal" />
                  Em uso nos prompts
                </span>
              )}
            </div>
          </div>

          <div className="px-4 py-3 flex items-center justify-between sm:block">
            <span className="text-[11px] font-medium text-vetaro-muted">Em observação (2/3 exames)</span>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-lg sm:text-xl font-semibold text-vetaro-ink">
                {resumo.emObservacao || 0}
              </span>
              <span className="text-[11px] text-vetaro-muted">Aguardando 3ª ocorrência</span>
            </div>
          </div>

          <div className="px-4 py-3 flex items-center justify-between sm:block">
            <span className="text-[11px] font-medium text-vetaro-muted">Exames editados analisados</span>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-lg sm:text-xl font-semibold text-vetaro-ink">
                {resumo.totalExamesEditados || 0}
              </span>
              <span className="text-[11px] text-vetaro-muted">Laudos recompilados</span>
            </div>
          </div>
        </div>
      </section>

      {/* Filtros & Lista Editorial */}
      <section className="rounded-xl border border-vetaro-border bg-vetaro-surface overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-vetaro-border bg-vetaro-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Pills de Status */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status">
            {FILTROS_STATUS.map((f) => {
              const ativo = filtroStatus === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltroStatus(f.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent ${
                    ativo
                      ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                      : 'bg-vetaro-surface border border-vetaro-border text-vetaro-muted hover:text-vetaro-ink'
                  }`}
                >
                  <span>{f.label}</span>
                  <span className={`font-mono tabular-nums text-[11px] ${ativo ? 'opacity-90' : 'text-vetaro-muted'}`}>
                    {contagemPorStatus[f.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selects de Categoria e Órgão */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por categoria"
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs border border-vetaro-border bg-vetaro-surface text-vetaro-ink focus:outline-none focus:border-vetaro-accent"
            >
              <option value="TODAS">Todas as categorias</option>
              <option value="TERMINOLOGIA">Terminologia</option>
              <option value="DIAG_DIF">Diag. Diferencial</option>
              <option value="DESCRICAO_NORMAL">Normalidade</option>
              <option value="DESCRICAO_AJUSTE">Ajuste de Redação</option>
            </select>

            <select
              aria-label="Filtrar por órgão"
              value={filtroOrgao}
              onChange={(e) => setFiltroOrgao(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs border border-vetaro-border bg-vetaro-surface text-vetaro-ink focus:outline-none focus:border-vetaro-accent"
            >
              <option value="TODOS">Todos os órgãos</option>
              {orgaosDisponiveis.map((org) => (
                <option key={org} value={org}>
                  {org === 'GERAL' ? 'GERAL (Todos os órgãos)' : org}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Conteúdo da Lista */}
        {carregando ? (
          <div className="p-10 text-center space-y-2.5">
            <div className="w-6 h-6 rounded-full border-2 border-vetaro-accent border-t-transparent animate-spin mx-auto" />
            <p className="text-xs text-vetaro-muted">Carregando padrões detectados...</p>
          </div>
        ) : preferenciasFiltradas.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-3 max-w-lg mx-auto">
            <div className="w-10 h-10 rounded-lg border border-vetaro-border bg-vetaro-subtle text-vetaro-accent flex items-center justify-center mx-auto">
              <GitCompareArrows className="w-5 h-5" />
            </div>
            <h3 className="font-serif text-lg font-medium text-vetaro-ink">
              {preferencias.length === 0
                ? 'Nenhum padrão recorrente detectado ainda'
                : 'Nenhuma preferência corresponde aos filtros selecionados'}
            </h3>
            <p className="text-xs text-vetaro-muted leading-relaxed">
              {preferencias.length === 0
                ? 'À medida que você editar laudos gerados pela IA no Vetaro Studio e clicar em Salvar/Recompilar, correções repetidas em 2 exames entram em observação e, a partir de 3 exames distintos, passam a orientar os próximos laudos.'
                : 'Altere o filtro de status, categoria ou órgão para visualizar outros padrões registrados.'}
            </p>
            {preferencias.length === 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleReanalisar}
                  disabled={reanalisando}
                  className="px-4 py-2 rounded-lg bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${reanalisando ? 'animate-spin' : ''}`} />
                  <span>Reanalisar histórico de edições</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-vetaro-border-subtle">
            {preferenciasFiltradas.map((pref) => {
              const isAtiva = pref.status === 'ATIVA';
              const isObservacao = pref.status === 'EM_OBSERVACAO';
              const isPausada = pref.status === 'PAUSADA';
              const isIgnorada = pref.status === 'IGNORADA';
              const evidencias = Array.isArray(pref.exemplosJson) ? pref.exemplosJson : [];
              const aberta = Boolean(evidenciasAbertas[pref.id]);
              const emEdicao = editandoId === pref.id;
              const ocupado = processandoId === pref.id;

              return (
                <li key={pref.id} className="p-4 sm:px-5 sm:py-4 space-y-3 hover:bg-vetaro-subtle/60 transition-colors">
                  {/* Linha 1: Metadados + Status + Ocorrências */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-vetaro-subtle border border-vetaro-border text-vetaro-ink">
                        {LABELS_CATEGORIA[pref.categoria] || pref.categoria}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-vetaro-accent-soft text-vetaro-accent">
                        {pref.orgao === 'GERAL' ? 'GERAL' : pref.orgao}
                      </span>
                      {isAtiva && (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border border-vetaro-accent/30 bg-vetaro-accent-soft text-vetaro-accent">
                          <span className="w-1.5 h-1.5 rounded-full bg-vetaro-signal" />
                          <span>{LABELS_STATUS.ATIVA}</span>
                        </span>
                      )}
                      {isObservacao && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                          {LABELS_STATUS.EM_OBSERVACAO}
                        </span>
                      )}
                      {isPausada && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-vetaro-border bg-vetaro-subtle text-vetaro-muted">
                          {LABELS_STATUS.PAUSADA}
                        </span>
                      )}
                      {isIgnorada && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-vetaro-border bg-vetaro-subtle text-vetaro-muted line-through">
                          {LABELS_STATUS.IGNORADA}
                        </span>
                      )}
                      {pref.instrucaoCustom && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-medium border border-vetaro-border text-vetaro-muted">
                          Regra editada
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-vetaro-muted font-mono tabular-nums">
                      <span>
                        {pref.ocorrencias}/{pref.limiarAtivacao || 3} exames
                      </span>
                      <span>Última: {formatarDataCurta(pref.ultimaOcorrenciaEm)}</span>
                    </div>
                  </div>

                  {/* Linha 2: Diff Antes → Depois */}
                  {(pref.padraoAntes || pref.padraoDepois !== null) && (
                    <div className="rounded-lg border border-vetaro-border-subtle bg-vetaro-subtle px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
                      {pref.padraoAntes ? (
                        <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 line-through break-words max-w-full">
                          {pref.padraoAntes}
                        </span>
                      ) : (
                        <span className="text-[11px] text-vetaro-muted italic">Adição ao texto</span>
                      )}
                      <ArrowRight className="w-3.5 h-3.5 text-vetaro-muted shrink-0" />
                      {pref.padraoDepois ? (
                        <span className="px-2 py-0.5 rounded bg-vetaro-accent-soft text-vetaro-accent font-medium break-words max-w-full">
                          {pref.padraoDepois}
                        </span>
                      ) : (
                        <span className="text-[11px] text-vetaro-muted italic">Removido / vazio</span>
                      )}
                    </div>
                  )}

                  {/* Linha 3: Instrução aplicada no prompt (ou editor inline) */}
                  {emEdicao ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={textoInstrucaoEdit}
                        onChange={(e) => setTextoInstrucaoEdit(e.target.value)}
                        aria-label="Instrução personalizada para a IA"
                        className="w-full px-3 py-2 rounded-lg text-xs border border-vetaro-accent bg-vetaro-surface text-vetaro-ink focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditandoId(null);
                            setTextoInstrucaoEdit('');
                          }}
                          className="px-3 py-1.5 rounded-md border border-vetaro-border text-xs font-medium text-vetaro-muted hover:text-vetaro-ink inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancelar</span>
                        </button>
                        <button
                          type="button"
                          disabled={ocupado || !textoInstrucaoEdit.trim()}
                          onClick={() => handleSalvarInstrucao(pref)}
                          className="px-3 py-1.5 rounded-md bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Salvar regra</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-[13px] text-vetaro-ink leading-relaxed">
                      <span className="text-vetaro-muted font-medium">Instrução para a IA: </span>
                      {pref.instrucaoCustom || pref.instrucaoPrompt}
                    </p>
                  )}

                  {/* Linha 4: Evidências & Ações */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div>
                      {evidencias.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEvidenciasAbertas((prev) => ({ ...prev, [pref.id]: !prev[pref.id] }))
                          }
                          className="text-[11px] font-medium text-vetaro-muted hover:text-vetaro-ink inline-flex items-center gap-1 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-vetaro-accent rounded"
                        >
                          {aberta ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>Evidências ({evidencias.length})</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(isObservacao || isPausada || isIgnorada) && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => handleAtualizarStatus(pref, 'ATIVA')}
                          className="px-2.5 py-1 rounded-md border border-vetaro-accent/35 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent text-[11px] font-semibold inline-flex items-center gap-1 transition disabled:opacity-50"
                        >
                          <Play className="w-3 h-3" />
                          <span>{isObservacao ? 'Ativar agora' : 'Reativar'}</span>
                        </button>
                      )}

                      {isAtiva && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => handleAtualizarStatus(pref, 'PAUSADA')}
                          className="px-2.5 py-1 rounded-md border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink text-[11px] font-medium inline-flex items-center gap-1 transition disabled:opacity-50"
                        >
                          <Pause className="w-3 h-3" />
                          <span>Pausar</span>
                        </button>
                      )}

                      {!emEdicao && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => handleIniciarEdicao(pref)}
                          className="px-2.5 py-1 rounded-md border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink text-[11px] font-medium inline-flex items-center gap-1 transition disabled:opacity-50"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Editar regra</span>
                        </button>
                      )}

                      {!isIgnorada && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => handleAtualizarStatus(pref, 'IGNORADA')}
                          className="px-2.5 py-1 rounded-md border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink text-[11px] font-medium inline-flex items-center gap-1 transition disabled:opacity-50"
                        >
                          <EyeOff className="w-3 h-3" />
                          <span>Ignorar</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => handleExcluir(pref)}
                        title="Excluir preferência"
                        aria-label="Excluir preferência"
                        className="p-1.5 rounded-md border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/40 transition disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Drawer de Evidências */}
                  {aberta && evidencias.length > 0 && (
                    <div className="rounded-lg border border-vetaro-border bg-vetaro-surface p-3 space-y-2">
                      <p className="text-[11px] font-semibold text-vetaro-muted uppercase tracking-wider">
                        Exames em que este ajuste ocorreu
                      </p>
                      <div className="divide-y divide-vetaro-border-subtle">
                        {evidencias.map((ev, idx) => (
                          <div key={`${ev.jobId || idx}-${idx}`} className="py-2 first:pt-0 last:pb-0 text-[11px] space-y-1">
                            <div className="flex items-center justify-between gap-2 text-vetaro-muted font-mono tabular-nums">
                              <span>
                                {ev.orgao || pref.orgao} · {ev.jobId}
                              </span>
                              <span>{formatarDataCurta(ev.data)}</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              <div className="p-2 rounded bg-vetaro-subtle border border-vetaro-border-subtle text-vetaro-muted">
                                <span className="font-semibold text-vetaro-ink block mb-0.5">Original IA</span>
                                <span>{ev.antes || '—'}</span>
                              </div>
                              <div className="p-2 rounded bg-vetaro-subtle border border-vetaro-border-subtle text-vetaro-ink">
                                <span className="font-semibold text-vetaro-accent block mb-0.5">Final salvo</span>
                                <span>{ev.depois || '—'}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
