import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BookMarked,
  Plus,
  Sparkles,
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
  if (/^ADRENAL ESQ|^AE\b/.test(up)) return 'ADRENAL ESQUERDA';
  if (/^ADRENAL DIR|^AD\b/.test(up)) return 'ADRENAL DIREITA';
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
    return false;
  });

  if (pessoais.length > 0) {
    return [...pessoais].sort((a, b) => {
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
  darkMode = true
}) {
  const [orgao, setOrgao] = useState(defaultOrgao || 'BEXIGA');
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('ALTERACAO');
  const [modoInsercao, setModoInsercao] = useState('SUBSTITUIR');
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

  useEffect(() => {
    if (!isOpen) return;
    setErro('');
    if (initialTemplate) {
      setOrgao(normalizarChaveOrgaoClient(initialTemplate.orgao));
      setTitulo(initialTemplate.titulo || '');
      setCategoria(initialTemplate.categoria || 'ALTERACAO');
      setModoInsercao(initialTemplate.modoInsercao || 'SUBSTITUIR');
      setTexto(initialTemplate.texto || '');
      setDiagDif(initialTemplate.diagDif || '');
    } else {
      setOrgao(normalizarChaveOrgaoClient(defaultOrgao || 'BEXIGA'));
      setTitulo('');
      setCategoria('ALTERACAO');
      setModoInsercao('SUBSTITUIR');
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

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
          darkMode ? 'bg-[#0B1620] border-[#1E3545] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-4 py-3 border-b flex items-center justify-between ${
            darkMode ? 'bg-[#09121A] border-[#1E3545]' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-[#00D296]" />
            <h3 className="text-sm font-extrabold">
              {initialTemplate?.id ? 'Editar Template de Frase' : 'Novo Template de Frase'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          {erro && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-bold">
              {erro}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-400">Órgão</label>
              <select
                value={orgao}
                onChange={(e) => setOrgao(e.target.value)}
                className={`w-full px-2.5 py-2 rounded-lg border text-xs font-extrabold focus:outline-none focus:border-[#00D296] ${
                  darkMode ? 'bg-[#122230] border-[#1E3545] text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              >
                {opcoesOrgaos.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-400">Nome curto no botão</label>
              <input
                type="text"
                required
                maxLength={48}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Nefropatia crônica"
                className={`w-full px-2.5 py-2 rounded-lg border text-xs focus:outline-none focus:border-[#00D296] ${
                  darkMode ? 'bg-[#09121A] border-[#1E3545] text-white' : 'bg-white border-slate-300 text-slate-900'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-400">Categoria</label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:outline-none focus:border-[#00D296] ${
                  darkMode ? 'bg-[#122230] border-[#1E3545] text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              >
                <option value="NORMAL">Normalidade</option>
                <option value="ALTERACAO">Alteração frequente</option>
                <option value="OBSERVACAO">Observação / Limitação</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-400">Ao clicar no botão</label>
              <select
                value={modoInsercao}
                onChange={(e) => setModoInsercao(e.target.value)}
                className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:outline-none focus:border-[#00D296] ${
                  darkMode ? 'bg-[#122230] border-[#1E3545] text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              >
                <option value="SUBSTITUIR">Substituir texto do órgão</option>
                <option value="ANEXAR">Anexar ao texto atual</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-slate-400">Texto habitual do laudo</label>
              {!initialTemplate && currentOrganText?.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setTexto(currentOrganText.trim());
                    if (currentOrganDiagDif?.trim() && !diagDif.trim()) {
                      setDiagDif(currentOrganDiagDif.trim());
                    }
                  }}
                  className="text-[11px] font-extrabold text-[#00D296] hover:underline"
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
              className={`w-full rounded-xl border p-2.5 text-xs focus:outline-none focus:border-[#00D296] resize-none leading-relaxed ${
                darkMode ? 'bg-[#09121A] border-[#1E3545] text-slate-100' : 'bg-white border-slate-300 text-slate-900'
              }`}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-400">DIAG. DIF. automático (opcional)</label>
            <input
              type="text"
              value={diagDif}
              onChange={(e) => setDiagDif(e.target.value)}
              placeholder="Ex.: CISTITE INFLAMATÓRIA / INFECCIOSA."
              className={`w-full px-2.5 py-2 rounded-lg border text-xs focus:outline-none focus:border-[#00D296] ${
                darkMode ? 'bg-[#09121A] border-[#1E3545] text-white' : 'bg-white border-slate-300 text-slate-900'
              }`}
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-700/40">
            <button
              type="button"
              onClick={onClose}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                darkMode ? 'border-[#1E3545] bg-[#122230] text-slate-300 hover:text-white' : 'border-slate-300 bg-slate-100 text-slate-700'
              }`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className="px-4 py-2 rounded-xl bg-[#00D296] text-[#052925] text-xs font-black hover:brightness-110 transition flex items-center gap-1.5 disabled:opacity-50"
            >
              {salvando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{salvando ? 'Salvando...' : 'Salvar Template'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function DicionarioTemplatesPanel({
  darkMode = true,
  ordemOrgaos = [],
  onToast
}) {
  const [templates, setTemplates] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtroCat, setFiltroCat] = useState('ALL');
  const [abertos, setAbertos] = useState({});
  const [modalTpl, setModalTpl] = useState({ open: false, template: null, defaultOrgao: 'BEXIGA' });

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
      setTemplates(Array.isArray(res?.templates) ? res.templates : []);
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao carregar dicionário de frases.');
    } finally {
      setCarregando(false);
    }
  }, [onToast]);

  useEffect(() => {
    carregarTemplates();
  }, [carregarTemplates]);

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
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      if (onToast) onToast('Template removido do dicionário.');
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao excluir template.');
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
      setTemplates((prev) => [...criados, ...prev]);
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
    <div className="space-y-3.5 pt-4 border-t border-slate-700/40">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h5 className="text-xs font-black uppercase text-[#00D296] tracking-wider flex items-center gap-1.5">
            <BookMarked className="w-3.5 h-3.5" />
            <span>Dicionário de Frases &amp; Templates por Órgão ({templates.length})</span>
          </h5>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Crie frases de normalidade, alterações e observações por órgão — elas aparecem como botões rápidos no Vetaro Studio.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => abrirImportacao('pdf')}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20 transition flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Importar de PDFs / Laudos</span>
          </button>
          <button
            type="button"
            onClick={() => setModalTpl({ open: true, template: null, defaultOrgao: orgaosExibidos[0] || 'BEXIGA' })}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-black bg-[#00D296] text-[#052925] hover:brightness-110 transition flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Template</span>
          </button>
        </div>
      </div>

      {/* Busca e filtros de categoria */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar template por órgão, título ou frase..."
            className={`w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs focus:outline-none focus:border-[#00D296] ${
              darkMode ? 'bg-[#0A141D] border-slate-800 text-slate-100' : 'bg-white border-slate-300 text-slate-800'
            }`}
          />
        </div>
        <div
          className={`inline-flex rounded-lg p-0.5 border shrink-0 ${
            darkMode ? 'bg-[#0A141D] border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}
        >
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
              className={`px-2 py-1 rounded-md text-[11px] transition ${
                filtroCat === c.id
                  ? 'bg-[#00D296] text-[#052925] font-extrabold'
                  : 'text-slate-400 hover:text-white font-bold'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Acordeão por órgão */}
      {carregando ? (
        <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#00D296]" />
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

            return (
              <div
                key={orgao}
                className={`rounded-xl border overflow-hidden ${
                  darkMode ? 'bg-[#0A141D] border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div
                  onClick={() => setAbertos((prev) => ({ ...prev, [orgao]: !prev[orgao] }))}
                  className="px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-800/30 transition"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#00D296]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    )}
                    <span className="text-xs font-extrabold">{orgao}</span>
                    {normCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#00D296]/15 text-[#00D296] text-[10px] font-bold">
                        {normCount} normal
                      </span>
                    )}
                    {altCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300 text-[10px] font-bold">
                        {altCount} alterações
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setModalTpl({ open: true, template: null, defaultOrgao: orgao });
                    }}
                    className="px-2 py-1 rounded-lg border border-dashed border-[#00D296]/50 text-[#00D296] hover:bg-[#00D296]/15 text-[10px] font-extrabold inline-flex items-center gap-1 transition"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Adicionar frase</span>
                  </button>
                </div>

                {isOpen && (
                  <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-slate-800/60">
                    {filtrados.length === 0 ? (
                      <p className="text-[11px] text-slate-500 py-2">
                        Nenhuma frase personalizada cadastrada para {orgao}. Clique em "+ Adicionar frase" ou importe de PDFs/laudos.
                      </p>
                    ) : (
                      ['NORMAL', 'ALTERACAO', 'OBSERVACAO'].map((cat) => {
                        const grupo = filtrados.filter((t) => t.categoria === cat);
                        if (grupo.length === 0) return null;
                        return (
                          <div key={cat} className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  cat === 'NORMAL'
                                    ? 'bg-[#00D296]'
                                    : cat === 'OBSERVACAO'
                                    ? 'bg-sky-400'
                                    : 'bg-amber-400'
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
                                  className={`p-2.5 rounded-xl border space-y-1.5 ${
                                    darkMode ? 'bg-[#0F1C26] border-slate-800' : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-xs font-extrabold">{tpl.titulo}</span>
                                      <span className="px-1.5 py-0.5 rounded bg-slate-800/70 text-[9px] font-bold text-slate-400">
                                        {tpl.modoInsercao === 'SUBSTITUIR' ? 'Substitui' : 'Anexa'}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setModalTpl({ open: true, template: tpl, defaultOrgao: orgao })}
                                        title="Editar"
                                        className="p-1 rounded text-slate-400 hover:text-[#00D296] transition"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleExcluir(tpl.id)}
                                        title="Excluir"
                                        className="p-1 rounded text-slate-400 hover:text-rose-400 transition"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  <p className="text-[11px] text-slate-300 leading-relaxed">{tpl.texto}</p>
                                  {tpl.diagDif && (
                                    <div className="text-[10px] text-amber-300 font-semibold">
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
        darkMode={darkMode}
        onSaved={(salvo, eraEdicao) => {
          setTemplates((prev) =>
            eraEdicao ? prev.map((t) => (t.id === salvo.id ? salvo : t)) : [salvo, ...prev]
          );
          setAbertos((prev) => ({ ...prev, [normalizarChaveOrgaoClient(salvo.orgao)]: true }));
          if (onToast) onToast(eraEdicao ? 'Template atualizado!' : `Template "${salvo.titulo}" salvo!`);
        }}
      />

      {/* Modal Importação (Até 10 PDFs ou Laudos já feitos no Vetaro) */}
      {importOpen && (
        <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div
            className={`w-full max-w-4xl max-h-[88vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
              darkMode ? 'bg-[#0B1620] border-[#1E3545] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="px-4 py-3 border-b border-slate-800 bg-[#09121A] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <div>
                  <h3 className="text-sm font-extrabold text-white">Importar Frases de Laudos Anteriores</h3>
                  <p className="text-[11px] text-slate-400">
                    Envie até 10 PDFs ou selecione laudos já emitidos na sua conta
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg bg-[#0F1C26] p-0.5 border border-[#1E3545]">
                  <button
                    type="button"
                    onClick={() => setImportTab('pdf')}
                    className={`px-2.5 py-1 rounded-md text-xs font-extrabold flex items-center gap-1 transition ${
                      importTab === 'pdf' ? 'bg-[#00D296] text-[#052925]' : 'text-slate-300'
                    }`}
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    <span>Até 10 PDFs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportTab('site')}
                    className={`px-2.5 py-1 rounded-md text-xs font-extrabold flex items-center gap-1 transition ${
                      importTab === 'site' ? 'bg-[#00D296] text-[#052925]' : 'text-slate-300'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Laudos do Site</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Coluna Fonte */}
              <div className="lg:col-span-5 space-y-3">
                {importTab === 'pdf' ? (
                  <>
                    <label className="block p-5 rounded-xl border-2 border-dashed border-[#1E3545] hover:border-[#00D296]/60 bg-[#09121A] text-center cursor-pointer space-y-1.5 transition">
                      <FileUp className="w-6 h-6 text-[#00D296] mx-auto" />
                      <div className="text-xs font-bold text-slate-200">
                        Selecionar até 10 PDFs ({pdfFiles.length}/10)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        A IA identifica frases habituais por órgão e remove medidas específicas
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
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {pdfFiles.map((f, i) => (
                          <div
                            key={`${f.name}-${i}`}
                            className="px-2.5 py-1.5 rounded-lg bg-[#09121A] border border-[#1E3545] flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-[#00D296] shrink-0" />
                              <span className="truncate">{f.name}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setPdfFiles((prev) => prev.filter((_, idx) => idx !== i))}
                              className="text-slate-500 hover:text-rose-400"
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
                      className="w-full py-2.5 rounded-xl bg-[#00D296] text-[#052925] text-xs font-black hover:brightness-110 transition flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {extraindo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      <span>{extraindo ? 'Analisando PDFs...' : 'Extrair Frases dos PDFs'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-bold text-slate-300 flex items-center justify-between">
                      <span>Selecione laudos já emitidos</span>
                      <span className="text-[#00D296]">{selectedSiteIds.length} selecionado(s)</span>
                    </div>
                    {carregandoSite ? (
                      <div className="py-8 text-center text-xs text-slate-400">Carregando histórico...</div>
                    ) : siteLaudos.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">
                        Nenhum laudo emitido encontrado nesta conta.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                        {siteLaudos.map((l) => {
                          const checked = selectedSiteIds.includes(l.id);
                          return (
                            <label
                              key={l.id}
                              className={`p-2.5 rounded-xl border cursor-pointer flex items-center gap-2.5 transition ${
                                checked
                                  ? 'bg-[#00D296]/10 border-[#00D296]/40'
                                  : 'bg-[#09121A] border-[#1E3545] hover:border-slate-600'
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
                                className="accent-[#00D296] w-4 h-4"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-white truncate">
                                  {l.pacienteNome} {l.tutorNome ? `— ${l.tutorNome}` : ''}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {l.dataExame} • {l.orgaosQtd} órgãos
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
                      className="w-full py-2.5 rounded-xl bg-[#00D296] text-[#052925] text-xs font-black hover:brightness-110 transition flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {extraindo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      <span>{extraindo ? 'Extraindo frases...' : 'Extrair Frases Selecionadas'}</span>
                    </button>
                  </>
                )}
              </div>

              {/* Coluna Revisão em lote */}
              <div className="lg:col-span-7 flex flex-col space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">
                    Revisão ({candidatos.filter((c) => c.checked).length} selecionados)
                  </span>
                  <button
                    type="button"
                    disabled={candidatos.filter((c) => c.checked).length === 0 || salvandoLote}
                    onClick={handleConfirmarLote}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-black hover:brightness-110 transition flex items-center gap-1.5 disabled:opacity-40"
                  >
                    {salvandoLote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>Salvar Selecionados</span>
                  </button>
                </div>

                {candidatos.length === 0 ? (
                  <div className="flex-1 rounded-xl border border-dashed border-[#1E3545] p-8 text-center text-xs text-slate-400 flex items-center justify-center">
                    Execute a extração ao lado para revisar e aprovar as frases antes de salvá-las no seu dicionário.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
                    {candidatos.map((c) => (
                      <div
                        key={c._cid}
                        className={`p-2.5 rounded-xl border space-y-1.5 transition ${
                          c.checked ? 'bg-[#09121A] border-[#00D296]/40' : 'bg-[#09121A]/50 border-slate-800 opacity-50'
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
                              className="accent-[#00D296] w-4 h-4"
                            />
                            <span className="px-1.5 py-0.5 rounded bg-[#122230] text-[10px] font-extrabold text-[#00D296]">
                              {c.orgao}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">{c.categoria}</span>
                          </label>
                          {c.ocorrencias > 1 && (
                            <span className="text-[10px] text-amber-300 font-bold">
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
                          className="w-full px-2 py-1 rounded-lg bg-[#0B1620] border border-[#1E3545] text-xs font-extrabold text-white focus:outline-none focus:border-[#00D296]"
                        />
                        <p className="text-[11px] text-slate-300 leading-relaxed">{c.texto}</p>
                        {c.diagDif && (
                          <div className="text-[10px] text-amber-300 font-semibold">DIAG. DIF.: {c.diagDif}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
