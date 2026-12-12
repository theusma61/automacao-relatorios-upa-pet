import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Plus,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  MessageCircle,
  CheckCircle2,
  Clock,
  Edit3,
  Trash2,
  RefreshCw,
  ArrowUpRight,
  KeyRound,
  Save,
  Loader2
} from 'lucide-react';
import { api } from '../services/api';
import ClinicaParceiraModal from '../components/modals/ClinicaParceiraModal';

function formatarMoeda(val) {
  return Number(val || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function obterMesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function deslocarMes(mesStr, delta) {
  const [anoStr, mesNumStr] = String(mesStr || obterMesAtual()).split('-');
  const d = new Date(parseInt(anoStr, 10), parseInt(mesNumStr, 10) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function normalizarWhatsApp(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
}

export default function ClinicasFinanceiroPage({
  darkMode = false,
  userProfile,
  setUserProfile,
  onOpenAssinatura,
  onToast
}) {
  const [subTab, setSubTab] = useState('resumo'); // 'resumo' | 'lancamentos' | 'clinicas'
  const [mes, setMes] = useState(obterMesAtual);
  const [filtroClinicaId, setFiltroClinicaId] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('');

  const [loading, setLoading] = useState(true);
  const [clinicas, setClinicas] = useState([]);
  const [metaPlano, setMetaPlano] = useState({
    limiteClinicas: null,
    ativasCount: 0,
    podeExportarPdfOficial: true
  });
  const [resumo, setResumo] = useState({ periodoRotulo: '', totais: {}, porClinica: [] });
  const [lancamentos, setLancamentos] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [clinicaEditando, setClinicaEditando] = useState(null);
  const [quitandoId, setQuitandoId] = useState('');

  const [chavePix, setChavePix] = useState(userProfile?.chavePix || '');
  const [salvandoPix, setSalvandoPix] = useState(false);

  useEffect(() => {
    setChavePix(userProfile?.chavePix || '');
  }, [userProfile?.chavePix]);

  const carregarTudo = useCallback(async () => {
    setLoading(true);
    try {
      const [resClinicas, resResumo, resLanc] = await Promise.all([
        api.listarClinicasParceiras(),
        api.getResumoFinanceiro(mes),
        api.getLancamentosFinanceiros({
          mes,
          clinicaId: filtroClinicaId,
          statusPagamento: filtroStatus
        })
      ]);

      setClinicas(resClinicas?.clinicas || []);
      setMetaPlano({
        plano: resClinicas?.plano || 'GRATUITO',
        limiteClinicas: resClinicas?.limiteClinicas ?? null,
        ativasCount: resClinicas?.ativasCount || 0,
        podeExportarPdfOficial: resClinicas?.podeExportarPdfOficial !== false
      });
      setResumo({
        periodoRotulo: resResumo?.periodoRotulo || mes,
        totais: resResumo?.totais || {},
        porClinica: resResumo?.porClinica || []
      });
      setLancamentos(resLanc?.lancamentos || []);
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao carregar painel financeiro.');
    } finally {
      setLoading(false);
    }
  }, [mes, filtroClinicaId, filtroStatus, onToast]);

  useEffect(() => {
    carregarTudo();
  }, [carregarTudo]);

  const handleSalvarChavePix = async () => {
    setSalvandoPix(true);
    try {
      const fd = new FormData();
      fd.append('chavePix', chavePix.trim());
      const res = await api.updatePerfilProfissional(fd);
      if (setUserProfile && res?.usuario) {
        setUserProfile((prev) => ({ ...prev, chavePix: res.usuario.chavePix }));
      }
      if (onToast) onToast('Chave Pix salva. Ela aparecerá nos extratos de cobrança.');
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao salvar chave Pix.');
    } finally {
      setSalvandoPix(false);
    }
  };

  const handleQuitarPendentes = async (clinicaItem) => {
    if (!clinicaItem?.clinicaId || quitandoId) return;
    setQuitandoId(clinicaItem.clinicaId);
    try {
      const res = await api.quitarPendentesClinica(clinicaItem.clinicaId, {
        mes,
        formaPagamento: 'PIX'
      });
      if (onToast) {
        onToast(`${res.quitados || 0} exame(s) da clínica ${clinicaItem.nome} marcados como pagos.`);
      }
      carregarTudo();
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao quitar pendências.');
    } finally {
      setQuitandoId('');
    }
  };

  const handleCobrarWhatsApp = (clinicaItem) => {
    const phone = normalizarWhatsApp(clinicaItem.whatsapp);
    const liquido = Math.max(
      0,
      Number(clinicaItem.aReceber || 0) - Number(clinicaItem.repassesPendentes || 0)
    );
    const msg = [
      `Olá${clinicaItem.nomeContato ? `, ${clinicaItem.nomeContato}` : ''}! Tudo bem?`,
      `Segue o fechamento de exames realizados na ${clinicaItem.nome} referente a ${resumo.periodoRotulo}:`,
      `• Exames pendentes: ${clinicaItem.qtdPendentes} (${formatarMoeda(clinicaItem.aReceber)})`,
      Number(clinicaItem.repassesPendentes || 0) > 0
        ? `• (-) Repasses à clínica: ${formatarMoeda(clinicaItem.repassesPendentes)}`
        : '',
      `• Total líquido: ${formatarMoeda(liquido)}`,
      chavePix.trim() ? `\nChave Pix para pagamento: ${chavePix.trim()}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleAlternarStatusPagamento = async (item) => {
    const proximo = item.statusPagamento === 'PAGO' ? 'PENDENTE' : 'PAGO';
    try {
      await api.atualizarLancamentoFinanceiro(item.tipo, item.id, { statusPagamento: proximo });
      if (onToast) onToast(`Status alterado para ${proximo}.`);
      carregarTudo();
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao atualizar lançamento.');
    }
  };

  const handleAlternarStatusRepasse = async (item) => {
    const proximo = item.statusRepasse === 'REPASSADO' ? 'PENDENTE' : 'REPASSADO';
    try {
      await api.atualizarLancamentoFinanceiro(item.tipo, item.id, { statusRepasse: proximo });
      if (onToast) onToast(`Repasse marcado como ${proximo}.`);
      carregarTudo();
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao atualizar repasse.');
    }
  };

  const handleDesativarClinica = async (c) => {
    try {
      await api.desativarClinicaParceira(c.id);
      if (onToast) onToast(`Clínica "${c.nome}" desativada.`);
      carregarTudo();
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao desativar clínica.');
    }
  };

  const t = resumo.totais || {};
  const limiteAtingido =
    metaPlano.limiteClinicas !== null && metaPlano.ativasCount >= metaPlano.limiteClinicas;

  const openNewClinicModal = () => {
    setClinicaEditando(null);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Barra de Competência + Ação Primária */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-lg border border-vetaro-border bg-vetaro-surface p-1">
          <button
            type="button"
            onClick={() => setMes((m) => deslocarMes(m, -1))}
            aria-label="Mês anterior"
            title="Mês anterior"
            className="p-1.5 rounded-md text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3 font-mono text-xs font-semibold tabular-nums min-w-[138px] text-center text-vetaro-ink">
            {resumo.periodoRotulo || mes}
          </span>
          <button
            type="button"
            onClick={() => setMes((m) => deslocarMes(m, 1))}
            aria-label="Próximo mês"
            title="Próximo mês"
            className="p-1.5 rounded-md text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={carregarTudo}
            aria-label="Atualizar dados financeiros"
            title="Atualizar dados"
            className="p-2.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={openNewClinicModal}
            className="px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Nova clínica</span>
          </button>
        </div>
      </div>

      {/* Painel Consolidado de KPIs (Ledger 4 colunas com divisórias finas) */}
      <section
        aria-label="Resumo financeiro do mês"
        className="rounded-xl border border-vetaro-border bg-vetaro-surface grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-vetaro-border-subtle overflow-hidden"
      >
        {[
          {
            label: 'Faturado no mês',
            val: formatarMoeda(t.faturado),
            sub: `${t.totalExames || 0} exame(s)`,
            tone: 'text-vetaro-ink'
          },
          {
            label: 'Recebido',
            val: formatarMoeda(t.recebido),
            sub: 'Quitado no período',
            tone: 'text-vetaro-accent'
          },
          {
            label: 'A receber',
            val: formatarMoeda(t.aReceber),
            sub: 'Pendente de pagamento',
            tone: Number(t.aReceber || 0) > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-vetaro-ink'
          },
          {
            label: 'Repasses pendentes',
            val: formatarMoeda(t.repassesPendentes),
            sub: `Líquido: ${formatarMoeda(t.liquidoEstimado)}`,
            tone: 'text-vetaro-ink'
          }
        ].map((kpi) => (
          <div key={kpi.label} className="p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted">
              {kpi.label}
            </p>
            <p className={`font-mono text-lg sm:text-2xl font-semibold tabular-nums ${kpi.tone}`}>
              {kpi.val}
            </p>
            <p className="text-xs text-vetaro-muted font-mono tabular-nums">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {/* Sub-abas Editoriais */}
      <div
        role="tablist"
        aria-label="Seções do Modo Volante"
        className="flex items-center gap-6 border-b border-vetaro-border overflow-x-auto no-scrollbar"
      >
        {[
          { id: 'resumo', label: 'Cobrança por Clínica', count: resumo.porClinica.length },
          { id: 'lancamentos', label: 'Lançamentos', count: lancamentos.length },
          { id: 'clinicas', label: 'Clínicas Parceiras', count: clinicas.length }
        ].map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`pb-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors inline-flex items-center gap-2 -mb-px ${
                active
                  ? 'border-vetaro-accent text-vetaro-ink font-semibold'
                  : 'border-transparent text-vetaro-muted hover:text-vetaro-ink'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${
                  active
                    ? 'bg-vetaro-accent-soft text-vetaro-accent'
                    : 'bg-vetaro-subtle text-vetaro-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-14 flex items-center justify-center gap-2.5 text-sm text-vetaro-muted">
          <Loader2 className="w-4 h-4 animate-spin text-vetaro-accent" />
          <span>Carregando dados financeiros...</span>
        </div>
      ) : (
        <>
          {/* ABA 1: COBRANÇA POR CLÍNICA */}
          {subTab === 'resumo' && (
            <div className="space-y-5">
              {/* Chave Pix rápida */}
              <div className="rounded-xl border border-vetaro-border bg-vetaro-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3">
                  <KeyRound className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5 sm:mt-0" />
                  <div>
                    <p className="text-sm font-semibold text-vetaro-ink">
                      Chave Pix para extratos e cobrança
                    </p>
                    <p className="text-xs text-vetaro-muted mt-0.5">
                      Inserida automaticamente no Extrato PDF e nas mensagens de cobrança pelo WhatsApp.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <label htmlFor="volante-chave-pix" className="sr-only">
                    Chave Pix
                  </label>
                  <input
                    id="volante-chave-pix"
                    type="text"
                    value={chavePix}
                    onChange={(e) => setChavePix(e.target.value)}
                    placeholder="CPF, CNPJ, e-mail ou telefone"
                    className="flex-1 sm:w-64 px-3 py-2 rounded-lg text-xs font-mono bg-vetaro-bg border border-vetaro-border text-vetaro-ink placeholder:text-vetaro-muted/70 focus:outline-none focus:border-vetaro-accent"
                  />
                  <button
                    type="button"
                    disabled={salvandoPix}
                    onClick={handleSalvarChavePix}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{salvandoPix ? 'Salvando...' : 'Salvar'}</span>
                  </button>
                </div>
              </div>

              {resumo.porClinica.length === 0 ? (
                <div className="rounded-xl border border-vetaro-border bg-vetaro-surface p-10 text-center space-y-3">
                  <Building2 className="w-6 h-6 mx-auto text-vetaro-muted" />
                  <p className="text-sm font-semibold text-vetaro-ink">
                    Nenhuma clínica com movimentação neste período
                  </p>
                  <p className="text-xs sm:text-sm text-vetaro-muted max-w-md mx-auto leading-relaxed">
                    Cadastre as clínicas parceiras onde você atende para vincular exames automaticamente, emitir extratos em PDF e cobrar pelo WhatsApp em um clique.
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={openNewClinicModal}
                      className="px-4 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Cadastrar clínica parceira</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-vetaro-border bg-vetaro-surface divide-y divide-vetaro-border-subtle overflow-hidden">
                  {resumo.porClinica.map((c) => (
                    <div
                      key={c.clinicaId}
                      className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="text-base font-semibold text-vetaro-ink">{c.nome}</h3>
                          <span className="font-mono text-[11px] tabular-nums px-2 py-0.5 rounded-md bg-vetaro-subtle border border-vetaro-border text-vetaro-muted">
                            {c.qtdTotal} exame(s)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums">
                          <span className="text-vetaro-muted">
                            Faturado:{' '}
                            <strong className="text-vetaro-ink font-semibold">
                              {formatarMoeda(c.faturado)}
                            </strong>
                          </span>
                          <span
                            className={
                              Number(c.aReceber || 0) > 0
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-vetaro-muted'
                            }
                          >
                            A receber: <strong className="font-semibold">{formatarMoeda(c.aReceber)}</strong>{' '}
                            ({c.qtdPendentes} pend.)
                          </span>
                          {c.repassesPendentes > 0 && (
                            <span className="text-vetaro-muted">
                              Repasse:{' '}
                              <strong className="text-vetaro-ink font-semibold">
                                {formatarMoeda(c.repassesPendentes)}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <a
                          href={api.getUrlExtratoPdfClinica(c.clinicaId, mes)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 text-vetaro-accent" />
                          <span>Extrato PDF</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => handleCobrarWhatsApp(c)}
                          className="px-3 py-2 rounded-lg text-xs font-medium border border-vetaro-accent/40 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent inline-flex items-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Cobrar WhatsApp</span>
                        </button>

                        {c.qtdPendentes > 0 && (
                          <button
                            type="button"
                            disabled={quitandoId === c.clinicaId}
                            onClick={() => handleQuitarPendentes(c)}
                            className="px-3 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {quitandoId === c.clinicaId ? 'Quitando...' : 'Quitar pendentes'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ABA 2: LANÇAMENTOS */}
          {subTab === 'lancamentos' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filtrar por clínica"
                    value={filtroClinicaId}
                    onChange={(e) => setFiltroClinicaId(e.target.value)}
                    className="px-3 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-ink focus:outline-none focus:border-vetaro-accent"
                  >
                    <option value="">Todas as clínicas</option>
                    <option value="particular">Atendimento particular</option>
                    {clinicas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por status de pagamento"
                    value={filtroStatus}
                    onChange={(e) => setFiltroStatus(e.target.value)}
                    className="px-3 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-ink focus:outline-none focus:border-vetaro-accent"
                  >
                    <option value="">Todos os status</option>
                    <option value="PENDENTE">Pendente</option>
                    <option value="PAGO">Pago</option>
                    <option value="ISENTO">Isento / Sem valor</option>
                  </select>
                </div>

                <a
                  href={api.getUrlExportarCsvFinanceiro({
                    mes,
                    clinicaId: filtroClinicaId,
                    statusPagamento: filtroStatus
                  })}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-subtle text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-vetaro-accent" />
                  <span>Exportar CSV</span>
                </a>
              </div>

              <div className="rounded-xl border border-vetaro-border bg-vetaro-surface divide-y divide-vetaro-border-subtle overflow-hidden">
                {lancamentos.length === 0 ? (
                  <div className="p-10 text-center text-sm text-vetaro-muted">
                    Nenhum lançamento encontrado para os filtros selecionados.
                  </div>
                ) : (
                  lancamentos.map((item) => (
                    <div
                      key={`${item.tipo}-${item.id}`}
                      className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-vetaro-ink truncate">
                          <span>{item.pacienteNome}</span>
                          <span className="font-normal text-vetaro-muted">
                            {' '}
                            · {item.tipo === 'cirurgia' ? item.procedimento : 'Ultrassom'} ·{' '}
                            {item.clinicaNome}
                          </span>
                        </p>
                        <p className="text-xs text-vetaro-muted mt-0.5 font-mono tabular-nums">
                          {item.dataExame} ·{' '}
                          {item.quemPagou === 'TUTOR' ? 'Pago pelo tutor' : 'Cobrança da clínica'}
                          {item.valorRepasse > 0
                            ? ` · Repasse: ${formatarMoeda(item.valorRepasse)}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="font-mono text-sm font-semibold tabular-nums text-vetaro-ink mr-1">
                          {formatarMoeda(item.valorExame)}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleAlternarStatusPagamento(item)}
                          className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                            item.statusPagamento === 'PAGO'
                              ? 'bg-vetaro-accent-soft text-vetaro-accent'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25'
                          }`}
                        >
                          {item.statusPagamento === 'PAGO' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{item.statusPagamento}</span>
                        </button>

                        {item.valorRepasse > 0 && (
                          <button
                            type="button"
                            onClick={() => handleAlternarStatusRepasse(item)}
                            className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-medium transition-colors ${
                              item.statusRepasse === 'REPASSADO'
                                ? 'bg-vetaro-subtle border border-vetaro-border text-vetaro-muted'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25'
                            }`}
                          >
                            {item.statusRepasse === 'REPASSADO' ? 'Repassado' : 'Repassar'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ABA 3: CLÍNICAS PARCEIRAS */}
          {subTab === 'clinicas' && (
            <div className="space-y-4">
              {metaPlano.limiteClinicas !== null && (
                <div
                  className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                    limiteAtingido
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-vetaro-border bg-vetaro-surface'
                  }`}
                >
                  <span className="text-xs sm:text-sm text-vetaro-ink">
                    Você utiliza{' '}
                    <strong className="font-mono tabular-nums font-semibold">
                      {metaPlano.ativasCount} de {metaPlano.limiteClinicas}
                    </strong>{' '}
                    clínicas parceiras no plano{' '}
                    <span className="font-mono text-xs">{metaPlano.plano}</span>.
                  </span>
                  {onOpenAssinatura && (
                    <button
                      type="button"
                      onClick={onOpenAssinatura}
                      className="text-xs font-semibold text-vetaro-accent hover:text-vetaro-accent-hover inline-flex items-center gap-1"
                    >
                      <span>Liberar ilimitadas no Pro</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {clinicas.length === 0 ? (
                <div className="rounded-xl border border-vetaro-border bg-vetaro-surface p-10 text-center space-y-3">
                  <Building2 className="w-6 h-6 mx-auto text-vetaro-muted" />
                  <p className="text-sm font-semibold text-vetaro-ink">
                    Nenhuma clínica parceira cadastrada
                  </p>
                  <button
                    type="button"
                    onClick={openNewClinicModal}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Cadastrar primeira clínica</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {clinicas.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-vetaro-border bg-vetaro-surface p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-vetaro-ink truncate">
                            {c.nome}
                          </h3>
                          <p className="text-xs text-vetaro-muted mt-0.5 truncate">
                            {c.cidade || 'Sem cidade'}
                            {c.whatsapp ? ` · ${c.whatsapp}` : ''}
                          </p>
                        </div>
                        {c.usarIdentidadePropria && (
                          <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-medium bg-vetaro-accent-soft text-vetaro-accent shrink-0">
                            Logo própria
                          </span>
                        )}
                      </div>

                      <dl className="grid grid-cols-3 gap-2 pt-3 border-t border-vetaro-border-subtle text-xs">
                        <div>
                          <dt className="text-vetaro-muted">Ultrassom</dt>
                          <dd className="font-mono font-semibold tabular-nums text-vetaro-ink mt-0.5">
                            {formatarMoeda(c.valorPadraoUltrassom)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-vetaro-muted">Cirurgia</dt>
                          <dd className="font-mono font-semibold tabular-nums text-vetaro-ink mt-0.5">
                            {formatarMoeda(c.valorPadraoCirurgia)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-vetaro-muted">Repasse</dt>
                          <dd className="font-mono font-semibold tabular-nums text-vetaro-ink mt-0.5">
                            {c.percentualRepasse || 0}%
                          </dd>
                        </div>
                      </dl>

                      <div className="flex items-center justify-end gap-2 pt-3 border-t border-vetaro-border-subtle">
                        <button
                          type="button"
                          onClick={() => {
                            setClinicaEditando(c);
                            setModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDesativarClinica(c)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Desativar</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <ClinicaParceiraModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        clinica={clinicaEditando}
        darkMode={darkMode}
        onSaved={() => carregarTudo()}
        onToast={onToast}
      />
    </div>
  );
}
