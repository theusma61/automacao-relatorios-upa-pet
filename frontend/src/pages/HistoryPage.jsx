import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Search,
  X,
  SlidersHorizontal,
  Download,
  RefreshCw,
  User,
  Calendar,
  Building2,
  Eye,
  Share2,
  SearchX,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { api } from '../services/api';

function normalizarTexto(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function formatarDataHoraPtBr(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.toLocaleDateString('pt-BR')} · ${d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  })}`;
}

function extrairTermosBusca(query) {
  const termos = [];
  const regex = /[\p{L}\p{N}_]+:"([^"]+)"|[\p{L}\p{N}_]+:(\S+)|"([^"]+)"|(\S+)/gu;
  let match;
  while ((match = regex.exec(String(query || ''))) !== null) {
    const val = (match[1] || match[2] || match[3] || match[4] || '').trim();
    if (val.length >= 2) termos.push(val);
  }
  return termos;
}

function HighlightText({ text, terms }) {
  const str = String(text || '').normalize('NFC');
  if (!str || !terms || terms.length === 0) return <>{str}</>;

  const normStr = normalizarTexto(str);
  const ranges = [];
  for (const term of terms) {
    const normTerm = normalizarTexto(term);
    if (!normTerm) continue;
    let idx = normStr.indexOf(normTerm);
    while (idx !== -1) {
      ranges.push([idx, idx + normTerm.length]);
      idx = normStr.indexOf(normTerm, idx + normTerm.length);
    }
  }

  if (ranges.length === 0) return <>{str}</>;
  ranges.sort((a, b) => a[0] - b[0]);

  const merged = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const last = merged[merged.length - 1];
    if (ranges[i][0] <= last[1]) {
      last[1] = Math.max(last[1], ranges[i][1]);
    } else {
      merged.push(ranges[i]);
    }
  }

  const parts = [];
  let cursor = 0;
  merged.forEach(([start, end], i) => {
    if (start > cursor) {
      parts.push(<React.Fragment key={`t-${i}`}>{str.slice(cursor, start)}</React.Fragment>);
    }
    parts.push(
      <mark
        key={`m-${i}`}
        className="rounded px-0.5 font-semibold bg-vetaro-accent-soft text-vetaro-accent"
      >
        {str.slice(start, end)}
      </mark>
    );
    cursor = end;
  });

  if (cursor < str.length) {
    parts.push(<React.Fragment key="t-end">{str.slice(cursor)}</React.Fragment>);
  }

  return <>{parts}</>;
}

const ATALHOS_BUSCA = [
  { label: 'tutor:', valor: 'tutor:' },
  { label: 'pet:', valor: 'pet:' },
  { label: 'clinica:', valor: 'clinica:' },
  { label: 'piometra', valor: 'piometra' },
  { label: 'cistotomia', valor: 'cistotomia' }
];

export default function HistoryPage({
  isMobileLayout = false,
  onSelectReport,
  onShareReport,
  onToast,
  refreshSignal = 0
}) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [tipo, setTipo] = useState('todos');
  const [especie, setEspecie] = useState('todas');
  const [periodo, setPeriodo] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [clinicaId, setClinicaId] = useState('todas');
  const [entrega, setEntrega] = useState('todos');
  const [statusPagamento, setStatusPagamento] = useState('TODOS');
  const [sort, setSort] = useState('data_desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [clinicas, setClinicas] = useState([]);
  const [itens, setItens] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [resumo, setResumo] = useState({ total: 0, ultrassom: 0, cirurgia: 0, visualizados: 0 });
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState('');

  const inputRef = useRef(null);
  const requestIdRef = useRef(0);

  // Debounce da busca para evitar excesso de requisições
  useEffect(() => {
    const timer = setTimeout(() => {
      const limpo = searchInput.trim();
      setDebouncedQuery((prev) => {
        if (prev !== limpo) {
          setPage(1);
        }
        return limpo;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Atalho "/" para focar busca
  useEffect(() => {
    const handleKey = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Carrega clínicas parceiras do Modo Volante para o filtro
  useEffect(() => {
    api
      .listarClinicasParceiras(true)
      .then((res) => {
        if (Array.isArray(res?.clinicas)) {
          setClinicas(res.clinicas);
        }
      })
      .catch(() => {});
  }, []);

  const carregarHistorico = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setErro('');
    try {
      const res = await api.getHistorico({
        page,
        limit,
        q: debouncedQuery,
        tipo: tipo !== 'todos' ? tipo : '',
        especie: especie !== 'todas' ? especie : '',
        periodo: periodo && periodo !== 'personalizado' ? periodo : '',
        dataInicio: periodo === 'personalizado' ? dataInicio : '',
        dataFim: periodo === 'personalizado' ? dataFim : '',
        clinicaId: clinicaId !== 'todas' ? clinicaId : '',
        entrega: entrega !== 'todos' ? entrega : '',
        statusPagamento: statusPagamento !== 'TODOS' ? statusPagamento : '',
        sort,
        tzOffset: new Date().getTimezoneOffset()
      });

      if (reqId !== requestIdRef.current) return;

      let listaItens = [];
      let totalCalc = 0;
      let totalPagesCalc = 1;
      let resumoCalc = null;

      if (Array.isArray(res?.itens)) {
        listaItens = res.itens;
        totalCalc = Number(res?.total || 0);
        totalPagesCalc = Math.max(1, Number(res?.totalPages || 1));
        resumoCalc = res?.resumo || {
          total: totalCalc,
          ultrassom: 0,
          cirurgia: 0,
          visualizados: 0
        };
      } else if (Array.isArray(res?.exames) || Array.isArray(res?.cirurgias)) {
        // Fallback defensivo caso o backend ainda esteja reiniciando com o formato legado
        const examesLegado = (Array.isArray(res?.exames) ? res.exames : []).map((ex) => {
          const ts = ex.criadoEm ? new Date(ex.criadoEm).getTime() : 0;
          return {
            id: `ex-${ex.id}`,
            dbId: ex.id,
            jobId: typeof ex.pdfArquivo === 'string' ? ex.pdfArquivo.split('/')[2] || '' : '',
            tipo: 'ultrassom',
            type: 'ultrassom',
            title: 'Laudo de Ultrassom',
            pacienteNome: ex.pacienteNome || 'Paciente',
            pacienteEspecie: ex.pacienteEspecie || 'Canina',
            patient: `${ex.pacienteNome || 'Paciente'} (${ex.pacienteEspecie || 'Canina'})`,
            tutor: ex.tutorNome || '',
            tutorNome: ex.tutorNome || '',
            procedimento: 'Ultrassonografia Abdominal',
            diagnostico: '',
            dataExame: ex.dataExame || '',
            criadoEm: ex.criadoEm || null,
            timestamp: Number.isNaN(ts) ? 0 : ts,
            status: 'Concluído',
            imagensQtd: Number(ex.imagensQtd || 0),
            pdfUrl: ex.pdfArquivo || '',
            docxUrl: ex.docxArquivo || '',
            publicToken: ex.publicToken || '',
            linkAtivo: ex.linkAtivo !== false,
            visualizacoes: Number(ex.visualizacoes || 0),
            clinicaNome: ex.clinicaParceira?.nome || 'Atendimento Próprio',
            statusPagamento: ex.statusPagamento || 'PENDENTE',
            paciente: {
              nome: ex.pacienteNome || '',
              especie: ex.pacienteEspecie || 'Canina',
              sexo: ex.pacienteSexo || 'Macho',
              idade: ex.pacienteIdade || '',
              tutor: ex.tutorNome || '',
              data: ex.dataExame || ''
            }
          };
        });
        const cirurgiasLegado = (Array.isArray(res?.cirurgias) ? res.cirurgias : []).map((cir) => {
          const ts = cir.criadoEm ? new Date(cir.criadoEm).getTime() : 0;
          const tutor = cir.tutorNome || cir.dadosCirurgia?.tutor || '';
          return {
            id: `cir-${cir.id}`,
            dbId: cir.id,
            jobId: typeof cir.pdfArquivo === 'string' ? cir.pdfArquivo.split('/')[2] || '' : '',
            tipo: 'cirurgia',
            type: 'relatorio',
            title: `Relatório Cirúrgico — ${cir.procedimento || 'Oficial'}`,
            pacienteNome: cir.pacienteNome || 'Paciente',
            pacienteEspecie: cir.pacienteEspecie || 'Canina',
            patient: `${cir.pacienteNome || 'Paciente'}${
              cir.pacienteEspecie ? ` (${cir.pacienteEspecie})` : ''
            }`,
            tutor,
            tutorNome: tutor,
            procedimento: cir.procedimento || 'Procedimento Cirúrgico',
            diagnostico: cir.diagnostico || '',
            criadoEm: cir.criadoEm || null,
            timestamp: Number.isNaN(ts) ? 0 : ts,
            status: 'Concluído',
            pdfUrl: cir.pdfArquivo || '',
            docxUrl: cir.docxArquivo || '',
            publicToken: cir.publicToken || '',
            linkAtivo: cir.linkAtivo !== false,
            visualizacoes: Number(cir.visualizacoes || 0),
            clinicaNome: cir.clinicaParceira?.nome || 'Atendimento Próprio',
            statusPagamento: cir.statusPagamento || 'PENDENTE',
            paciente: {
              nome: cir.pacienteNome || '',
              especie: cir.pacienteEspecie || 'Canina',
              tutor
            }
          };
        });
        const combinados = [...examesLegado, ...cirurgiasLegado].sort(
          (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
        );
        listaItens = combinados.slice(0, limit);
        totalCalc = combinados.length;
        totalPagesCalc = Math.max(1, Math.ceil(totalCalc / limit));
        resumoCalc = {
          total: totalCalc,
          ultrassom: examesLegado.length,
          cirurgia: cirurgiasLegado.length,
          visualizados: combinados.filter((i) => Number(i.visualizacoes || 0) > 0).length
        };
      }

      setItens(listaItens);
      setTotal(totalCalc);
      setTotalPages(totalPagesCalc);
      if (typeof res?.page === 'number' && res.page >= 1 && res.page !== page) {
        setPage(res.page);
      }
      setResumo(
        resumoCalc || {
          total: totalCalc,
          ultrassom: 0,
          cirurgia: 0,
          visualizados: 0
        }
      );
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setErro(err?.message || 'Não foi possível carregar o histórico.');
      setItens([]);
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [
    page,
    limit,
    debouncedQuery,
    tipo,
    especie,
    periodo,
    dataInicio,
    dataFim,
    clinicaId,
    entrega,
    statusPagamento,
    sort
  ]);

  useEffect(() => {
    carregarHistorico();
  }, [carregarHistorico, refreshSignal]);

  const termosHighlight = useMemo(() => extrairTermosBusca(debouncedQuery), [debouncedQuery]);

  const filtrosAvancadosAtivos = useMemo(() => {
    let count = 0;
    if (clinicaId !== 'todas') count += 1;
    if (entrega !== 'todos') count += 1;
    if (statusPagamento !== 'TODOS') count += 1;
    return count;
  }, [clinicaId, entrega, statusPagamento]);

  const activeChips = useMemo(() => {
    const chips = [];
    if (debouncedQuery) {
      chips.push({ key: 'query', label: `Busca: "${debouncedQuery}"` });
    }
    if (tipo !== 'todos') {
      chips.push({
        key: 'tipo',
        label: `Tipo: ${tipo === 'ultrassom' ? 'Ultrassom' : 'Cirúrgico'}`
      });
    }
    if (especie !== 'todas') {
      chips.push({ key: 'especie', label: `Espécie: ${especie}` });
    }
    if (periodo && (periodo !== 'personalizado' || dataInicio || dataFim)) {
      const mapa = {
        hoje: 'Hoje',
        '7d': 'Últimos 7 dias',
        '30d': 'Últimos 30 dias',
        mes: 'Este mês',
        personalizado: `${dataInicio || '...'} até ${dataFim || '...'}`
      };
      chips.push({ key: 'periodo', label: `Data: ${mapa[periodo] || periodo}` });
    }
    if (clinicaId !== 'todas') {
      const nomeCli =
        clinicaId === 'proprio'
          ? 'Atendimento Próprio'
          : clinicas.find((c) => c.id === clinicaId)?.nome || 'Clínica';
      chips.push({ key: 'clinicaId', label: `Clínica: ${nomeCli}` });
    }
    if (entrega !== 'todos') {
      const mapaEntrega = {
        visualizado: 'Visualizado pelo tutor',
        enviado_nao_visto: 'Enviado (não aberto)',
        nao_compartilhado: 'Não compartilhado'
      };
      chips.push({ key: 'entrega', label: `Entrega: ${mapaEntrega[entrega]}` });
    }
    if (statusPagamento !== 'TODOS') {
      chips.push({
        key: 'statusPagamento',
        label: `Financeiro: ${statusPagamento === 'PAGO' ? 'Pago' : 'Pendente'}`
      });
    }
    return chips;
  }, [
    debouncedQuery,
    tipo,
    especie,
    periodo,
    dataInicio,
    dataFim,
    clinicaId,
    clinicas,
    entrega,
    statusPagamento
  ]);

  const removerChip = (key) => {
    if (key === 'query') {
      setSearchInput('');
      setDebouncedQuery('');
    } else if (key === 'tipo') {
      setTipo('todos');
    } else if (key === 'especie') {
      setEspecie('todas');
    } else if (key === 'periodo') {
      setPeriodo('');
      setDataInicio('');
      setDataFim('');
    } else if (key === 'clinicaId') {
      setClinicaId('todas');
    } else if (key === 'entrega') {
      setEntrega('todos');
    } else if (key === 'statusPagamento') {
      setStatusPagamento('TODOS');
    }
    setPage(1);
  };

  const limparTodosFiltros = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setTipo('todos');
    setEspecie('todas');
    setPeriodo('');
    setDataInicio('');
    setDataFim('');
    setClinicaId('todas');
    setEntrega('todos');
    setStatusPagamento('TODOS');
    setSort('data_desc');
    setPage(1);
  };

  const exportarCsvPagina = () => {
    if (itens.length === 0) {
      onToast?.('Nenhum registro para exportar nesta página.');
      return;
    }
    const cabecalho = [
      'Tipo',
      'Paciente',
      'Especie',
      'Tutor',
      'Procedimento',
      'Clinica',
      'Data',
      'Visualizacoes',
      'StatusPagamento'
    ];
    const linhas = itens.map((item) => [
      item.tipo === 'ultrassom' ? 'Laudo de Ultrassom' : 'Relatório Cirúrgico',
      item.pacienteNome || '',
      item.pacienteEspecie || '',
      item.tutorNome || '',
      item.procedimento || '',
      item.clinicaNome || 'Atendimento Próprio',
      formatarDataHoraPtBr(item.criadoEm),
      item.visualizacoes || 0,
      item.statusPagamento || ''
    ]);
    const sanitizarCelulaCsv = (valor) => {
      const texto = String(valor ?? '');
      const protegido = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
      return `"${protegido.replace(/"/g, '""')}"`;
    };
    const csv = [cabecalho, ...linhas]
      .map((row) => row.map(sanitizarCelulaCsv).join(';'))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vetaro-historico-pagina-${page}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast?.(`CSV exportado com ${itens.length} registros da página atual.`);
  };

  const abrirRelatorio = (item) => {
    if (!onSelectReport) return;
    onSelectReport({
      ...item,
      date: item.criadoEm
        ? `Gerado em ${formatarDataHoraPtBr(item.criadoEm)}`
        : item.dataExame || '',
      summary:
        item.tipo === 'ultrassom'
          ? `Laudo de Ultrassonografia Abdominal — Paciente ${item.pacienteNome} (${
              item.imagensQtd || 0
            } imagens).`
          : `Procedimento: ${item.procedimento || 'Cirurgia'}${
              item.diagnostico ? `\nDiagnóstico: ${item.diagnostico}` : ''
            }`
    });
  };

  const paginasVisiveis = useMemo(() => {
    const lista = [];
    for (let p = 1; p <= totalPages; p += 1) {
      if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) {
        lista.push(p);
      } else if (lista[lista.length - 1] !== '...') {
        lista.push('...');
      }
    }
    return lista;
  }, [page, totalPages]);

  const inicioExibicao = total === 0 ? 0 : (page - 1) * limit + 1;
  const fimExibicao = Math.min(total, page * limit);

  const controlCls =
    'px-3 py-2 rounded-lg border border-vetaro-border bg-vetaro-bg text-xs font-medium text-vetaro-ink placeholder:text-vetaro-muted/70 focus:outline-none focus:border-vetaro-accent transition-colors';

  return (
    <div className="space-y-6">
      {/* Resumo consolidado em 4 colunas (Ledger com divisórias finas) */}
      <section
        aria-label="Resumo do histórico filtrado"
        className="rounded-xl border border-vetaro-border bg-vetaro-surface grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-vetaro-border-subtle overflow-hidden"
      >
        {[
          { label: 'Resultados', val: resumo.total, sub: 'no filtro atual', accent: false },
          { label: 'Ultrassom', val: resumo.ultrassom, sub: 'laudos de imagem', accent: true },
          { label: 'Cirúrgicos', val: resumo.cirurgia, sub: 'relatórios operatórios', accent: false },
          { label: 'Visualizados', val: resumo.visualizados, sub: 'via link público', accent: false }
        ].map((kpi) => (
          <div key={kpi.label} className="p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted">
              {kpi.label}
            </p>
            <p
              className={`font-mono text-2xl font-semibold tabular-nums ${
                kpi.accent ? 'text-vetaro-accent' : 'text-vetaro-ink'
              }`}
            >
              {kpi.val}
            </p>
            <p className="text-xs text-vetaro-muted">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {/* Painel de Busca & Filtros */}
      <div className="rounded-xl border border-vetaro-border bg-vetaro-surface p-4 sm:p-5 space-y-3.5">
        {/* Linha 1: Campo de busca + Filtros avançados + CSV + Atualizar */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-vetaro-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar por animal, tutor, procedimento ou clínica (ex: Thor, tutor:Mariana, piometra)..."
              className="w-full pl-10 pr-16 py-2.5 rounded-lg border border-vetaro-border bg-vetaro-bg text-xs sm:text-sm text-vetaro-ink placeholder:text-vetaro-muted/70 focus:outline-none focus:border-vetaro-accent transition-colors"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedQuery('');
                    setPage(1);
                  }}
                  aria-label="Limpar busca"
                  title="Limpar busca"
                  className="p-1 rounded-md text-vetaro-muted hover:text-vetaro-ink transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              {!isMobileLayout && (
                <kbd className="px-1.5 py-0.5 rounded font-mono text-[10px] border border-vetaro-border bg-vetaro-surface text-vetaro-muted">
                  /
                </kbd>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAdvancedOpen((prev) => !prev)}
              aria-expanded={advancedOpen}
              className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-colors ${
                advancedOpen || filtrosAvancadosAtivos > 0
                  ? 'border-vetaro-accent bg-vetaro-accent-soft text-vetaro-accent'
                  : 'border-vetaro-border bg-vetaro-subtle text-vetaro-ink hover:bg-vetaro-bg'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filtros</span>
              {filtrosAvancadosAtivos > 0 && (
                <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold tabular-nums bg-vetaro-accent text-[var(--vetaro-accent-contrast)]">
                  {filtrosAvancadosAtivos}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={exportarCsvPagina}
              title="Exportar resultados da página atual em CSV"
              className="px-3.5 py-2.5 rounded-lg border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-xs font-medium text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-vetaro-accent" />
              <span className="hidden sm:inline">CSV</span>
            </button>

            <button
              type="button"
              onClick={carregarHistorico}
              aria-label="Atualizar histórico"
              title="Atualizar histórico"
              className="p-2.5 rounded-lg border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-muted hover:text-vetaro-ink transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Atalhos rápidos de operadores */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <span className="font-mono text-[11px] text-vetaro-muted shrink-0 mr-1">
            Operadores:
          </span>
          {ATALHOS_BUSCA.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setSearchInput((prev) => {
                  const base = prev.trim();
                  return base ? `${base} ${item.valor}` : item.valor;
                });
                inputRef.current?.focus();
              }}
              className="px-2 py-1 rounded-md font-mono text-[11px] border border-vetaro-border bg-vetaro-subtle text-vetaro-muted hover:border-vetaro-accent hover:text-vetaro-accent shrink-0 transition-colors"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Linha 2: Filtros principais */}
        <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-vetaro-border-subtle">
          <div
            role="group"
            aria-label="Filtrar por tipo de documento"
            className="inline-flex p-0.5 rounded-lg border border-vetaro-border bg-vetaro-bg"
          >
            {[
              { id: 'todos', label: 'Todos' },
              { id: 'ultrassom', label: 'Ultrassom' },
              { id: 'cirurgia', label: 'Cirúrgico' }
            ].map((opt) => {
              const active = tipo === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTipo(opt.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    active
                      ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                      : 'text-vetaro-muted hover:text-vetaro-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Filtrar por espécie"
            value={especie}
            onChange={(e) => {
              setEspecie(e.target.value);
              setPage(1);
            }}
            className={controlCls}
          >
            <option value="todas">Espécie: Todas</option>
            <option value="Canina">Espécie: Canina</option>
            <option value="Felina">Espécie: Felina</option>
            <option value="Outros">Espécie: Outros</option>
          </select>

          <select
            aria-label="Filtrar por período"
            value={periodo}
            onChange={(e) => {
              setPeriodo(e.target.value);
              setPage(1);
            }}
            className={controlCls}
          >
            <option value="">Data: Qualquer período</option>
            <option value="hoje">Data: Hoje</option>
            <option value="7d">Data: Últimos 7 dias</option>
            <option value="30d">Data: Últimos 30 dias</option>
            <option value="mes">Data: Este mês</option>
            <option value="personalizado">Data: Período personalizado...</option>
          </select>

          <div className="sm:ml-auto">
            <select
              aria-label="Ordenar histórico"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className={controlCls}
            >
              <option value="data_desc">Ordenar: Mais recentes</option>
              <option value="data_asc">Ordenar: Mais antigos</option>
              <option value="paciente_asc">Ordenar: Animal (A–Z)</option>
              <option value="tutor_asc">Ordenar: Tutor (A–Z)</option>
              <option value="visualizacoes_desc">Ordenar: Mais visualizados</option>
            </select>
          </div>
        </div>

        {/* Intervalo de data personalizado */}
        {periodo === 'personalizado' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-vetaro-border-subtle">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-vetaro-muted mb-1">
                Data inicial
              </label>
              <input
                type="date"
                value={dataInicio}
                onChange={(e) => {
                  setDataInicio(e.target.value);
                  setPage(1);
                }}
                className={`w-full ${controlCls} font-mono`}
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-vetaro-muted mb-1">
                Data final
              </label>
              <input
                type="date"
                value={dataFim}
                onChange={(e) => {
                  setDataFim(e.target.value);
                  setPage(1);
                }}
                className={`w-full ${controlCls} font-mono`}
              />
            </div>
          </div>
        )}

        {/* Painel expansível de filtros avançados */}
        {advancedOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-vetaro-border-subtle">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-vetaro-muted mb-1">
                Clínica parceira
              </label>
              <select
                value={clinicaId}
                onChange={(e) => {
                  setClinicaId(e.target.value);
                  setPage(1);
                }}
                className={`w-full ${controlCls}`}
              >
                <option value="todas">Todas as clínicas</option>
                <option value="proprio">Atendimento Próprio</option>
                {clinicas.map((cli) => (
                  <option key={cli.id} value={cli.id}>
                    {cli.nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-vetaro-muted mb-1">
                Entrega digital
              </label>
              <select
                value={entrega}
                onChange={(e) => {
                  setEntrega(e.target.value);
                  setPage(1);
                }}
                className={`w-full ${controlCls}`}
              >
                <option value="todos">Todos os status</option>
                <option value="visualizado">Visualizado pelo tutor</option>
                <option value="enviado_nao_visto">Compartilhado (não aberto)</option>
                <option value="nao_compartilhado">Não compartilhado</option>
              </select>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-vetaro-muted mb-1">
                Financeiro volante
              </label>
              <select
                value={statusPagamento}
                onChange={(e) => {
                  setStatusPagamento(e.target.value);
                  setPage(1);
                }}
                className={`w-full ${controlCls}`}
              >
                <option value="TODOS">Todos</option>
                <option value="PAGO">Pago</option>
                <option value="PENDENTE">Pendente</option>
              </select>
            </div>
          </div>
        )}

        {/* Chips de filtros ativos */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-vetaro-border-subtle">
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-vetaro-accent-soft text-vetaro-accent border border-vetaro-accent/25"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={() => removerChip(chip.key)}
                  aria-label={`Remover filtro ${chip.label}`}
                  className="hover:opacity-70 leading-none"
                >
                  ×
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={limparTodosFiltros}
              className="text-xs font-medium text-vetaro-muted hover:text-rose-600 dark:hover:text-rose-400 ml-1 transition-colors"
            >
              Limpar tudo
            </button>
          </div>
        )}
      </div>

      {/* Cabeçalho da listagem + Seletor de itens por página */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <p className="font-mono text-xs text-vetaro-muted tabular-nums">
          {total === 0
            ? 'Nenhum documento encontrado'
            : `Mostrando ${inicioExibicao}–${fimExibicao} de ${total} ${
                total === 1 ? 'documento' : 'documentos'
              }`}
        </p>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-vetaro-muted hidden sm:inline">Por página:</span>
          <select
            aria-label="Itens por página"
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
            className="px-2.5 py-1 rounded-lg border border-vetaro-border bg-vetaro-surface font-mono text-xs tabular-nums text-vetaro-ink focus:outline-none focus:border-vetaro-accent"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      {/* Lista Paginada de Documentos */}
      <div className="rounded-xl border border-vetaro-border bg-vetaro-surface divide-y divide-vetaro-border-subtle overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-14 rounded-lg bg-vetaro-subtle border border-vetaro-border-subtle animate-pulse"
              />
            ))}
          </div>
        ) : erro ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{erro}</p>
            <button
              type="button"
              onClick={carregarHistorico}
              className="px-4 py-2 rounded-lg bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] text-xs font-semibold transition-colors"
            >
              Tentar novamente
            </button>
          </div>
        ) : itens.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <SearchX className="w-6 h-6 mx-auto text-vetaro-muted" />
            <div>
              <p className="text-sm font-semibold text-vetaro-ink">
                Nenhum laudo ou relatório encontrado
              </p>
              <p className="text-xs sm:text-sm text-vetaro-muted mt-1">
                Tente buscar por outro nome de animal, tutor ou ajuste os filtros ativos.
              </p>
            </div>
            {activeChips.length > 0 && (
              <button
                type="button"
                onClick={limparTodosFiltros}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors"
              >
                Limpar todos os filtros
              </button>
            )}
          </div>
        ) : (
          itens.map((item) => {
            const isUltra = item.tipo === 'ultrassom';
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => abrirRelatorio(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    abrirRelatorio(item);
                  }
                }}
                className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-vetaro-subtle transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-vetaro-accent"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center font-mono text-[11px] font-semibold shrink-0 mt-0.5 ${
                      isUltra
                        ? 'border-vetaro-accent/30 bg-vetaro-accent-soft text-vetaro-accent'
                        : 'border-vetaro-border bg-vetaro-subtle text-vetaro-muted'
                    }`}
                  >
                    {isUltra ? 'US' : 'CIR'}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-vetaro-ink">
                        <HighlightText text={item.pacienteNome} terms={termosHighlight} />
                      </span>
                      {item.pacienteEspecie && (
                        <span className="text-xs text-vetaro-muted">
                          (<HighlightText text={item.pacienteEspecie} terms={termosHighlight} />)
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-medium ${
                          isUltra
                            ? 'bg-vetaro-accent-soft text-vetaro-accent'
                            : 'bg-vetaro-subtle border border-vetaro-border text-vetaro-muted'
                        }`}
                      >
                        {isUltra ? 'Ultrassom' : 'Cirúrgico'}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-vetaro-muted truncate">
                      <HighlightText text={item.procedimento} terms={termosHighlight} />
                      {!isUltra &&
                        item.diagnostico &&
                        normalizarTexto(item.diagnostico) !== normalizarTexto(item.procedimento) && (
                          <span>
                            {' · Diag.: '}
                            <HighlightText text={item.diagnostico} terms={termosHighlight} />
                          </span>
                        )}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-vetaro-muted">
                      {item.tutorNome ? (
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3" />
                          <span>
                            Tutor:{' '}
                            <strong className="font-medium text-vetaro-ink">
                              <HighlightText text={item.tutorNome} terms={termosHighlight} />
                            </strong>
                          </span>
                        </span>
                      ) : null}

                      <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                        <Calendar className="w-3 h-3" />
                        {formatarDataHoraPtBr(item.criadoEm) || item.dataExame}
                      </span>

                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3 h-3" />
                        <HighlightText
                          text={item.clinicaNome || 'Atendimento Próprio'}
                          terms={termosHighlight}
                        />
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  {Number(item.visualizacoes || 0) > 0 && (
                    <span
                      title={`Visualizado ${item.visualizacoes}x via link público`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-vetaro-border bg-vetaro-subtle font-mono text-[11px] tabular-nums text-vetaro-muted"
                    >
                      <Eye className="w-3 h-3 text-vetaro-accent" />
                      <span>{item.visualizacoes}x</span>
                    </span>
                  )}

                  <span className="px-2 py-1 rounded-md bg-vetaro-accent-soft text-vetaro-accent font-mono text-[11px] font-medium">
                    {item.status || 'Concluído'}
                  </span>

                  {onShareReport && (
                    <button
                      type="button"
                      aria-label={`Compartilhar exame de ${item.pacienteNome}`}
                      title="Compartilhar via WhatsApp / Link Público"
                      onClick={(e) => {
                        e.stopPropagation();
                        onShareReport(item);
                      }}
                      className="p-2 rounded-lg border border-vetaro-border bg-vetaro-bg text-vetaro-muted hover:text-vetaro-accent hover:border-vetaro-accent/60 transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {item.pdfUrl && (
                    <a
                      href={item.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Baixar PDF de ${item.pacienteNome}`}
                      title="Abrir / Baixar PDF"
                      onClick={(e) => e.stopPropagation()}
                      className="p-2 rounded-lg border border-vetaro-border bg-vetaro-bg text-vetaro-muted hover:text-vetaro-ink hover:border-vetaro-accent/60 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Barra de Paginação */}
      {total > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <p className="font-mono text-xs text-vetaro-muted tabular-nums">
            Página {page} de {totalPages}
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-xs font-medium text-vetaro-ink hover:bg-vetaro-subtle inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>

            {paginasVisiveis.map((p, idx) =>
              p === '...' ? (
                <span key={`sep-${idx}`} className="px-2 font-mono text-xs text-vetaro-muted">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  disabled={loading}
                  aria-current={p === page ? 'page' : undefined}
                  onClick={() => setPage(p)}
                  className={`w-8 h-8 rounded-lg font-mono text-xs font-semibold tabular-nums transition-colors ${
                    p === page
                      ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)]'
                      : 'border border-vetaro-border bg-vetaro-surface text-vetaro-ink hover:border-vetaro-accent'
                  }`}
                >
                  {p}
                </button>
              )
            )}

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-xs font-medium text-vetaro-ink hover:bg-vetaro-subtle inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
            >
              <span>Próxima</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
