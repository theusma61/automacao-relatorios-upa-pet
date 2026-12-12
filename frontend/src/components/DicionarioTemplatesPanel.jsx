import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  BookMarked,
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  Edit3,
  Trash2,
  X,
  FileUp,
  History,
  CheckCircle2,
  Loader2,
  FileText
} from 'lucide-react';
import { api } from '../services/api';

const ORGAOS_PADRAO_DICIONARIO = [
  'BEXIGA',
  'RIM ESQUERDO',
  'RIM DIREITO',
  'RINS',
  'FÍGADO',
  'VESÍCULA BILIAR',
  'BAÇO',
  'ESTÔMAGO',
  'ALÇAS INTESTINAIS',
  'ADRENAL ESQUERDA',
  'ADRENAL DIREITA',
  'ADRENAIS',
  'PÂNCREAS',
  'ÚTERO',
  'PRÓSTATA',
  'CAVIDADE ABDOMINAL',
  'LINFONODOS'
];

export function normalizarChaveOrgaoClient(orgao = '') {
  const up = String(orgao || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (/^BEX/.test(up) || up.includes('VESICULA URINARIA')) return 'BEXIGA';
  if (/^RIM ESQ|^RE\b/.test(up)) return 'RIM ESQUERDO';
  if (/^RIM DIR|^RD\b/.test(up)) return 'RIM DIREITO';
  if (/^RINS\b/.test(up)) return 'RINS';
  if (/^FIG/.test(up)) return 'FÍGADO';
  if (/^VESICULA BILIAR|^VB\b/.test(up)) return 'VESÍCULA BILIAR';
  if (/^BACO/.test(up)) return 'BAÇO';
  if (/^ESTOMAGO|^EST\b/.test(up)) return 'ESTÔMAGO';
  if (/^ALCAS|^INTEST/.test(up)) return 'ALÇAS INTESTINAIS';
  if (/^(GLANDULA(S)?\s+)?ADRENAL\s+ESQ|^AE\b/.test(up)) return 'ADRENAL ESQUERDA';
  if (/^(GLANDULA(S)?\s+)?ADRENAL\s+DIR|^AD\b/.test(up)) return 'ADRENAL DIREITA';
  if (/^(GLANDULA(S)?\s+)?ADRENA(L|IS)\b/.test(up)) return 'ADRENAIS';
  if (/^PANCREAS|^PANC\b/.test(up)) return 'PÂNCREAS';
  if (/^UTERO/.test(up)) return 'ÚTERO';
  if (/^PROST/.test(up)) return 'PRÓSTATA';
  if (/^CAVIDADE|^PERITONIO/.test(up)) return 'CAVIDADE ABDOMINAL';
  if (/^LINFONODO/.test(up)) return 'LINFONODOS';
  return String(orgao || 'GERAL').trim().toUpperCase();
}

const FALLBACK_POR_ORGAO = {
  BEXIGA: [
    {
      id: 'sys-bex-norm',
      titulo: 'Normal',
      categoria: 'NORMAL',
      modoInsercao: 'SUBSTITUIR',
      texto: 'Localizada em topografia habitual, repleção adequada, paredes finas e regulares. Conteúdo anecogênico e homogêneo.',
      diagDif: '',
      isFallback: true
    },
    {
      id: 'sys-bex-esp',
      titulo: 'Espessamento parietal',
      categoria: 'ALTERACAO',
      modoInsercao: 'ANEXAR',
      texto: 'Paredes difusamente espessadas com irregularidade de mucosa.',
      diagDif: 'CISTITE INFLAMATÓRIA / INFECCIOSA.',
      isFallback: true
    },
    {
      id: 'sys-bex-sed',
      titulo: 'Sedimento urinário',
      categoria: 'ALTERACAO',
      modoInsercao: 'ANEXAR',
      texto: 'Presença de moderada quantidade de pontos ecogênicos em suspensão (sedimento urinário) depositados em porção gravidade-dependente.',
      diagDif: 'CRISTALÚRIA / SEDIMENTO URINÁRIO / CISTITE.',
      isFallback: true
    }
  ],
  'RIM ESQUERDO': [
    {
      id: 'sys-re-norm',
      titulo: 'Normal',
      categoria: 'NORMAL',
      modoInsercao: 'SUBSTITUIR',
      texto: 'Localizado em topografia habitual, contornos regulares, dimensões preservadas e diferenciação corticomedular mantida. Ausência de litíase ou hidronefrose.',
      diagDif: '',
      isFallback: true
    },
    {
      id: 'sys-re-nef',
      titulo: 'Nefropatia crônica',
      categoria: 'ALTERACAO',
      modoInsercao: 'ANEXAR',
      texto: 'Contornos discretamente irregulares, aumento da ecogenicidade cortical e redução da definição corticomedular.',
      diagDif: 'NEFROPATIA CRÔNICA, NEFRITE INTERSTICIAL.',
      isFallback: true
    },
    {
      id: 'sys-re-piel',
      titulo: 'Pielectasia discreta',
      categoria: 'ALTERACAO',
      modoInsercao: 'ANEXAR',
      texto: 'Observa-se discreta dilatação de pelve renal (pielectasia), sem sinais de obstrução ureteral evidente.',
      diagDif: 'PIELONEFRITE INCIPIENTE, DIURESE AUMENTADA.',
      isFallback: true
    }
  ],
  'RIM DIREITO': [
    {
      id: 'sys-rd-norm',
      titulo: 'Normal',
      categoria: 'NORMAL',
      modoInsercao: 'SUBSTITUIR',
      texto: 'Localizado em topografia habitual, contornos regulares, dimensões preservadas e diferenciação corticomedular mantida. Ausência de litíase ou hidronefrose.',
      diagDif: '',
      isFallback: true
    },
    {
      id: 'sys-rd-nef',
      titulo: 'Nefropatia crônica',
      categoria: 'ALTERACAO',
      modoInsercao: 'ANEXAR',
      texto: 'Contornos discretamente irregulares, aumento da ecogenicidade cortical e redução da definição corticomedular.',
      diagDif: 'NEFROPATIA CRÔNICA, NEFRITE INTERSTICIAL.',
      isFallback: true
    }
  ],
  FÍGADO: [
    {
      id: 'sys-fig-norm',
      titulo: 'Normal',
      categoria: 'NORMAL',
      modoInsercao: 'SUBSTITUIR',
      texto: 'Dimensões preservadas, contornos regulares, bordos afilados e parênquima homogêneo com ecogenicidade habitual.',
      diagDif: '',
      isFallback: true
    },
    {
      id: 'sys-fig-hep',
      titulo: 'Hepatopatia reacional',
      categoria: 'ALTERACAO',
      modoInsercao: 'ANEXAR',
      texto: 'Dimensões aumentadas ultrapassando o bordo costal, bordos arredondados e parênquima com ecogenicidade difusamente aumentada.',
      diagDif: 'HEPATOPATIA REACIONAL, LIPIDOSE HEPÁTICA, HEPATITE.',
      isFallback: true
    }
  ],
  'VESÍCULA BILIAR': [
    {
      id: 'sys-vb-norm',
      titulo: 'Normal',
      categoria: 'NORMAL',
      modoInsercao: 'SUBSTITUIR',
      texto: 'Repleção adequada, paredes finas e regulares, preenchida por conteúdo anecogênico e homogêneo.',
      diagDif: '',
      isFallback: true
    },
    {
      id: 'sys-vb-lama',
      titulo: 'Lama biliar',
      categoria: 'ALTERACAO',
      modoInsercao: 'ANEXAR',
      texto: 'Presença de moderada quantidade de conteúdo ecogênico depositado em porção gravidade-dependente (lama biliar).',
      diagDif: 'COLESTASE / LAMA BILIAR.',
      isFallback: true
    }
  ],
  BAÇO: [
    {
      id: 'sys-baco-norm',
      titulo: 'Normal',
      categoria: 'NORMAL',
      modoInsercao: 'SUBSTITUIR',
      texto: 'Localizado em topografia habitual, dimensões preservadas, contornos regulares e parênquima homogêneo.',
      diagDif: '',
      isFallback: true
    },
    {
      id: 'sys-baco-esp',
      titulo: 'Esplenomegalia discreta',
      categoria: 'ALTERACAO',
      modoInsercao: 'ANEXAR',
      texto: 'Dimensões discretamente aumentadas, contornos regulares e parênquima homogêneo (esplenomegalia discreta).',
      diagDif: 'PROCESSO INFLAMATÓRIO / INFECCIOSO, HEMOPARASITOSES.',
      isFallback: true
    }
  ]
};

const FALLBACK_GENERICO = [
  {
    id: 'sys-gen-norm',
    titulo: 'Normal',
    categoria: 'NORMAL',
    modoInsercao: 'SUBSTITUIR',
    texto: 'Dimensões, contornos, arquitetura e ecogenicidade preservados, sem alterações sonográficas evidentes.',
    diagDif: '',
    isFallback: true
  }
];

export function obterTemplatesParaOrgao(templatesUsuario = [], orgaoAtual = '') {
  const chave = normalizarChaveOrgaoClient(orgaoAtual);
  const pessoais = (templatesUsuario || []).filter((t) => {
    const k = normalizarChaveOrgaoClient(t.orgao);
    if (k === chave) return true;
    if ((chave === 'RIM ESQUERDO' || chave === 'RIM DIREITO') && k === 'RINS') return true;
    if ((chave === 'ADRENAL ESQUERDA' || chave === 'ADRENAL DIREITA') && k === 'ADRENAIS') return true;
    return false;
  });

  if (pessoais.length > 0) {
    return [...pessoais].sort((a, b) => {
      if (Boolean(a.padraoIa) !== Boolean(b.padraoIa)) return a.padraoIa ? -1 : 1;
      if (a.categoria === 'NORMAL' && b.categoria !== 'NORMAL') return -1;
      if (b.categoria === 'NORMAL' && a.categoria !== 'NORMAL') return 1;
      return (b.vezesUsado || 0) - (a.vezesUsado || 0);
    });
  }

  return FALLBACK_POR_ORGAO[chave] || FALLBACK_GENERICO;
}

export function TemplateFraseModal({
  isOpen,
  onClose,
  onSaved,
  initialTemplate = null,
  defaultOrgao = 'BEXIGA',
  currentOrganText = '',
  currentOrganDiagDif = '',
  orgaosSugeridos = [],
  templatesExistentes = [],
  darkMode = true
}) {
  const [orgao, setOrgao] = useState(defaultOrgao || 'BEXIGA');
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('ALTERACAO');
  const [modoInsercao, setModoInsercao] = useState('SUBSTITUIR');
  const [padraoIa, setPadraoIa] = useState(false);
  const [texto, setTexto] = useState('');
  const [diagDif, setDiagDif] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const opcoesOrgaos = useMemo(() => {
    const base = [...ORGAOS_PADRAO_DICIONARIO, ...(orgaosSugeridos || []), defaultOrgao, initialTemplate?.orgao]
      .filter(Boolean)
      .map((o) => normalizarChaveOrgaoClient(o));
    return Array.from(new Set(base));
  }, [orgaosSugeridos, defaultOrgao, initialTemplate]);

  const outroPadraoIaNoOrgao = useMemo(() => {
    const alvo = normalizarChaveOrgaoClient(orgao);
    return (templatesExistentes || []).find(
      (t) =>
        t.categoria === 'NORMAL' &&
        Boolean(t.padraoIa) &&
        normalizarChaveOrgaoClient(t.orgao) === alvo &&
        t.id !== initialTemplate?.id
    ) || null;
  }, [templatesExistentes, orgao, initialTemplate]);

  useEffect(() => {
    if (!isOpen) return;
    setErro('');
    if (initialTemplate) {
      setOrgao(normalizarChaveOrgaoClient(initialTemplate.orgao));
      setTitulo(initialTemplate.titulo || '');
      setCategoria(initialTemplate.categoria || 'ALTERACAO');
      setModoInsercao(initialTemplate.modoInsercao || 'SUBSTITUIR');
      setPadraoIa(Boolean(initialTemplate.padraoIa) && initialTemplate.categoria === 'NORMAL');
      setTexto(initialTemplate.texto || '');
      setDiagDif(initialTemplate.diagDif || '');
    } else {
      setOrgao(normalizarChaveOrgaoClient(defaultOrgao || 'BEXIGA'));
      setTitulo('');
      setCategoria('ALTERACAO');
      setModoInsercao('SUBSTITUIR');
      setPadraoIa(false);
      setTexto('');
      setDiagDif('');
    }
  }, [isOpen, initialTemplate, defaultOrgao]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!titulo.trim() || !texto.trim()) {
      setErro('Preencha o nome do botão e o texto da frase.');
      return;
    }
    setSalvando(true);
    setErro('');
    try {
      const payload = {
        orgao,
        titulo: titulo.trim(),
        categoria,
        modoInsercao,
        padraoIa: categoria === 'NORMAL' ? Boolean(padraoIa) : false,
        texto: texto.trim(),
        diagDif: diagDif.trim()
      };
      const res = initialTemplate?.id
        ? await api.atualizarTemplateFrase(initialTemplate.id, payload)
        : await api.criarTemplateFrase(payload);
      if (onSaved) onSaved(res.template, Boolean(initialTemplate?.id));
      onClose();
    } catch (err) {
      setErro(err?.message || 'Erro ao salvar template.');
    } finally {
      setSalvando(false);
    }
  };

  const modalContent = (
    <div
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink shadow-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-vetaro-border bg-vetaro-subtle flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-vetaro-accent" />
            <h3 className="font-serif text-base font-medium tracking-tight">
              {initialTemplate?.id ? 'Editar Template de Frase' : 'Novo Template de Frase'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-surface transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          {erro && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {erro}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-vetaro-muted">Órgão</label>
              <select
                value={orgao}
                onChange={(e) => setOrgao(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle text-vetaro-ink text-xs font-medium focus:outline-none focus:border-vetaro-accent"
              >
                {opcoesOrgaos.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-vetaro-muted">Nome curto no botão</label>
              <input
                type="text"
                required
                maxLength={48}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Nefropatia crônica"
                className="w-full px-2.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink text-xs focus:outline-none focus:border-vetaro-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-vetaro-muted">Categoria</label>
              <select
                value={categoria}
                onChange={(e) => {
                  const novaCat = e.target.value;
                  setCategoria(novaCat);
                  if (novaCat !== 'NORMAL') {
                    setPadraoIa(false);
                  } else if (!initialTemplate) {
                    setPadraoIa(!outroPadraoIaNoOrgao);
                  }
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle text-vetaro-ink text-xs font-medium focus:outline-none focus:border-vetaro-accent"
              >
                <option value="NORMAL">Normalidade</option>
                <option value="ALTERACAO">Alteração frequente</option>
                <option value="OBSERVACAO">Observação / Limitação</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-vetaro-muted">Ao clicar no botão</label>
              <select
                value={modoInsercao}
                onChange={(e) => setModoInsercao(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle text-vetaro-ink text-xs font-medium focus:outline-none focus:border-vetaro-accent"
              >
                <option value="SUBSTITUIR">Substituir texto do órgão</option>
                <option value="ANEXAR">Anexar ao texto atual</option>
              </select>
            </div>
          </div>

          {categoria === 'NORMAL' && (
            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-vetaro-border bg-vetaro-subtle cursor-pointer hover:border-vetaro-accent/60 transition">
              <input
                type="checkbox"
                checked={padraoIa}
                onChange={(e) => setPadraoIa(e.target.checked)}
                className="accent-[var(--vetaro-accent)] w-4 h-4 mt-0.5 shrink-0"
              />
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-semibold text-vetaro-ink">
                  Usar como frase padrão automática da IA
                </div>
                <p className="text-[11px] text-vetaro-muted leading-snug">
                  Quando este órgão estiver normal, a IA e a prévia A4 usarão este texto automaticamente.
                  {outroPadraoIaNoOrgao && padraoIa ? ` Substituirá "${outroPadraoIaNoOrgao.titulo}".` : ''}
                </p>
              </div>
            </label>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-medium text-vetaro-muted">Texto habitual do laudo</label>
              {!initialTemplate && currentOrganText?.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setTexto(currentOrganText.trim());
                    if (currentOrganDiagDif?.trim() && !diagDif.trim()) {
                      setDiagDif(currentOrganDiagDif.trim());
                    }
                  }}
                  className="text-[11px] font-semibold text-vetaro-accent hover:underline"
                >
                  Usar texto atual deste órgão
                </button>
              )}
            </div>
            <textarea
              rows={4}
              required
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Cole ou escreva a frase que ficará disponível em botão para qualquer laudo..."
              className="w-full rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink p-2.5 text-xs focus:outline-none focus:border-vetaro-accent resize-none leading-relaxed"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-vetaro-muted">DIAG. DIF. automático (opcional)</label>
            <input
              type="text"
              value={diagDif}
              onChange={(e) => setDiagDif(e.target.value)}
              placeholder="Ex.: CISTITE INFLAMATÓRIA / INFECCIOSA."
              className="w-full px-2.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink text-xs focus:outline-none focus:border-vetaro-accent"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-vetaro-border">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle text-vetaro-muted hover:text-vetaro-ink text-xs font-medium transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className="px-4 py-2 rounded-lg bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover text-xs font-semibold transition flex items-center gap-1.5 disabled:opacity-50"
            >
              {salvando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{salvando ? 'Salvando...' : 'Salvar Template'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

export default function DicionarioTemplatesPanel({
  darkMode = true,
  ordemOrgaos = [],
  onToast,
  onPadroesIaChange,
  refreshKey = 0
}) {
  const [templates, setTemplates] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtroCat, setFiltroCat] = useState('ALL');
  const [abertos, setAbertos] = useState({});
  const [atualizandoPadraoId, setAtualizandoPadraoId] = useState(null);
  const [modalTpl, setModalTpl] = useState({ open: false, template: null, defaultOrgao: 'BEXIGA' });

  const onPadroesIaChangeRef = useRef(onPadroesIaChange);
  useEffect(() => {
    onPadroesIaChangeRef.current = onPadroesIaChange;
  }, [onPadroesIaChange]);

  const notificarPadroesIa = useCallback((lista = []) => {
    if (typeof onPadroesIaChangeRef.current !== 'function') return;
    const mapa = {};
    for (const tpl of lista) {
      if (tpl?.categoria === 'NORMAL' && tpl?.padraoIa && tpl?.texto) {
        const chave = normalizarChaveOrgaoClient(tpl.orgao);
        if (chave && !mapa[chave]) {
          mapa[chave] = tpl.texto;
        }
      }
    }
    onPadroesIaChangeRef.current(mapa);
  }, []);

  // Modal de importação (PDFs + Laudos do Site)
  const [importOpen, setImportOpen] = useState(false);
  const [importTab, setImportTab] = useState('pdf'); // 'pdf' | 'site'
  const [pdfFiles, setPdfFiles] = useState([]);
  const [siteLaudos, setSiteLaudos] = useState([]);
  const [selectedSiteIds, setSelectedSiteIds] = useState([]);
  const [carregandoSite, setCarregandoSite] = useState(false);
  const [extraindo, setExtraindo] = useState(false);
  const [salvandoLote, setSalvandoLote] = useState(false);
  const [candidatos, setCandidatos] = useState([]);

  const carregarTemplates = useCallback(async () => {
    setCarregando(true);
    try {
      const res = await api.listarTemplatesFrases();
      const lista = Array.isArray(res?.templates) ? res.templates : [];
      setTemplates(lista);
      notificarPadroesIa(lista);
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao carregar dicionário de frases.');
    } finally {
      setCarregando(false);
    }
  }, [onToast, notificarPadroesIa]);

  useEffect(() => {
    carregarTemplates();
  }, [carregarTemplates, refreshKey]);

  const abrirImportacao = async (abaInicial = 'pdf') => {
    setImportTab(abaInicial);
    setImportOpen(true);
    setCandidatos([]);
    setCarregandoSite(true);
    try {
      const res = await api.listarLaudosParaImportarTemplates();
      setSiteLaudos(Array.isArray(res?.laudos) ? res.laudos : []);
    } catch (_) {
      setSiteLaudos([]);
    } finally {
      setCarregandoSite(false);
    }
  };

  const orgaosExibidos = useMemo(() => {
    const lista = [
      ...(ordemOrgaos || []).map((o) => normalizarChaveOrgaoClient(o)),
      ...templates.map((t) => normalizarChaveOrgaoClient(t.orgao)),
      ...ORGAOS_PADRAO_DICIONARIO.slice(0, 8)
    ];
    return Array.from(new Set(lista.filter(Boolean)));
  }, [ordemOrgaos, templates]);

  const handleExcluir = async (id) => {
    try {
      await api.excluirTemplateFrase(id);
      setTemplates((prev) => {
        const proxima = prev.filter((t) => t.id !== id);
        notificarPadroesIa(proxima);
        return proxima;
      });
      if (onToast) onToast('Template removido do dicionário.');
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao excluir template.');
    }
  };

  const handleTogglePadraoIa = async (tpl) => {
    if (!tpl || tpl.categoria !== 'NORMAL' || atualizandoPadraoId) return;
    const novoValor = !tpl.padraoIa;
    setAtualizandoPadraoId(tpl.id);
    try {
      const res = await api.definirPadraoIaTemplateFrase(tpl.id, novoValor);
      const salvo = res?.template || { ...tpl, padraoIa: novoValor };
      const orgaoAlvo = normalizarChaveOrgaoClient(salvo.orgao || tpl.orgao);
      setTemplates((prev) => {
        const proxima = prev.map((item) => {
          if (item.id === tpl.id) return salvo;
          if (novoValor && normalizarChaveOrgaoClient(item.orgao) === orgaoAlvo) {
            return { ...item, padraoIa: false };
          }
          return item;
        });
        notificarPadroesIa(proxima);
        return proxima;
      });
      if (onToast) {
        onToast(
          novoValor
            ? `"${tpl.titulo}" definido como Padrão IA para ${orgaoAlvo}.`
            : `Padrão IA removido de "${tpl.titulo}".`
        );
      }
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao definir Padrão IA.');
    } finally {
      setAtualizandoPadraoId(null);
    }
  };

  const handleExtrairPdfs = async () => {
    if (pdfFiles.length === 0) return;
    setExtraindo(true);
    try {
      const fd = new FormData();
      pdfFiles.slice(0, 10).forEach((f) => fd.append('pdfs', f));
      const res = await api.extrairTemplatesDePdfs(fd);
      const lista = (res?.candidatos || []).map((c, idx) => ({ ...c, _cid: `pdf-${idx}`, checked: true }));
      setCandidatos(lista);
      if (onToast) onToast(`${lista.length} frase(s) identificadas nos PDFs para revisão.`);
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao extrair frases dos PDFs.');
    } finally {
      setExtraindo(false);
    }
  };

  const handleExtrairSite = async () => {
    if (selectedSiteIds.length === 0) return;
    setExtraindo(true);
    try {
      const res = await api.extrairTemplatesDeHistorico(selectedSiteIds);
      const lista = (res?.candidatos || []).map((c, idx) => ({ ...c, _cid: `site-${idx}`, checked: true }));
      setCandidatos(lista);
      if (onToast) onToast(`${lista.length} frase(s) extraídas dos laudos selecionados.`);
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao extrair frases do histórico.');
    } finally {
      setExtraindo(false);
    }
  };

  const handleConfirmarLote = async () => {
    const selecionados = candidatos.filter((c) => c.checked);
    if (selecionados.length === 0) return;
    setSalvandoLote(true);
    try {
      const res = await api.criarTemplatesFrasesLote(selecionados);
      const criados = Array.isArray(res?.criados) ? res.criados : [];
      await carregarTemplates();
      setImportOpen(false);
      setPdfFiles([]);
      setCandidatos([]);
      if (onToast) {
        onToast(
          `${criados.length} template(s) salvos no seu dicionário!${
            res?.ignoradosDuplicados ? ` (${res.ignoradosDuplicados} duplicado(s) ignorados)` : ''
          }`
        );
      }
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao salvar templates em lote.');
    } finally {
      setSalvandoLote(false);
    }
  };

  const q = busca.trim().toLowerCase();

  return (
    <div className="space-y-3.5 pt-4 border-t border-vetaro-border">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h5 className="text-xs font-semibold uppercase text-vetaro-accent tracking-wider flex items-center gap-1.5">
            <BookMarked className="w-3.5 h-3.5" />
            <span>Dicionário de Frases &amp; Templates por Órgão</span>
            <span className="font-mono tabular-nums text-[11px] text-vetaro-muted">({templates.length})</span>
          </h5>
          <p className="text-xs text-vetaro-muted mt-0.5">
            Cadastre frases de normalidade, alterações e observações por órgão. A frase marcada como Padrão IA é usada automaticamente na geração do laudo e na prévia A4; todas aparecem como botões rápidos no Vetaro Studio.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => abrirImportacao('pdf')}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-ink hover:border-vetaro-accent hover:text-vetaro-accent transition flex items-center gap-1.5"
          >
            <FileUp className="w-3.5 h-3.5 text-vetaro-accent" />
            <span>Importar de PDFs / Laudos</span>
          </button>
          <button
            type="button"
            onClick={() => setModalTpl({ open: true, template: null, defaultOrgao: orgaosExibidos[0] || 'BEXIGA' })}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover transition flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Template</span>
          </button>
        </div>
      </div>

      {/* Busca e filtros de categoria */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-vetaro-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar template por órgão, título ou frase..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink placeholder:text-vetaro-muted/70 text-xs focus:outline-none focus:border-vetaro-accent"
          />
        </div>
        <div className="flex flex-wrap sm:inline-flex rounded-lg p-0.5 border border-vetaro-border bg-vetaro-subtle max-w-full sm:shrink-0">
          {[
            { id: 'ALL', label: 'Todos' },
            { id: 'NORMAL', label: 'Normalidade' },
            { id: 'ALTERACAO', label: 'Alterações' },
            { id: 'OBSERVACAO', label: 'Observações' }
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFiltroCat(c.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] transition ${
                filtroCat === c.id
                  ? 'bg-vetaro-accent text-white dark:text-[#05241D] font-semibold'
                  : 'text-vetaro-muted hover:text-vetaro-ink font-medium'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Acordeão por órgão */}
      {carregando ? (
        <div className="py-6 text-center text-xs text-vetaro-muted flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-vetaro-accent" />
          <span>Carregando seu dicionário de frases...</span>
        </div>
      ) : (
        <div className="space-y-2">
          {orgaosExibidos.map((orgao) => {
            const doOrgao = templates.filter((t) => normalizarChaveOrgaoClient(t.orgao) === orgao);
            const filtrados = doOrgao.filter((t) => {
              if (filtroCat !== 'ALL' && t.categoria !== filtroCat) return false;
              if (!q) return true;
              return (
                orgao.toLowerCase().includes(q) ||
                (t.titulo || '').toLowerCase().includes(q) ||
                (t.texto || '').toLowerCase().includes(q) ||
                (t.diagDif || '').toLowerCase().includes(q)
              );
            });
            if (q && filtrados.length === 0 && !orgao.toLowerCase().includes(q)) return null;

            const isOpen = Boolean(abertos[orgao]) || Boolean(q);
            const normCount = doOrgao.filter((t) => t.categoria === 'NORMAL').length;
            const altCount = doOrgao.filter((t) => t.categoria === 'ALTERACAO').length;
            const temPadraoIa = doOrgao.some((t) => t.categoria === 'NORMAL' && t.padraoIa);

            return (
              <div
                key={orgao}
                className="rounded-xl border border-vetaro-border bg-vetaro-subtle overflow-hidden"
              >
                <div
                  onClick={() => setAbertos((prev) => ({ ...prev, [orgao]: !prev[orgao] }))}
                  className="px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-vetaro-surface/60 transition"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-vetaro-accent" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-vetaro-muted" />
                    )}
                    <span className="text-xs font-semibold text-vetaro-ink">{orgao}</span>
                    {temPadraoIa && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-vetaro-accent-soft text-vetaro-accent text-[10px] font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-vetaro-signal" />
                        <span>Padrão IA</span>
                      </span>
                    )}
                    {normCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-vetaro-surface border border-vetaro-border text-vetaro-muted font-mono tabular-nums text-[10px] font-medium">
                        {normCount} {normCount === 1 ? 'normal' : 'normais'}
                      </span>
                    )}
                    {altCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono tabular-nums text-[10px] font-medium">
                        {altCount} {altCount === 1 ? 'alteração' : 'alterações'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setModalTpl({ open: true, template: null, defaultOrgao: orgao });
                    }}
                    className="px-2 py-1 rounded-md border border-dashed border-vetaro-accent/50 text-vetaro-accent hover:bg-vetaro-accent-soft text-[11px] font-medium inline-flex items-center gap-1 transition"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Adicionar frase</span>
                  </button>
                </div>

                {isOpen && (
                  <div className="px-3 pb-3 pt-2 space-y-2.5 border-t border-vetaro-border-subtle">
                    {filtrados.length === 0 ? (
                      <p className="text-xs text-vetaro-muted py-2">
                        Nenhuma frase personalizada cadastrada para {orgao}. Clique em &ldquo;Adicionar frase&rdquo; ou importe de PDFs/laudos.
                      </p>
                    ) : (
                      ['NORMAL', 'ALTERACAO', 'OBSERVACAO'].map((cat) => {
                        const grupo = filtrados
                          .filter((t) => t.categoria === cat)
                          .sort((a, b) => Number(Boolean(b.padraoIa)) - Number(Boolean(a.padraoIa)));
                        if (grupo.length === 0) return null;
                        return (
                          <div key={cat} className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-vetaro-muted">
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  cat === 'NORMAL'
                                    ? 'bg-vetaro-signal'
                                    : cat === 'OBSERVACAO'
                                    ? 'bg-sky-500'
                                    : 'bg-amber-500'
                                }`}
                              />
                              <span>
                                {cat === 'NORMAL' ? 'Normalidade' : cat === 'OBSERVACAO' ? 'Observações' : 'Alterações'} ({grupo.length})
                              </span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {grupo.map((tpl) => (
                                <div
                                  key={tpl.id}
                                  className={`p-2.5 rounded-lg border bg-vetaro-surface space-y-1.5 ${
                                    tpl.padraoIa ? 'border-vetaro-accent/45' : 'border-vetaro-border'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-xs font-semibold text-vetaro-ink">{tpl.titulo}</span>
                                      <span className="px-1.5 py-0.5 rounded-md bg-vetaro-subtle border border-vetaro-border-subtle text-[10px] font-medium text-vetaro-muted">
                                        {tpl.modoInsercao === 'SUBSTITUIR' ? 'Substitui' : 'Anexa'}
                                      </span>
                                      {tpl.categoria === 'NORMAL' && (
                                        tpl.padraoIa ? (
                                          <button
                                            type="button"
                                            disabled={atualizandoPadraoId === tpl.id}
                                            onClick={() => handleTogglePadraoIa(tpl)}
                                            title="Frase automática usada pela IA e prévia A4. Clique para desativar."
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-vetaro-accent-soft text-vetaro-accent text-[10px] font-semibold hover:opacity-85 transition disabled:opacity-50"
                                          >
                                            <span className="w-1.5 h-1.5 rounded-full bg-vetaro-signal" />
                                            <span>Padrão IA</span>
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            disabled={atualizandoPadraoId === tpl.id}
                                            onClick={() => handleTogglePadraoIa(tpl)}
                                            title="Definir como frase padrão automática da IA para este órgão"
                                            className="px-1.5 py-0.5 rounded-md border border-vetaro-border bg-vetaro-subtle text-vetaro-muted hover:border-vetaro-accent hover:text-vetaro-accent text-[10px] font-medium transition disabled:opacity-50"
                                          >
                                            Usar na IA
                                          </button>
                                        )
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setModalTpl({ open: true, template: tpl, defaultOrgao: orgao })}
                                        title="Editar"
                                        className="p-1 rounded-md text-vetaro-muted hover:text-vetaro-accent transition"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleExcluir(tpl.id)}
                                        title="Excluir"
                                        className="p-1 rounded-md text-vetaro-muted hover:text-rose-500 transition"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  <p className="text-xs text-vetaro-muted leading-relaxed">{tpl.texto}</p>
                                  {tpl.diagDif && (
                                    <div className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                                      DIAG. DIF.: {tpl.diagDif}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Template */}
      <TemplateFraseModal
        isOpen={modalTpl.open}
        onClose={() => setModalTpl({ open: false, template: null, defaultOrgao: 'BEXIGA' })}
        initialTemplate={modalTpl.template}
        defaultOrgao={modalTpl.defaultOrgao}
        orgaosSugeridos={orgaosExibidos}
        templatesExistentes={templates}
        darkMode={darkMode}
        onSaved={(salvo, eraEdicao) => {
          const orgaoSalvo = normalizarChaveOrgaoClient(salvo.orgao);
          setTemplates((prev) => {
            const base = eraEdicao
              ? prev.map((t) => (t.id === salvo.id ? salvo : t))
              : [salvo, ...prev];
            const proxima = salvo.padraoIa
              ? base.map((t) =>
                  t.id !== salvo.id && normalizarChaveOrgaoClient(t.orgao) === orgaoSalvo
                    ? { ...t, padraoIa: false }
                    : t
                )
              : base;
            notificarPadroesIa(proxima);
            return proxima;
          });
          setAbertos((prev) => ({ ...prev, [orgaoSalvo]: true }));
          if (onToast) onToast(eraEdicao ? 'Template atualizado!' : `Template "${salvo.titulo}" salvo!`);
        }}
      />

      {/* Modal Importação (Até 10 PDFs ou Laudos já feitos no Vetaro) */}
      {importOpen &&
        (() => {
          const importModalContent = (
            <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-4xl max-h-[88vh] rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink shadow-xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-vetaro-border bg-vetaro-subtle flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileUp className="w-4 h-4 text-vetaro-accent" />
                <div>
                  <h3 className="font-serif text-base font-medium tracking-tight text-vetaro-ink">
                    Importar Frases de Laudos Anteriores
                  </h3>
                  <p className="text-xs text-vetaro-muted">
                    Envie até 10 PDFs ou selecione laudos já emitidos na sua conta
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg bg-vetaro-surface p-0.5 border border-vetaro-border">
                  <button
                    type="button"
                    onClick={() => setImportTab('pdf')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition ${
                      importTab === 'pdf'
                        ? 'bg-vetaro-accent text-white dark:text-[#05241D]'
                        : 'text-vetaro-muted hover:text-vetaro-ink'
                    }`}
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    <span>Até 10 PDFs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportTab('site')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition ${
                      importTab === 'site'
                        ? 'bg-vetaro-accent text-white dark:text-[#05241D]'
                        : 'text-vetaro-muted hover:text-vetaro-ink'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Laudos do Site</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  aria-label="Fechar"
                  className="p-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 vetaro-scrollbar">
              {/* Coluna Fonte */}
              <div className="lg:col-span-5 space-y-3">
                {importTab === 'pdf' ? (
                  <>
                    <label className="block p-5 rounded-xl border border-dashed border-vetaro-border hover:border-vetaro-accent bg-vetaro-subtle text-center cursor-pointer space-y-1.5 transition">
                      <FileUp className="w-6 h-6 text-vetaro-accent mx-auto" />
                      <div className="text-xs font-semibold text-vetaro-ink">
                        Selecionar até 10 PDFs <span className="font-mono tabular-nums">({pdfFiles.length}/10)</span>
                      </div>
                      <div className="text-[11px] text-vetaro-muted">
                        Identifica frases habituais por órgão e remove medidas específicas
                      </div>
                      <input
                        type="file"
                        accept=".pdf"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const novos = Array.from(e.target.files || []);
                          setPdfFiles((prev) => [...prev, ...novos].slice(0, 10));
                          e.target.value = '';
                        }}
                      />
                    </label>

                    {pdfFiles.length > 0 && (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto vetaro-scrollbar">
                        {pdfFiles.map((f, i) => (
                          <div
                            key={`${f.name}-${i}`}
                            className="px-2.5 py-1.5 rounded-lg bg-vetaro-subtle border border-vetaro-border flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate flex items-center gap-1.5 text-vetaro-ink">
                              <FileText className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />
                              <span className="truncate">{f.name}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setPdfFiles((prev) => prev.filter((_, idx) => idx !== i))}
                              className="text-vetaro-muted hover:text-rose-500"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={pdfFiles.length === 0 || extraindo}
                      onClick={handleExtrairPdfs}
                      className="w-full py-2.5 rounded-lg bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover text-xs font-semibold transition flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {extraindo ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
                      <span>{extraindo ? 'Analisando PDFs...' : 'Extrair Frases dos PDFs'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-medium text-vetaro-ink flex items-center justify-between">
                      <span>Selecione laudos já emitidos</span>
                      <span className="font-mono tabular-nums text-vetaro-accent">{selectedSiteIds.length} selecionado(s)</span>
                    </div>
                    {carregandoSite ? (
                      <div className="py-8 text-center text-xs text-vetaro-muted">Carregando histórico...</div>
                    ) : siteLaudos.length === 0 ? (
                      <div className="py-8 text-center text-xs text-vetaro-muted">
                        Nenhum laudo emitido encontrado nesta conta.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 vetaro-scrollbar">
                        {siteLaudos.map((l) => {
                          const checked = selectedSiteIds.includes(l.id);
                          return (
                            <label
                              key={l.id}
                              className={`p-2.5 rounded-lg border cursor-pointer flex items-center gap-2.5 transition ${
                                checked
                                  ? 'bg-vetaro-accent-soft border-vetaro-accent/45'
                                  : 'bg-vetaro-subtle border-vetaro-border hover:border-vetaro-muted'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setSelectedSiteIds((prev) =>
                                    e.target.checked
                                      ? [...prev, l.id].slice(0, 20)
                                      : prev.filter((x) => x !== l.id)
                                  );
                                }}
                                className="accent-[var(--vetaro-accent)] w-4 h-4"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-vetaro-ink truncate">
                                  {l.pacienteNome} {l.tutorNome ? `— ${l.tutorNome}` : ''}
                                </div>
                                <div className="font-mono tabular-nums text-[10px] text-vetaro-muted">
                                  {l.dataExame} · {l.orgaosQtd} órgãos
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={selectedSiteIds.length === 0 || extraindo}
                      onClick={handleExtrairSite}
                      className="w-full py-2.5 rounded-lg bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover text-xs font-semibold transition flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {extraindo ? <Loader2 className="w-4 h-4 animate-spin" /> : <History className="w-4 h-4" />}
                      <span>{extraindo ? 'Extraindo frases...' : 'Extrair Frases Selecionadas'}</span>
                    </button>
                  </>
                )}
              </div>

              {/* Coluna Revisão em lote */}
              <div className="lg:col-span-7 flex flex-col space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-vetaro-ink">
                    Revisão <span className="font-mono tabular-nums text-vetaro-muted">({candidatos.filter((c) => c.checked).length} selecionados)</span>
                  </span>
                  <button
                    type="button"
                    disabled={candidatos.filter((c) => c.checked).length === 0 || salvandoLote}
                    onClick={handleConfirmarLote}
                    className="px-3 py-1.5 rounded-lg bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover text-xs font-semibold transition flex items-center gap-1.5 disabled:opacity-40"
                  >
                    {salvandoLote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>Salvar Selecionados</span>
                  </button>
                </div>

                {candidatos.length === 0 ? (
                  <div className="flex-1 rounded-xl border border-dashed border-vetaro-border p-8 text-center text-xs text-vetaro-muted flex items-center justify-center">
                    Execute a extração ao lado para revisar e aprovar as frases antes de salvá-las no seu dicionário.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1 vetaro-scrollbar">
                    {candidatos.map((c) => (
                      <div
                        key={c._cid}
                        className={`p-2.5 rounded-lg border space-y-1.5 transition ${
                          c.checked
                            ? 'bg-vetaro-subtle border-vetaro-accent/40'
                            : 'bg-vetaro-subtle/40 border-vetaro-border opacity-55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={c.checked}
                              onChange={(e) =>
                                setCandidatos((prev) =>
                                  prev.map((x) => (x._cid === c._cid ? { ...x, checked: e.target.checked } : x))
                                )
                              }
                              className="accent-[var(--vetaro-accent)] w-4 h-4"
                            />
                            <span className="px-1.5 py-0.5 rounded-md bg-vetaro-accent-soft text-[10px] font-semibold text-vetaro-accent">
                              {c.orgao}
                            </span>
                            <span className="text-[10px] font-medium text-vetaro-muted">{c.categoria}</span>
                          </label>
                          {c.ocorrencias > 1 && (
                            <span className="font-mono tabular-nums text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                              {c.ocorrencias}x nos laudos
                            </span>
                          )}
                        </div>
                        <input
                          type="text"
                          value={c.titulo}
                          onChange={(e) =>
                            setCandidatos((prev) =>
                              prev.map((x) => (x._cid === c._cid ? { ...x, titulo: e.target.value } : x))
                            )
                          }
                          className="w-full px-2 py-1 rounded-md bg-vetaro-surface border border-vetaro-border text-xs font-semibold text-vetaro-ink focus:outline-none focus:border-vetaro-accent"
                        />
                        <p className="text-xs text-vetaro-muted leading-relaxed">{c.texto}</p>
                        {c.diagDif && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">DIAG. DIF.: {c.diagDif}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(importModalContent, document.body)
            : importModalContent;
        })()}
    </div>
  );
}
