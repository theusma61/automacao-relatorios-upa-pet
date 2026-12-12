import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  FileCheck,
  Eye,
  Edit3,
  Trash2,
  Plus,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  FileText,
  AlertCircle,
  Save,
  Undo2,
  CheckCircle2,
  X,
  Columns,
  Camera,
  GripVertical,
  Palette,
  RotateCcw,
  ArrowLeft,
  User,
  Layers,
  LayoutGrid,
  Share2,
  ScanSearch,
  MoreHorizontal,
  Maximize2,
  Minimize2,
  ExternalLink,
  Mic,
  AlertTriangle,
  ShieldCheck
} from 'lucide-react';
import { api } from '../../services/api';
import { VetaroLogo } from '../icons/VetaroIcons';
import ShareReportModal from './ShareReportModal';
import VoiceDictationButton from '../VoiceDictationButton';
import {
  TemplateFraseModal,
  obterTemplatesParaOrgao,
  normalizarChaveOrgaoClient
} from '../DicionarioTemplatesPanel';
import UltrasoundImageAnalyzer, {
  resolverIndiceOrgaoParaImagem,
  resolverIndiceImagemParaOrgao
} from '../UltrasoundImageAnalyzer';
import LiveA4HtmlPreview from '../LiveA4HtmlPreview';

const FONTES_CIRURGIA = [
  'Calibri, sans-serif',
  'Arial, sans-serif',
  'Helvetica, sans-serif',
  'Roboto, sans-serif',
  'Times New Roman, serif',
  'Segoe UI, sans-serif'
];

const normalizarOrgaoAuditoria = (texto) =>
  String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

const GRUPOS_ORGAO_AUDITORIA = [
  { card: /BEXIGA|VESICULA URIN/, alerta: /\b(BEX|BEXIGA|VESICULA URIN|PAREDE VESICAL)\b/, excluirCard: /BILIAR/ },
  { card: /VESICULA BILIAR|^VESICULA$/, alerta: /\b(VB|VESICULA BILIAR)\b/, excluirCard: /URIN/ },
  { card: /ALCAS|INTESTIN/, alerta: /\b(DUO|DUODENO|JJ|JEJUNO|CD|COLON|ALCAS|INTESTIN)\b/ },
  { card: /ADRENAL/, alerta: /\b(AE|AD|ADRE|ADRD|ADRENAL|GLANDULA ADRENAL|GLANDULAS ADRENAIS)\b/ },
  { card: /^RINS$/, alerta: /\b(RE|RD|RIM ESQUERDO|RIM DIREITO|RINS)\b/ },
  { card: /RIM ESQUERDO/, alerta: /\b(RE|RIM ESQUERDO)\b/ },
  { card: /RIM DIREITO/, alerta: /\b(RD|RIM DIREITO)\b/ },
  { card: /UTERO/, alerta: /\b(UTERO|CUE|CUD)\b/ },
  { card: /OVARIO/, alerta: /\b(OVARIO|OVARIOS|OE|OD)\b/ },
  { card: /TESTICULO/, alerta: /\b(TESTICULO|TESTICULOS|TE|TD)\b/ },
  { card: /CONSIDERACOES|CONCLUSAO|IMPRESSAO/, alerta: /CONSIDERACOES|CONCLUSAO|IMPRESSAO/ }
];

function alertaPertenceAoOrgao(alerta, normOrgaoCard) {
  if (!alerta || !normOrgaoCard) return false;
  const candidatos = [
    alerta.orgao,
    alerta.sigla,
    ...(Array.isArray(alerta.orgaosAfetados) ? alerta.orgaosAfetados : [])
  ]
    .map(normalizarOrgaoAuditoria)
    .filter(Boolean);

  if (candidatos.length === 0) return false;

  for (const nk of candidatos) {
    if (nk === normOrgaoCard) return true;
    if (nk.length >= 4 && (normOrgaoCard.includes(nk) || nk.includes(normOrgaoCard))) {
      // Evita colisão entre VESICULA URINARIA e VESICULA BILIAR
      const umEhBiliar = /BILIAR/.test(nk) || /BILIAR/.test(normOrgaoCard);
      const umEhUrinaria = /URIN/.test(nk) || /URIN/.test(normOrgaoCard);
      if (!(umEhBiliar && umEhUrinaria)) return true;
    }
  }

  const textoCandidatos = candidatos.join(' ');
  return GRUPOS_ORGAO_AUDITORIA.some((g) => {
    if (g.excluirCard && g.excluirCard.test(normOrgaoCard)) return false;
    return g.card.test(normOrgaoCard) && g.alerta.test(textoCandidatos);
  });
}

const TAMANHOS_FONTE_CORPO = [
  '8pt', '8.5pt', '9pt', '9.5pt', '10pt', '10.5pt', '11pt', '11.5pt',
  '12pt', '13pt', '14pt', '15pt', '16pt', '18pt', '20pt', '22pt',
  '24pt', '26pt', '28pt', '30pt'
];

const TAMANHOS_FONTE_TITULO = [
  '10pt', '11pt', '12pt', '13pt', '13.5pt', '14pt', '15pt', '16pt',
  '18pt', '20pt', '22pt', '24pt', '26pt', '28pt', '30pt'
];

const ESPACAMENTOS_TOPICOS = [
  '4pt', '6pt', '8pt', '10pt', '12pt', '14pt', '16pt', '18pt',
  '20pt', '22pt', '24pt', '26pt', '28pt', '30pt'
];

const SECOES_CIRURGIA_META = {
  diagnostico: {
    campo: 'diagnosticoPreCirurgico',
    titulo: 'Diagnóstico Pré-Cirúrgico',
    rows: 2,
    extraClass: ''
  },
  descricao: {
    campo: 'descricaoProcedimento',
    titulo: 'Descrição Técnica do Procedimento',
    rows: 6,
    extraClass: 'font-sans'
  },
  evolucao: {
    campo: 'evolucaoConsideracoes',
    titulo: 'Evolução e Considerações Finais',
    rows: 3,
    extraClass: ''
  }
};

const MACROS_RAPIDAS_ULTRASSOM = [
  {
    label: 'Normal',
    texto: 'Dimensões, contornos, arquitetura e ecogenicidade preservados, sem alterações sonográficas evidentes.',
    substituir: true
  },
  {
    label: 'Lama biliar',
    texto: 'Presença de moderada quantidade de conteúdo ecogênico depositado em porção gravidade-dependente (lama biliar).',
    substituir: false
  },
  {
    label: 'Esplenomegalia discreta',
    texto: 'Dimensões discretamente aumentadas, contornos regulares e parênquima homogêneo (esplenomegalia discreta).',
    substituir: false
  },
  {
    label: 'Sedimento urinário',
    texto: 'Conteúdo anecogênico com presença de pontos ecogênicos em suspensão compatíveis com sedimento celular/cristalúria.',
    substituir: false
  },
  {
    label: 'Linfonodomegalia',
    texto: 'Linfonodos regionais com dimensões discretamente aumentadas e ecogenicidade preservada (linfonodomegalia reacional).',
    substituir: false
  }
];

const ORDEM_SECOES_CIRURGIA_PADRAO = ['diagnostico', 'descricao', 'evolucao'];

function normalizarOrdemSecoesCirurgia(ordem) {
  const res = [];
  if (Array.isArray(ordem)) {
    for (const item of ordem) {
      const k = String(item || '').trim().toLowerCase();
      if (ORDEM_SECOES_CIRURGIA_PADRAO.includes(k) && !res.includes(k)) {
        res.push(k);
      }
    }
  }
  for (const k of ORDEM_SECOES_CIRURGIA_PADRAO) {
    if (!res.includes(k)) res.push(k);
  }
  return res;
}

const ESTILO_ULTRASSOM_BASE = {
  fontFamily: 'Calibri, sans-serif',
  fontSizeCabecalho: '10pt',
  fontSizeBody: '11pt',
  fontSizeTitulo: '14pt',
  paragraphSpacing: '8pt',
  lineHeight: '1.35',
  paginacaoTexto: 'preencher',
  mostrarAssinaturaImagem: true,
  mostrarAssinaturaTexto: true,
  corPrimaria: '#1B365D',
  corSecundaria: '#4A777A',
  marginTop: '20mm',
  marginBottom: '20mm',
  marginLeft: '15mm',
  marginRight: '15mm'
};

const ESTILO_CIRURGIA_BASE = {
  tipoCabecalho: 'logo-esquerda-dados-direita',
  tipoDadosPaciente: 'duas-colunas-limpo',
  estiloSecoes: 'negrito-inline',
  decoracaoTitulo: 'nenhuma',
  posicaoAssinatura: 'centro',
  mostrarAssinaturaImagem: true,
  mostrarAssinaturaTexto: true,
  rotuloResponsavel: 'Responsável',
  tituloDocumento: 'RELATÓRIO CIRÚRGICO',
  subtituloDocumento: '',
  corPrimaria: '#1B365D',
  corSecundaria: '#4A777A',
  fontFamily: 'Calibri, sans-serif',
  fontSizeBody: '11pt',
  fontSizeCabecalho: '11pt',
  fontSizeTitulo: '13.5pt',
  paragraphSpacing: '8pt'
};

function extrairOrgaosDeRelatorio(rep) {
  if (!rep) return [];
  let arr = null;
  if (Array.isArray(rep.laudo) && rep.laudo.length > 0) {
    arr = rep.laudo;
  } else if (Array.isArray(rep.laudoEstruturado) && rep.laudoEstruturado.length > 0) {
    arr = rep.laudoEstruturado;
  } else if (typeof rep.laudo === 'string') {
    try {
      const p = JSON.parse(rep.laudo);
      if (Array.isArray(p) && p.length > 0) arr = p;
    } catch (_) {}
  } else if (typeof rep.laudoEstruturado === 'string') {
    try {
      const p = JSON.parse(rep.laudoEstruturado);
      if (Array.isArray(p) && p.length > 0) arr = p;
    } catch (_) {}
  }

  if (arr) {
    return arr.map((item) => ({
      orgao: (item.orgao || 'ÓRGÃO').trim().toUpperCase(),
      texto: item.texto || item.achados || '',
      diagDif: item.diagDif || ''
    }));
  }

  if (rep.summary && typeof rep.summary === 'string') {
    const linhas = rep.summary.split('\n').filter((l) => l.trim().length > 0);
    const orgaosDetectados = [];
    for (const linha of linhas) {
      const match = linha.match(/^[•\s-]*([^:]+):(.*)$/);
      if (match && match[1]) {
        const nome = match[1].trim().toUpperCase();
        const texto = match[2].trim();
        const ignorar = [
          'PACIENTE',
          'TUTOR',
          'RESPONSÁVEL',
          'RESPONSAVEL',
          'ESPÉCIE',
          'ESPECIE',
          'RAÇA',
          'RACA',
          'DATA',
          'RESPONSÁVEL TÉCNICO',
          'RESPONSAVEL TECNICO',
          'PROCEDIMENTO',
          'DIAGNÓSTICO'
        ];
        if (!ignorar.some((ig) => nome === ig || nome.includes(ig))) {
          orgaosDetectados.push({
            orgao: nome,
            texto: texto,
            diagDif: ''
          });
        }
      }
    }
    if (orgaosDetectados.length > 0) return orgaosDetectados;
  }

  return [];
}

export default function ReportPreviewModal({
  report,
  darkMode,
  newUiEnabled = false,
  initialOrigin = 'generator',
  onClose,
  onToast,
  onUpdateReport
}) {
  if (!report) return null;

  const isSurgery = report.type === 'relatorio' || !!report.cirurgia;
  const initialJobId = useMemo(() => {
    if (report.jobId) return report.jobId;
    if (report.pdfUrl) {
      const match = report.pdfUrl.match(/\/downloads\/([^/?#]+)/);
      if (match) return match[1];
    }
    return '';
  }, [report]);

  const [activeTab, setActiveTab] = useState(() => {
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
    if (isDesktop) return 'split';
    return initialOrigin === 'history' ? 'preview' : 'edit';
  });
  const userTouchedTabRef = useRef(false);
  const handleSelectTab = (tab) => {
    userTouchedTabRef.current = true;
    setActiveTab(tab);
  };
  const [isRecompiling, setIsRecompiling] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [dadosPacienteAbertos, setDadosPacienteAbertos] = useState(false);
  const [estiloCirurgiaAberto, setEstiloCirurgiaAberto] = useState(false);
  const [estiloUltrassomAberto, setEstiloUltrassomAberto] = useState(false);
  const [estiloPadraoUltrassom, setEstiloPadraoUltrassom] = useState(ESTILO_ULTRASSOM_BASE);
  const [estiloUltrassomForm, setEstiloUltrassomForm] = useState(ESTILO_ULTRASSOM_BASE);
  const [temEstiloUltrassomCustom, setTemEstiloUltrassomCustom] = useState(false);
  const [liveHtml, setLiveHtml] = useState('');
  const [isLoadingLiveHtml, setIsLoadingLiveHtml] = useState(false);
  const [liveHtmlError, setLiveHtmlError] = useState('');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [activeOrgaoIdx, setActiveOrgaoIdx] = useState(0);
  const [diagDifAbertos, setDiagDifAbertos] = useState({});
  const [imagensUltrassom, setImagensUltrassom] = useState([]);
  const [dragFotoUsIdx, setDragFotoUsIdx] = useState(null);
  const [dragOverFotoUsIdx, setDragOverFotoUsIdx] = useState(null);
  const loadedJobIdRef = useRef('');
  const recompilarControllerRef = useRef(null);
  const previewHtmlControllerRef = useRef(null);
  const previewHtmlReqIdRef = useRef(0);
  const livePreviewRef = useRef(null);
  const moreMenuRef = useRef(null);
  const mobileMoreRef = useRef(null);
  const studioContainerRef = useRef(null);
  const [studioSection, setStudioSection] = useState('conteudo'); // 'conteudo' | 'paciente' | 'estilo' | 'todos'
  const [studioSplitPct, setStudioSplitPct] = useState(() => {
    try {
      const saved = parseFloat(localStorage.getItem('vetaro_studio_split_pct') || '48');
      return !isNaN(saved) && saved >= 30 && saved <= 70 ? saved : 48;
    } catch (_) {
      return 48;
    }
  });
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const [mobileStyleSheetOpen, setMobileStyleSheetOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [templatesUsuario, setTemplatesUsuario] = useState([]);
  const [novoTplModal, setNovoTplModal] = useState({ open: false, orgao: '', textoAtual: '', diagDifAtual: '' });

  useEffect(() => {
    let ativo = true;
    api.listarTemplatesFrases()
      .then((res) => {
        if (ativo && Array.isArray(res?.templates)) {
          setTemplatesUsuario(res.templates);
        }
      })
      .catch(() => {});
    return () => { ativo = false; };
  }, []);
  const [examesAnteriores, setExamesAnteriores] = useState([]);
  const [evolucaoAberta, setEvolucaoAberta] = useState(false);
  const [metadadosAudio, setMetadadosAudio] = useState(report?.metadadosAudio || null);
  const [audioDrawerAberto, setAudioDrawerAberto] = useState(
    () => (report?.metadadosAudio?.orgaosComConflito || []).length > 0
  );
  const [auditoriaCoerencia, setAuditoriaCoerencia] = useState(report?.auditoriaCoerencia || null);
  const [auditoriaAberta, setAuditoriaAberta] = useState(true);
  const [exameAnteriorIdx, setExameAnteriorIdx] = useState(0);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [syncedOrgaoIdx, setSyncedOrgaoIdx] = useState(-1);
  const orgaoCardRefs = useRef({});
  const shareDocId = report.dbId || initialJobId || (report.id ? String(report.id).replace(/^(ex|cir)-/, '') : '');
  const shareTipo = isSurgery ? 'cirurgia' : 'ultrassom';
  const [isMobileViewport, setIsMobileViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const handleViewportResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobileViewport(mobile);
      if (mobile) {
        setActiveTab((prev) => (prev === 'split' ? 'preview' : prev));
      }
    };
    window.addEventListener('resize', handleViewportResize);
    return () => window.removeEventListener('resize', handleViewportResize);
  }, []);

  useEffect(() => {
    if (!isResizingSplit) return;
    const handleMove = (e) => {
      if (!studioContainerRef.current) return;
      const rect = studioContainerRef.current.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const pct = Math.max(30, Math.min(70, (relX / Math.max(1, rect.width)) * 100));
      setStudioSplitPct(Number(pct.toFixed(1)));
    };
    const handleUp = () => {
      setIsResizingSplit(false);
      try {
        localStorage.setItem('vetaro_studio_split_pct', String(studioSplitPct));
      } catch (_) {}
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [isResizingSplit, studioSplitPct]);

  const selecionarSecaoStudio = (sec) => {
    setStudioSection(sec);
    if (sec === 'paciente') setDadosPacienteAbertos(true);
    if (sec === 'estilo') {
      if (isSurgery) setEstiloCirurgiaAberto(true);
      else setEstiloUltrassomAberto(true);
    }
    if (sec === 'fotos') {
      setTimeout(() => livePreviewRef.current?.scrollToFirstImagePage?.(), 40);
    } else if (sec === 'paciente' || sec === 'conteudo' || sec === 'estilo') {
      setTimeout(() => livePreviewRef.current?.scrollToPage?.(1), 40);
    }
  };

  useEffect(() => {
    if (!moreMenuOpen && !mobileMoreOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreMenuOpen(false);
      }
      if (mobileMoreOpen && mobileMoreRef.current && !mobileMoreRef.current.contains(e.target)) {
        setMobileMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [moreMenuOpen, mobileMoreOpen]);
  const [estiloPadraoCirurgia, setEstiloPadraoCirurgia] = useState(ESTILO_CIRURGIA_BASE);
  const [estiloCirurgiaForm, setEstiloCirurgiaForm] = useState(() => ({
    ...ESTILO_CIRURGIA_BASE,
    ...(report.cirurgia?.estiloOverride || {})
  }));
  const [temEstiloCustomizado, setTemEstiloCustomizado] = useState(
    Boolean(report.cirurgia?.estiloOverride && Object.keys(report.cirurgia.estiloOverride).length > 0)
  );
  const [novoOrgaoNome, setNovoOrgaoNome] = useState('');
  const [adicionandoOrgao, setAdicionandoOrgao] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [draggedOrgaoIdx, setDraggedOrgaoIdx] = useState(null);
  const [dragOverOrgaoIdx, setDragOverOrgaoIdx] = useState(null);
  const dragOrgaoPermitidoRef = useRef(false);
  const [ordemSecoesCirurgia, setOrdemSecoesCirurgia] = useState(() =>
    normalizarOrdemSecoesCirurgia(report.cirurgia?.ordemSecoes)
  );
  const [draggedSecaoCirIdx, setDraggedSecaoCirIdx] = useState(null);
  const [dragOverSecaoCirIdx, setDragOverSecaoCirIdx] = useState(null);
  const dragSecaoCirPermitidoRef = useRef(false);

  // URLs dinâmicas dos arquivos
  const [pdfUrlLive, setPdfUrlLive] = useState(report.pdfUrl || '');
  const [docxUrlLive, setDocxUrlLive] = useState(report.docxUrl || '');

  const pdfDirectUrl = useMemo(() => {
    if (!pdfUrlLive) return '';
    return `${pdfUrlLive}${pdfUrlLive.includes('?') ? '&' : '?'}inline=1#toolbar=0`;
  }, [pdfUrlLive]);

  // Estado dos dados do Paciente
  const [pacienteForm, setPacienteForm] = useState(() => {
    if (report.paciente && typeof report.paciente === 'object') {
      return {
        nome: report.paciente.nome || '',
        especie: report.paciente.especie || 'Canina',
        raca: report.paciente.raca || 'SRD',
        idade: report.paciente.idade || '',
        sexo: report.paciente.sexo || 'Macho',
        peso: report.paciente.peso || '',
        tutor: report.paciente.tutor || report.tutor || '',
        requisitante: report.paciente.requisitante || '',
        data: report.paciente.data || ''
      };
    }
    return {
      nome: report.patient ? report.patient.split('(')[0].trim() : 'Paciente',
      especie: report.patient && report.patient.includes('Felina') ? 'Felina' : 'Canina',
      raca: 'SRD',
      idade: '',
      sexo: 'Macho',
      peso: '',
      tutor: report.tutor || '',
      requisitante: '',
      data: report.date || ''
    };
  });

  // Estado dos órgãos do laudo (Ultrassom)
  const [laudoForm, setLaudoForm] = useState(() => {
    const extraidos = extrairOrgaosDeRelatorio(report);
    if (extraidos.length > 0) return extraidos;
    return [
      { orgao: 'BEXIGA', texto: 'Repleta, paredes finas e regulares, conteúdo anecogênico límpido.', diagDif: '' },
      { orgao: 'RIM ESQUERDO', texto: 'Dimensões normais, contornos regulares, relação corticomedular preservada.', diagDif: '' },
      { orgao: 'RIM DIREITO', texto: 'Dimensões normais, contornos regulares, relação corticomedular preservada.', diagDif: '' },
      { orgao: 'BAÇO', texto: 'Dimensões normais, contornos regulares, parênquima homogêneo e ecotextura habitual.', diagDif: '' },
      { orgao: 'ESTÔMAGO', texto: 'Paredes preservadas, estratificação parietal evidente, conteúdo mucoso habitual.', diagDif: '' },
      { orgao: 'FÍGADO', texto: 'Dimensões normais, contornos regulares, parênquima homogêneo e ecogenicidade mantida.', diagDif: '' },
      { orgao: 'VESÍCULA BILIAR', texto: 'Repleta, paredes finas e regulares, conteúdo anecogênico límpido.', diagDif: '' },
      { orgao: 'ALÇAS INTESTINAIS', texto: 'Espessura parietal conservada, motilidade preservada nos segmentos avaliados.', diagDif: '' },
      { orgao: 'PÂNCREAS', texto: 'Região pancreática sem alterações ecográficas evidentes.', diagDif: '' },
      { orgao: 'ADRENAIS', texto: 'Dimensões e arquitetura habituais para a espécie.', diagDif: '' },
      { orgao: 'CAVIDADE ABDOMINAL', texto: 'Ausência de líquido livre cavitário.', diagDif: '' }
    ];
  });

  // Estado dos campos da cirurgia (se for cirurgia)
  const [cirurgiaForm, setCirurgiaForm] = useState(() => {
    const c = report.cirurgia || {};
    return {
      procedimento: c.procedimento || report.title?.replace('Relatório Cirúrgico — ', '') || 'Procedimento Cirúrgico',
      diagnosticoPreCirurgico: c.diagnosticoPreCirurgico || '',
      descricaoProcedimento: c.descricaoProcedimento || (typeof report.summary === 'string' ? report.summary : ''),
      evolucaoConsideracoes: c.evolucaoConsideracoes || ''
    };
  });

  // Estado das fotos intraoperatórias e legendas editáveis (Cirurgia)
  const [fotosCirurgia, setFotosCirurgia] = useState(() => {
    if (Array.isArray(report.fotos) && report.fotos.length > 0) {
      return report.fotos.map((f, idx) => ({
        index: f.index ?? idx,
        nome: f.nome || `foto_${idx + 1}.jpg`,
        url: f.url || f.previewUrl || '',
        legenda: f.legenda || `Figura ${idx + 1} - Registro fotográfico intraoperatório / peça cirúrgica`
      }));
    }
    return [];
  });

  // Backup para restaurar caso o usuário queira descartar
  const [backupOriginal, setBackupOriginal] = useState(null);

  // Efeito para sincronizar e carregar dados estruturados completos do exame (apenas quando muda o job/relatório aberto)
  useEffect(() => {
    if (!report) return;
    const chaveAtual = `${initialJobId || report.id || ''}_${isSurgery ? 'cir' : 'us'}`;
    if (loadedJobIdRef.current === chaveAtual && initialJobId) {
      return;
    }
    loadedJobIdRef.current = chaveAtual;

    setPdfUrlLive(report.pdfUrl || '');
    setDocxUrlLive(report.docxUrl || '');
    setLiveHtml('');
    setLiveHtmlError('');
    setDiagDifAbertos({});
    setActiveOrgaoIdx(0);

    // 1. Dados do Paciente
    let pac = {
      nome: report.patient ? report.patient.split('(')[0].trim() : 'Paciente',
      especie: report.patient && report.patient.includes('Felina') ? 'Felina' : 'Canina',
      raca: 'SRD',
      idade: '',
      sexo: 'Macho',
      peso: '',
      tutor: report.tutor || '',
      requisitante: '',
      data: report.date || ''
    };
    if (report.paciente && typeof report.paciente === 'object') {
      pac = {
        nome: report.paciente.nome || pac.nome,
        especie: report.paciente.especie || pac.especie,
        raca: report.paciente.raca || pac.raca,
        idade: report.paciente.idade || pac.idade,
        sexo: report.paciente.sexo || pac.sexo,
        peso: report.paciente.peso || pac.peso,
        tutor: report.paciente.tutor || report.tutor || pac.tutor,
        requisitante: report.paciente.requisitante || pac.requisitante,
        data: report.paciente.data || pac.data
      };
    }
    setPacienteForm(pac);

    // 2. Dados do Ultrassom / Cirurgia
    if (isSurgery) {
      const c = report.cirurgia || {};
      const cirForm = {
        procedimento: c.procedimento || report.title?.replace('Relatório Cirúrgico — ', '') || 'Procedimento Cirúrgico',
        diagnosticoPreCirurgico: c.diagnosticoPreCirurgico || '',
        descricaoProcedimento: c.descricaoProcedimento || (typeof report.summary === 'string' ? report.summary : ''),
        evolucaoConsideracoes: c.evolucaoConsideracoes || ''
      };
      setCirurgiaForm(cirForm);
      setOrdemSecoesCirurgia(normalizarOrdemSecoesCirurgia(c.ordemSecoes));

      setMetadadosAudio(null);
      setAuditoriaCoerencia(null);
      if (Array.isArray(report.fotos) && report.fotos.length > 0) {
        setFotosCirurgia(
          report.fotos.map((f, idx) => ({
            index: f.index ?? idx,
            nome: f.nome || `foto_${idx + 1}.jpg`,
            url: f.url || f.previewUrl || '',
            legenda: f.legenda || `Figura ${idx + 1} - Registro fotográfico intraoperatório / peça cirúrgica`
          }))
        );
      } else {
        setFotosCirurgia([]);
      }

      if (initialJobId) {
        setLoadingData(true);
        api.getCirurgiaDados(initialJobId)
          .then((dados) => {
            if (dados && dados.cirurgia) {
              setCirurgiaForm((prev) => ({
                procedimento: dados.cirurgia.procedimento || prev.procedimento,
                diagnosticoPreCirurgico: dados.cirurgia.diagnosticoPreCirurgico || prev.diagnosticoPreCirurgico,
                descricaoProcedimento: dados.cirurgia.descricaoProcedimento || prev.descricaoProcedimento,
                evolucaoConsideracoes: dados.cirurgia.evolucaoConsideracoes || prev.evolucaoConsideracoes
              }));
              if (Array.isArray(dados.cirurgia.ordemSecoes) && dados.cirurgia.ordemSecoes.length > 0) {
                setOrdemSecoesCirurgia(normalizarOrdemSecoesCirurgia(dados.cirurgia.ordemSecoes));
              }
            }
            if (dados && dados.paciente) {
              setPacienteForm((prev) => ({
                ...prev,
                nome: dados.paciente.nome || prev.nome,
                especie: dados.paciente.especie || prev.especie,
                raca: dados.paciente.raca || prev.raca,
                sexo: dados.paciente.sexo || prev.sexo,
                idade: dados.paciente.idade || prev.idade,
                peso: dados.paciente.peso || prev.peso,
                tutor: dados.paciente.tutor || prev.tutor,
                requisitante: dados.paciente.requisitante || prev.requisitante,
                data: dados.paciente.data || prev.data
              }));
            }
            if (dados && Array.isArray(dados.fotos)) {
              setFotosCirurgia(dados.fotos);
            }
            if (dados && dados.estiloPadrao) {
              const padraoMerged = { ...ESTILO_CIRURGIA_BASE, ...dados.estiloPadrao };
              setEstiloPadraoCirurgia(padraoMerged);
              if (dados.estiloOverride && Object.keys(dados.estiloOverride).length > 0) {
                setEstiloCirurgiaForm({ ...padraoMerged, ...dados.estiloOverride });
                setTemEstiloCustomizado(true);
              } else {
                setEstiloCirurgiaForm(padraoMerged);
                setTemEstiloCustomizado(false);
              }
            }
            if (dados && dados.pdfUrl) {
              setPdfUrlLive((prev) => (prev && prev.includes('?v=') && !dados.pdfUrl.includes('?v=') ? prev : dados.pdfUrl));
            }
            if (dados && dados.docxUrl) {
              setDocxUrlLive((prev) => (prev && prev.includes('?v=') && !dados.docxUrl.includes('?v=') ? prev : dados.docxUrl));
            }
          })
          .catch((err) => console.warn('Aviso ao carregar dados de cirurgia:', err))
          .finally(() => setLoadingData(false));
      }
    } else {
      // Ultrassom
      const metaInicial = report?.metadadosAudio || null;
      setMetadadosAudio(metaInicial);
      setAudioDrawerAberto((metaInicial?.orgaosComConflito || []).length > 0);
      const audInicial = report?.auditoriaCoerencia || null;
      setAuditoriaCoerencia(audInicial);
      setAuditoriaAberta(true);
      const orgaosIniciais = extrairOrgaosDeRelatorio(report);
      if (orgaosIniciais.length > 0) {
        setLaudoForm(orgaosIniciais);
      }
      if (initialJobId) {
        if (orgaosIniciais.length === 0) setLoadingData(true);
        api.getExameDados(initialJobId)
          .then((dados) => {
            if (dados && Array.isArray(dados.laudo) && dados.laudo.length > 0) {
              const orgaosServidor = dados.laudo.map((item) => ({
                orgao: (item.orgao || 'ÓRGÃO').trim().toUpperCase(),
                texto: item.texto || item.achados || '',
                diagDif: item.diagDif || ''
              }));
              setLaudoForm(orgaosServidor);
            }
            if (dados && Array.isArray(dados.imagens)) {
              setImagensUltrassom(dados.imagens);
            }
            if (dados) {
              const nextMetaAudio = dados.metadadosAudio || null;
              setMetadadosAudio(nextMetaAudio);
              if ((nextMetaAudio?.orgaosComConflito || []).length > 0) {
                setAudioDrawerAberto(true);
              }
              setAuditoriaCoerencia(dados.auditoriaCoerencia || null);
            }
            if (dados && dados.paciente) {
              setPacienteForm((prev) => ({
                ...prev,
                nome: dados.paciente.nome || prev.nome,
                especie: dados.paciente.especie || prev.especie,
                raca: dados.paciente.raca || prev.raca,
                idade: dados.paciente.idade || prev.idade,
                sexo: dados.paciente.sexo || prev.sexo,
                peso: dados.paciente.peso || prev.peso,
                tutor: dados.paciente.tutor || prev.tutor,
                requisitante: dados.paciente.requisitante || prev.requisitante,
                data: dados.paciente.data || prev.data
              }));
            }
            if (dados && dados.estiloPadrao) {
              const padraoUs = { ...ESTILO_ULTRASSOM_BASE, ...dados.estiloPadrao };
              setEstiloPadraoUltrassom(padraoUs);
              if (dados.estiloOverride && Object.keys(dados.estiloOverride).length > 0) {
                setEstiloUltrassomForm({ ...padraoUs, ...dados.estiloOverride });
                setTemEstiloUltrassomCustom(true);
              } else {
                setEstiloUltrassomForm(padraoUs);
                setTemEstiloUltrassomCustom(false);
              }
            }
            if (dados && dados.pdfUrl) {
              setPdfUrlLive((prev) => (prev && prev.includes('?v=') && !dados.pdfUrl.includes('?v=') ? prev : dados.pdfUrl));
            }
            if (dados && dados.docxUrl) {
              setDocxUrlLive((prev) => (prev && prev.includes('?v=') && !dados.docxUrl.includes('?v=') ? prev : dados.docxUrl));
            }
          })
          .catch((err) => console.warn('Aviso ao carregar dados do ultrassom:', err))
          .finally(() => setLoadingData(false));
      }
    }
    setHasUnsavedChanges(false);
  }, [report, initialJobId, isSurgery]);

  // Atualiza backup original quando os dados são carregados e não há alterações pendentes
  useEffect(() => {
    if (!hasUnsavedChanges && (laudoForm.length > 0 || cirurgiaForm.descricaoProcedimento)) {
      setBackupOriginal({
        paciente: JSON.parse(JSON.stringify(pacienteForm)),
        laudo: JSON.parse(JSON.stringify(laudoForm)),
        cirurgia: JSON.parse(JSON.stringify(cirurgiaForm)),
        fotosCirurgia: JSON.parse(JSON.stringify(fotosCirurgia)),
        ordemSecoesCirurgia: [...ordemSecoesCirurgia],
        estiloCirurgia: JSON.parse(JSON.stringify(estiloCirurgiaForm)),
        temEstiloCustomizado
      });
    }
  }, [hasUnsavedChanges, laudoForm.length, cirurgiaForm.descricaoProcedimento, fotosCirurgia.length]);

  const handlePacienteChange = (campo, valor) => {
    setPacienteForm((prev) => ({ ...prev, [campo]: valor }));
    setHasUnsavedChanges(true);
  };

  const handleAlterarOrgao = (index, campo, valor) => {
    setLaudoForm((prev) => {
      const clone = [...prev];
      clone[index] = { ...clone[index], [campo]: valor };
      return clone;
    });
    setHasUnsavedChanges(true);
  };

  const handleRemoverOrgao = (index) => {
    const orgaoNome = laudoForm[index]?.orgao || 'o órgão';
    if (window.confirm(`Deseja remover "${orgaoNome}" deste laudo?`)) {
      setLaudoForm((prev) => prev.filter((_, i) => i !== index));
      setHasUnsavedChanges(true);
      if (onToast) onToast(`Órgão "${orgaoNome}" removido da lista.`);
    }
  };

  const handleMoverOrgao = (index, direcao) => {
    setLaudoForm((prev) => {
      const novoIndex = direcao === 'cima' ? index - 1 : index + 1;
      if (novoIndex < 0 || novoIndex >= prev.length) return prev;
      const clone = [...prev];
      const temp = clone[index];
      clone[index] = clone[novoIndex];
      clone[novoIndex] = temp;
      return clone;
    });
    setHasUnsavedChanges(true);
  };

  const handleReordenarOrgao = (origemIdx, destinoIdx) => {
    if (origemIdx === null || destinoIdx === null || origemIdx === destinoIdx) return;
    setLaudoForm((prev) => {
      if (origemIdx < 0 || origemIdx >= prev.length || destinoIdx < 0 || destinoIdx >= prev.length) return prev;
      const clone = [...prev];
      const [movido] = clone.splice(origemIdx, 1);
      clone.splice(destinoIdx, 0, movido);
      return clone;
    });
    setHasUnsavedChanges(true);
  };

  const handleAdicionarNovoOrgao = (nome) => {
    const nomeFinal = (nome || novoOrgaoNome || '').trim().toUpperCase();
    if (!nomeFinal) return;

    setLaudoForm((prev) => [
      ...prev,
      {
        orgao: nomeFinal,
        texto: 'Dimensões normais, contornos regulares e ecotextura homogênea sem alterações.',
        diagDif: ''
      }
    ]);
    setNovoOrgaoNome('');
    setAdicionandoOrgao(false);
    setHasUnsavedChanges(true);
    if (onToast) onToast(`Órgão "${nomeFinal}" adicionado com sucesso!`);
  };

  const handleCirurgiaChange = (campo, valor) => {
    setCirurgiaForm((prev) => ({ ...prev, [campo]: valor }));
    setHasUnsavedChanges(true);
  };

  const handleMoverSecaoCirurgia = (index, direcao) => {
    setOrdemSecoesCirurgia((prev) => {
      const novoIndex = direcao === 'cima' ? index - 1 : index + 1;
      if (novoIndex < 0 || novoIndex >= prev.length) return prev;
      const clone = [...prev];
      const temp = clone[index];
      clone[index] = clone[novoIndex];
      clone[novoIndex] = temp;
      return clone;
    });
    setHasUnsavedChanges(true);
  };

  const handleReordenarSecaoCirurgia = (origemIdx, destinoIdx) => {
    if (origemIdx === null || destinoIdx === null || origemIdx === destinoIdx) return;
    setOrdemSecoesCirurgia((prev) => {
      if (origemIdx < 0 || origemIdx >= prev.length || destinoIdx < 0 || destinoIdx >= prev.length) return prev;
      const clone = [...prev];
      const [movido] = clone.splice(origemIdx, 1);
      clone.splice(destinoIdx, 0, movido);
      return clone;
    });
    setHasUnsavedChanges(true);
  };

  const handleEstiloCirurgiaChange = (campo, valor) => {
    setEstiloCirurgiaForm((prev) => ({ ...prev, [campo]: valor }));
    setTemEstiloCustomizado(true);
    setHasUnsavedChanges(true);
  };

  const handleResetarEstiloCirurgia = () => {
    setEstiloCirurgiaForm({ ...estiloPadraoCirurgia });
    setTemEstiloCustomizado(false);
    setHasUnsavedChanges(true);
    if (onToast) onToast('Visual redefinido para o padrão das Configurações.');
  };

  const handleEstiloUltrassomChange = (campo, valor) => {
    setEstiloUltrassomForm((prev) => ({ ...prev, [campo]: valor }));
    setTemEstiloUltrassomCustom(true);
    setHasUnsavedChanges(true);
  };

  const handleResetarEstiloUltrassom = () => {
    setEstiloUltrassomForm({ ...estiloPadraoUltrassom });
    setTemEstiloUltrassomCustom(false);
    setHasUnsavedChanges(true);
    if (onToast) onToast('Visual do laudo redefinido para o padrão das Configurações.');
  };

  const handleAlterarLegendaFoto = (index, novaLegenda) => {
    setFotosCirurgia((prev) =>
      prev.map((foto, i) => (i === index ? { ...foto, legenda: novaLegenda } : foto))
    );
    setHasUnsavedChanges(true);
  };

  const handleRestaurar = () => {
    if (window.confirm('Deseja descartar as alterações feitas e voltar ao texto original da IA?')) {
      setPacienteForm(JSON.parse(JSON.stringify(backupOriginal.paciente)));
      setLaudoForm(JSON.parse(JSON.stringify(backupOriginal.laudo)));
      setCirurgiaForm(JSON.parse(JSON.stringify(backupOriginal.cirurgia)));
      if (backupOriginal.fotosCirurgia) setFotosCirurgia(JSON.parse(JSON.stringify(backupOriginal.fotosCirurgia)));
      if (backupOriginal.ordemSecoesCirurgia) setOrdemSecoesCirurgia([...backupOriginal.ordemSecoesCirurgia]);
      if (backupOriginal.estiloCirurgia) setEstiloCirurgiaForm(JSON.parse(JSON.stringify(backupOriginal.estiloCirurgia)));
      if (backupOriginal.temEstiloCustomizado !== undefined) setTemEstiloCustomizado(backupOriginal.temEstiloCustomizado);
      setHasUnsavedChanges(false);
      if (onToast) onToast('Alterações descartadas.');
    }
  };

  const handleSalvarERecompilar = async (opcoesExec = {}) => {
    const silent = Boolean(opcoesExec?.silent);
    if (!initialJobId) {
      if (!silent && onToast) onToast('Identificador de exame ausente para recompilação direta.');
      return null;
    }

    if (recompilarControllerRef.current) {
      recompilarControllerRef.current.abort();
    }
    const controller = new AbortController();
    recompilarControllerRef.current = controller;
    setIsRecompiling(true);
    try {
      let res;
      if (isSurgery) {
        const legendasFotos = fotosCirurgia.map((f) => f.legenda || '');
        res = await api.recompilarCirurgia({
          jobId: initialJobId,
          paciente: pacienteForm,
          cirurgia: { ...cirurgiaForm, legendasFotos, ordemSecoes: ordemSecoesCirurgia },
          legendasFotos,
          estiloOverride: temEstiloCustomizado ? estiloCirurgiaForm : null
        }, { signal: controller.signal });
        if (Array.isArray(res.fotos)) {
          setFotosCirurgia(res.fotos);
        }
      } else {
        res = await api.recompilarUltrassom({
          jobId: initialJobId,
          paciente: pacienteForm,
          laudo: laudoForm,
          estiloOverride: temEstiloUltrassomCustom ? estiloUltrassomForm : null,
          ...(imagensUltrassom.length > 0 ? { ordemImagens: imagensUltrassom.map((f) => f.nome) } : {})
        }, { signal: controller.signal });
      }

      setPdfUrlLive(res.pdfUrl || pdfUrlLive);
      setDocxUrlLive(res.docxUrl || docxUrlLive);
      setHasUnsavedChanges(false);

      if (onUpdateReport) {
        onUpdateReport({
          ...report,
          pdfUrl: res.pdfUrl,
          docxUrl: res.docxUrl,
          paciente: res.paciente,
          laudo: res.laudo,
          cirurgia: res.cirurgia,
          fotos: res.fotos || fotosCirurgia,
          patient: `${res.paciente?.nome || pacienteForm.nome} (${res.paciente?.especie || pacienteForm.especie})`,
          tutor: res.paciente?.tutor || pacienteForm.tutor
        });
      }

      if (!silent) {
        const novasAprendidas = !isSurgery ? (res?.aprendizadoResumo?.novasAtivadas || []) : [];
        if (onToast) {
          if (novasAprendidas.length > 0) {
            onToast(
              `Laudo atualizado! Novo PDF e Word gerados · ${novasAprendidas.length} nova(s) preferência(s) incorporada(s) às instruções da IA.`
            );
          } else {
            onToast('✅ Laudo atualizado! Novo PDF e Word gerados com sucesso.');
          }
        }
        setActiveTab((prev) => (prev === 'edit' ? 'preview' : prev));
      }
      return res;
    } catch (err) {
      if (err?.name === 'AbortError') return null;
      if (onToast) onToast('Erro ao recompilar laudo: ' + err.message);
      return null;
    } finally {
      if (recompilarControllerRef.current === controller) {
        setIsRecompiling(false);
      }
    }
  };

  // Pré-visualização HTML A4 em tempo real (zero Puppeteer / zero DOCX — ~5ms no servidor)
  const atualizarPreviewHtmlAoVivo = async () => {
    if (!initialJobId) return;
    const reqId = ++previewHtmlReqIdRef.current;
    if (previewHtmlControllerRef.current) {
      previewHtmlControllerRef.current.abort();
    }
    const controller = new AbortController();
    previewHtmlControllerRef.current = controller;
    setIsLoadingLiveHtml(true);
    setLiveHtmlError('');

    try {
      let html = '';
      if (isSurgery) {
        const legendasFotos = fotosCirurgia.map((f) => f.legenda || '');
        html = await api.previewCirurgiaHtml({
          jobId: initialJobId,
          paciente: pacienteForm,
          cirurgia: { ...cirurgiaForm, legendasFotos, ordemSecoes: ordemSecoesCirurgia },
          legendasFotos,
          estiloOverride: temEstiloCustomizado ? estiloCirurgiaForm : null
        }, { signal: controller.signal });
      } else {
        html = await api.previewUltrassomHtml({
          jobId: initialJobId,
          paciente: pacienteForm,
          laudo: laudoForm,
          estiloOverride: temEstiloUltrassomCustom ? estiloUltrassomForm : null,
          ...(imagensUltrassom.length > 0 ? { ordemImagens: imagensUltrassom.map((f) => f.nome) } : {})
        }, { signal: controller.signal });
      }
      if (reqId !== previewHtmlReqIdRef.current) return;
      setLiveHtml(html);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (reqId === previewHtmlReqIdRef.current) {
        setLiveHtmlError(err.message || 'Falha ao atualizar pré-visualização A4.');
      }
    } finally {
      if (reqId === previewHtmlReqIdRef.current) {
        setIsLoadingLiveHtml(false);
      }
    }
  };

  // Garante que PDF/Word oficiais sejam compilados antes de baixar/abrir/compartilhar se houver alterações pendentes
  const dispararDownloadUrl = (url) => {
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleBaixarPdf = async (e) => {
    if (!hasUnsavedChanges || !initialJobId) {
      if (onToast) onToast('PDF baixado com sucesso!');
      return;
    }
    e.preventDefault();
    if (isRecompiling) return;
    const res = await handleSalvarERecompilar({ silent: true });
    if (res?.pdfUrl) {
      dispararDownloadUrl(res.pdfUrl);
      if (onToast) onToast('✅ Alterações salvas e PDF oficial baixado!');
    }
  };

  const handleBaixarWord = async (e) => {
    if (!hasUnsavedChanges || !initialJobId) {
      if (onToast) onToast('Arquivo Word (.docx) baixado com sucesso!');
      return;
    }
    e.preventDefault();
    if (isRecompiling) return;
    const res = await handleSalvarERecompilar({ silent: true });
    if (res?.docxUrl) {
      dispararDownloadUrl(res.docxUrl);
      if (onToast) onToast('✅ Alterações salvas e arquivo Word (.docx) baixado!');
    }
  };

  const handleAbrirPdfNovaAba = async (e) => {
    if (!hasUnsavedChanges || !initialJobId) return;
    e.preventDefault();
    if (isRecompiling) return;
    const novaAba = window.open('about:blank', '_blank', 'noopener,noreferrer');
    const res = await handleSalvarERecompilar({ silent: true });
    if (res?.pdfUrl) {
      if (novaAba) {
        novaAba.location.href = res.pdfUrl;
      } else {
        dispararDownloadUrl(res.pdfUrl);
      }
    } else if (novaAba) {
      novaAba.close();
    }
  };

  const handleAbrirCompartilhamento = async () => {
    if (hasUnsavedChanges && initialJobId && !isRecompiling) {
      const res = await handleSalvarERecompilar({ silent: true });
      if (!res) return;
    }
    setShareModalOpen(true);
  };

  const handleSalvarERecompilarRef = useRef(handleSalvarERecompilar);
  useEffect(() => {
    handleSalvarERecompilarRef.current = handleSalvarERecompilar;
  });

  // Atalhos de teclado no Vetaro Studio: Ctrl+S (recompilar) e Ctrl+Enter (compartilhar)
  useEffect(() => {
    if (!report) return undefined;
    const handleStudioKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = String(e.key || '').toLowerCase();
      if (key === 's') {
        e.preventDefault();
        if (initialJobId && !isRecompiling) {
          handleSalvarERecompilarRef.current();
        }
      } else if (key === 'enter') {
        e.preventDefault();
        if (hasUnsavedChanges && initialJobId && !isRecompiling) {
          Promise.resolve(handleSalvarERecompilarRef.current({ silent: true })).then(() => {
            setShareModalOpen(true);
          });
        } else {
          setShareModalOpen(true);
        }
      }
    };
    window.addEventListener('keydown', handleStudioKeyDown);
    return () => window.removeEventListener('keydown', handleStudioKeyDown);
  }, [report, initialJobId, isRecompiling, hasUnsavedChanges]);

  // Sprint 3 — Busca leve de exames anteriores do mesmo paciente para comparativo clínico
  useEffect(() => {
    if (!report || isSurgery) {
      setExamesAnteriores([]);
      setEvolucaoAberta(false);
      return undefined;
    }
    const nomePac = String(pacienteForm?.nome || report?.paciente?.nome || '').trim();
    if (nomePac.length < 2 || /^n[aã]o identificado$/i.test(nomePac)) {
      setExamesAnteriores([]);
      return undefined;
    }
    let cancelled = false;
    api
      .getHistoricoPaciente({ nome: nomePac, excluirId: report?.dbId || '', limit: 5 })
      .then((res) => {
        if (cancelled) return;
        const lista = Array.isArray(res?.exames) ? res.exames : [];
        setExamesAnteriores(lista);
        setExameAnteriorIdx(0);
      })
      .catch(() => {
        if (!cancelled) setExamesAnteriores([]);
      });
    return () => {
      cancelled = true;
    };
  }, [report?.dbId, report?.id, isSurgery, pacienteForm?.nome]);

  useEffect(() => {
    return () => {
      if (recompilarControllerRef.current) {
        recompilarControllerRef.current.abort();
      }
      if (previewHtmlControllerRef.current) {
        previewHtmlControllerRef.current.abort();
      }
    };
  }, []);

  // Preview A4 em tempo real via HTML leve (zero Puppeteer, zero DOCX — ~3ms na VPS)
  // Só compila PDF oficial no Chromium quando o veterinário clicar em Salvar / Baixar / Compartilhar.
  const previewVisivel = activeTab === 'preview' || activeTab === 'split';
  useEffect(() => {
    if (!previewVisivel || loadingData || !initialJobId) return undefined;

    const delayMs = liveHtml ? 180 : 0;
    const timer = setTimeout(() => {
      atualizarPreviewHtmlAoVivo();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [
    previewVisivel,
    loadingData,
    initialJobId,
    isSurgery,
    pacienteForm,
    cirurgiaForm,
    ordemSecoesCirurgia,
    estiloCirurgiaForm,
    temEstiloCustomizado,
    fotosCirurgia,
    laudoForm,
    imagensUltrassom,
    estiloUltrassomForm,
    temEstiloUltrassomCustom
  ]);

  // URL para exibição inline do PDF dentro do iframe
  const iframePdfSrc = useMemo(() => {
    if (!pdfUrlLive) return '';
    const sep = pdfUrlLive.includes('?') ? '&' : '?';
    return `${pdfUrlLive}${sep}inline=1#toolbar=0&navpanes=0&view=FitH`;
  }, [pdfUrlLive]);

  const orgaosSugeridos = [
    'PÂNCREAS',
    'ADRENAIS',
    'LÍQUIDO LIVRE',
    'LINFONODOS',
    'ESTÔMAGO',
    'DUODENO',
    'JEJUNO',
    'CÓLON',
    'PRÓSTATA',
    'TESTÍCULOS',
    'ÚTERO',
    'OVÁRIOS'
  ];

  const isStudioMode = Boolean(newUiEnabled);
  const isStudioMobile = isStudioMode && isMobileViewport;
  const isAnaliseMode = activeTab === 'analise' && !isSurgery && imagensUltrassom.length > 0;

  useEffect(() => {
    if (
      initialOrigin === 'generator' &&
      !isSurgery &&
      !userTouchedTabRef.current &&
      imagensUltrassom.length > 0 &&
      typeof window !== 'undefined' &&
      window.innerWidth >= 1024
    ) {
      setStudioSection('conteudo');
      setActiveTab('analise');
    }
  }, [initialOrigin, isSurgery, imagensUltrassom.length]);

  useEffect(() => {
    if (!isAnaliseMode) {
      setSyncedOrgaoIdx(-1);
      return;
    }
    const imgAtual = imagensUltrassom[activeImageIdx];
    const matchIdx = resolverIndiceOrgaoParaImagem(imgAtual, laudoForm);
    setSyncedOrgaoIdx(matchIdx);
    if (matchIdx !== -1 && orgaoCardRefs.current[matchIdx]) {
      try {
        orgaoCardRefs.current[matchIdx].scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        });
      } catch (_) {}
    }
  }, [isAnaliseMode, activeImageIdx, imagensUltrassom, laudoForm.length]);

  const mostrarCardPaciente = !isAnaliseMode && (!isStudioMode || studioSection === 'paciente');
  const mostrarCardEstilo = !isAnaliseMode && (!isStudioMode || studioSection === 'estilo');
  const mostrarCardConteudo = isAnaliseMode || !isStudioMode || studioSection === 'conteudo';
  const mostrarCardFotos = !isAnaliseMode && !isSurgery && imagensUltrassom.length > 0 && (!isStudioMode || studioSection === 'fotos');
  const pacienteSempreAberto = isStudioMode && studioSection === 'paciente';
  const estiloSempreAberto = isStudioMode && studioSection === 'estilo';

  const parseMmVal = (raw, fallback = 15) => {
    const n = parseFloat(String(raw ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : fallback;
  };

  const handleMoverFotoUs = (idx, direcao) => {
    const novoIdx = direcao === 'antes' ? idx - 1 : idx + 1;
    if (novoIdx < 0 || novoIdx >= imagensUltrassom.length) return;
    setImagensUltrassom((prev) => {
      const copia = [...prev];
      const [movida] = copia.splice(idx, 1);
      copia.splice(novoIdx, 0, movida);
      return copia;
    });
    setHasUnsavedChanges(true);
  };

  const handleDropFotoUs = (fromIdx, toIdx) => {
    if (fromIdx === null || fromIdx === undefined || fromIdx === toIdx) return;
    setImagensUltrassom((prev) => {
      const copia = [...prev];
      const [movida] = copia.splice(fromIdx, 1);
      copia.splice(toIdx, 0, movida);
      return copia;
    });
    setHasUnsavedChanges(true);
  };

  const modalContent = (
    <div
      onClick={isStudioMode ? undefined : onClose}
      className={
        isStudioMode
          ? 'fixed inset-0 z-50 flex flex-col animate-in fade-in duration-150'
          : 'fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200'
      }
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${
          isStudioMode
            ? 'w-screen h-screen rounded-none border-0'
            : 'w-full max-w-6xl h-[92vh] sm:h-[88vh] rounded-xl border shadow-xl'
        } flex flex-col overflow-hidden transition bg-vetaro-bg border-vetaro-border text-vetaro-ink`}
      >
        {/* BARRA SUPERIOR (HEADER) */}
        {isStudioMobile ? (
          <div className="px-3.5 pt-3 pb-2.5 border-b border-vetaro-border bg-vetaro-surface flex flex-col gap-2.5 shrink-0">
            {/* Linha 1: Voltar + Paciente + Botão Rápido de Estilo (abre Bottom Sheet) */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Voltar"
                  className="w-9 h-9 rounded-lg border border-vetaro-border bg-vetaro-subtle text-vetaro-ink flex items-center justify-center shrink-0 transition active:scale-95"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-serif text-base font-medium tracking-tight truncate text-vetaro-accent">
                      {pacienteForm.nome || 'Paciente'}
                    </span>
                    {hasUnsavedChanges ? (
                      <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" title="Alterações pendentes" />
                    ) : !isRecompiling ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />
                    ) : null}
                  </div>
                  <p className="text-[11px] text-vetaro-muted truncate">
                    {isSurgery ? 'Relatório Cirúrgico' : 'Laudo Ultrassom'}
                    {pacienteForm.especie ? ` · ${pacienteForm.especie}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMobileStyleSheetOpen(true)}
                className={`px-3 py-2 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 shrink-0 transition active:scale-95 ${
                  (isSurgery ? temEstiloCustomizado : temEstiloUltrassomCustom)
                    ? 'bg-vetaro-accent-soft border-vetaro-accent/40 text-vetaro-accent'
                    : 'bg-vetaro-subtle border-vetaro-border text-vetaro-ink'
                }`}
              >
                <Palette className="w-3.5 h-3.5 text-vetaro-accent" />
                <span>Estilo</span>
              </button>
            </div>

            {/* Linha 2: Controle Segmentado (Editar Texto | Visualizar PDF) */}
            <div className="p-1 rounded-lg border border-vetaro-border bg-vetaro-subtle grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => handleSelectTab('edit')}
                className={`py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                  activeTab === 'edit'
                    ? 'bg-vetaro-accent text-white dark:text-[#05241D]'
                    : 'text-vetaro-muted'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar Texto</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('preview')}
                className={`py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                  activeTab === 'preview'
                    ? 'bg-vetaro-accent text-white dark:text-[#05241D]'
                    : 'text-vetaro-muted'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Visualizar PDF</span>
              </button>
            </div>

            {/* Linha 3 (somente na aba Editar Texto): Trilha horizontal de seções */}
            {activeTab === 'edit' && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'conteudo', label: isSurgery ? 'Seções' : 'Órgãos', icon: Layers },
                  ...(!isSurgery && imagensUltrassom.length > 0
                    ? [{ id: 'fotos', label: `Fotos (${imagensUltrassom.length})`, icon: Camera }]
                    : []),
                  { id: 'paciente', label: 'Paciente', icon: User },
                  { id: 'estilo', label: 'Estilo', icon: Palette }
                ].map((nav) => {
                  const Icon = nav.icon;
                  const ativo = studioSection === nav.id;
                  return (
                    <button
                      key={nav.id}
                      type="button"
                      onClick={() => selecionarSecaoStudio(nav.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 border shrink-0 transition active:scale-95 ${
                        ativo
                          ? 'bg-vetaro-accent-soft border-vetaro-accent/40 text-vetaro-accent'
                          : 'bg-vetaro-subtle border-vetaro-border text-vetaro-muted'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{nav.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
        <div className="px-4 sm:px-5 py-2.5 border-b border-vetaro-border bg-vetaro-surface flex flex-wrap items-center justify-between gap-3 xl:grid xl:grid-cols-[1fr_auto_1fr] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isStudioMode && (
              <button
                type="button"
                onClick={onClose}
                title="Voltar ao painel"
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition shrink-0 ${
                  darkMode
                    ? 'border-slate-800 bg-vetaro-bg text-slate-300 hover:border-vetaro-accent hover:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-vetaro-accent'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Voltar</span>
              </button>
            )}
            <VetaroLogo size={22} dark={darkMode} showText={false} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-extrabold tracking-tight truncate">
                  {isStudioMode ? '' : (isSurgery ? 'Relatório Cirúrgico — ' : 'Laudo de Ultrassonografia — ')}
                  <span className="text-vetaro-accent">{pacienteForm.nome || 'Paciente'}</span>
                </span>
                {isStudioMode && !hasUnsavedChanges && !isRecompiling && (
                  <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-vetaro-accent-soft text-vetaro-accent border border-vetaro-accent/30 items-center gap-1 shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    Salvo
                  </span>
                )}
                {hasUnsavedChanges && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    Não salvo
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {pacienteForm.especie} {pacienteForm.raca ? `• ${pacienteForm.raca}` : ''}{' '}
                {pacienteForm.peso ? `• ${pacienteForm.peso}` : ''}{' '}
                {pacienteForm.tutor ? `• Resp.: ${pacienteForm.tutor}` : ''}
              </p>
            </div>
          </div>

          {/* Seletor de Modo simplificado no centro */}
          <div className="flex items-center justify-center">
            {isStudioMode ? (
              (!isSurgery && imagensUltrassom.length > 0) ? (
                <div
                  className={`p-1 rounded-xl border flex items-center gap-1 ${
                    darkMode ? 'bg-vetaro-bg border-slate-800' : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setStudioSection('conteudo');
                      handleSelectTab('analise');
                    }}
                    title="Analisar imagens lado a lado com os órgãos"
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                      activeTab === 'analise'
                        ? 'bg-vetaro-accent text-white dark:text-[#05241D] shadow-xs'
                        : darkMode
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ScanSearch className="w-3.5 h-3.5" />
                    <span>Análise de Imagens</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('split')}
                    title="Editor do laudo lado a lado com pré-visualização A4 ao vivo"
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                      activeTab === 'split' || activeTab === 'edit'
                        ? 'bg-vetaro-accent text-white dark:text-[#05241D] shadow-xs'
                        : darkMode
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span>Editor do Laudo</span>
                  </button>
                </div>
              ) : activeTab === 'preview' ? (
                <button
                  type="button"
                  onClick={() => handleSelectTab('split')}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
                    darkMode
                      ? 'bg-vetaro-bg border-slate-700 text-slate-200 hover:border-vetaro-accent hover:text-vetaro-accent'
                      : 'bg-slate-100 border-slate-300 text-slate-700 hover:border-vetaro-accent'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5 text-vetaro-accent" />
                  <span>Abrir Editor Lado a Lado</span>
                </button>
              ) : null
            ) : (
              <div
                className={`p-1 rounded-xl border flex items-center gap-1 ${
                  darkMode ? 'bg-vetaro-bg border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}
              >
                {!isSurgery && imagensUltrassom.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudioSection('conteudo');
                      handleSelectTab('analise');
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                      activeTab === 'analise'
                        ? 'bg-vetaro-accent text-white dark:text-[#05241D] shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <ScanSearch className="w-3.5 h-3.5" />
                    <span>Análise</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSelectTab('split')}
                  className={`hidden md:flex px-2.5 py-1.5 rounded-lg text-xs font-extrabold items-center gap-1.5 transition ${
                    activeTab === 'split'
                      ? 'bg-vetaro-accent text-white dark:text-[#05241D] shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span>Lado a lado</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('edit')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                    activeTab === 'edit'
                      ? 'bg-vetaro-accent text-white dark:text-[#05241D] shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('preview')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                    activeTab === 'preview'
                      ? 'bg-vetaro-accent text-white dark:text-[#05241D] shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview</span>
                </button>
              </div>
            )}
          </div>

          {/* Ações de Saída (Hierarquia limpa: [Salvar*] + WhatsApp + Baixar PDF + Menu ⋯) */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            {isStudioMode && (
              <div className="hidden xl:flex items-center gap-1.5">
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={() => handleSalvarERecompilar()}
                    disabled={isRecompiling}
                    title="Salvar alterações e atualizar PDF oficial (Ctrl+S)"
                    className="px-3 py-1.5 rounded-xl text-xs font-extrabold border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isRecompiling ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{isRecompiling ? 'Salvando...' : 'Salvar'}</span>
                  </button>
                )}
                {shareDocId && (
                  <button
                    type="button"
                    disabled={isRecompiling}
                    onClick={handleAbrirCompartilhamento}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition disabled:opacity-50 ${
                      darkMode
                        ? 'border-vetaro-accent/35 bg-vetaro-accent-soft text-vetaro-accent hover:bg-vetaro-accent-soft'
                        : 'border-teal-300 bg-teal-50 text-vetaro-accent hover:bg-teal-100'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                )}
                {pdfUrlLive && (
                  <a
                    href={pdfUrlLive}
                    target="_blank"
                    rel="noreferrer"
                    onClick={handleBaixarPdf}
                    title={hasUnsavedChanges ? 'Salva as alterações e baixa o PDF oficial atualizado' : 'Baixar PDF oficial'}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-vetaro-accent text-white dark:text-[#05241D] inline-flex items-center gap-1.5 hover:brightness-110 shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isRecompiling ? 'Gerando PDF...' : 'Baixar PDF'}</span>
                  </a>
                )}

                {/* Menu compacto ⋯ para ações secundárias */}
                <div ref={moreMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    title="Mais opções (Word, abrir PDF, regerar, restaurar)"
                    aria-label="Mais opções"
                    className={`p-2 rounded-xl border transition ${
                      moreMenuOpen
                        ? 'border-vetaro-accent text-vetaro-accent bg-vetaro-accent-soft'
                        : darkMode
                        ? 'border-slate-800 bg-vetaro-bg text-slate-300 hover:border-slate-600 hover:text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {moreMenuOpen && (
                    <div
                      className={`absolute right-0 mt-1.5 w-56 rounded-xl border shadow-2xl py-1.5 z-50 text-xs ${
                        darkMode
                          ? 'bg-vetaro-surface border-slate-700 text-slate-200'
                          : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      {docxUrlLive && (
                        <a
                          href={docxUrlLive}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => {
                            setMoreMenuOpen(false);
                            handleBaixarWord(e);
                          }}
                          className={`w-full px-3.5 py-2 flex items-center gap-2.5 font-bold transition ${
                            darkMode ? 'hover:bg-white/5' : 'hover:bg-slate-100'
                          }`}
                        >
                          <FileCheck className="w-3.5 h-3.5 text-vetaro-accent" />
                          <span>Baixar Word (.docx)</span>
                        </a>
                      )}
                      {pdfUrlLive && (
                        <a
                          href={pdfUrlLive}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => {
                            setMoreMenuOpen(false);
                            handleAbrirPdfNovaAba(e);
                          }}
                          className={`w-full px-3.5 py-2 flex items-center gap-2.5 font-bold transition ${
                            darkMode ? 'hover:bg-white/5' : 'hover:bg-slate-100'
                          }`}
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                          <span>Abrir PDF em nova aba</span>
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={isRecompiling}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          handleSalvarERecompilar();
                        }}
                        className={`w-full px-3.5 py-2 flex items-center gap-2.5 font-bold text-left transition disabled:opacity-50 ${
                          darkMode ? 'hover:bg-white/5' : 'hover:bg-slate-100'
                        }`}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-slate-400 ${isRecompiling ? 'animate-spin' : ''}`} />
                        <span>Forçar regeração do PDF</span>
                      </button>
                      {hasUnsavedChanges && (
                        <>
                          <div className={`my-1 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`} />
                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              handleRestaurar();
                            }}
                            className={`w-full px-3.5 py-2 flex items-center gap-2.5 font-bold text-left text-rose-400 transition ${
                              darkMode ? 'hover:bg-rose-500/10' : 'hover:bg-rose-50'
                            }`}
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                            <span>Restaurar original da IA</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Botão Fechar (apenas fora do modo Studio fullscreen, pois o Studio já tem ← Voltar) */}
            {!isStudioMode && (
              <button
                type="button"
                onClick={onClose}
                className={`p-2 rounded-xl border text-slate-400 hover:text-white transition ${
                  darkMode
                    ? 'border-slate-800 bg-vetaro-bg hover:bg-slate-800'
                    : 'border-slate-200 bg-white hover:bg-slate-100'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        )}

        {/* CORPO DO MODAL / STUDIO (CONTEÚDO DINÂMICO CONFORME ABA) */}
        <div
          ref={studioContainerRef}
          className={`flex-1 overflow-hidden relative flex ${
            (activeTab === 'split' || (isStudioMode && !isStudioMobile)) ? 'flex-row' : 'flex-col'
          }`}
        >
          {/* TRILHO LATERAL DO VETARO STUDIO (SOMENTE NOVA INTERFACE) */}
          {isStudioMode && (activeTab === 'edit' || activeTab === 'split') && (
            <aside
              className={`hidden md:flex w-[76px] shrink-0 border-r flex-col items-center py-4 gap-2 ${
                darkMode ? 'bg-vetaro-surface border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              {[
                { id: 'conteudo', label: isSurgery ? 'Seções' : 'Órgãos', icon: Layers },
                ...(!isSurgery && imagensUltrassom.length > 0
                  ? [{ id: 'fotos', label: `Fotos (${imagensUltrassom.length})`, icon: Camera }]
                  : []),
                { id: 'paciente', label: 'Paciente', icon: User },
                { id: 'estilo', label: 'Estilo', icon: Palette }
              ].map((nav) => {
                const Icon = nav.icon;
                const ativo = studioSection === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => selecionarSecaoStudio(nav.id)}
                    className={`w-14 py-2.5 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-extrabold transition relative ${
                      ativo
                        ? darkMode
                          ? 'bg-vetaro-accent-soft text-vetaro-accent'
                          : 'bg-vetaro-accent-soft text-vetaro-accent'
                        : darkMode
                        ? 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                    }`}
                  >
                    {ativo && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-vetaro-accent" />
                    )}
                    <Icon className="w-4 h-4" />
                    <span>{nav.label}</span>
                  </button>
                );
              })}
            </aside>
          )}

          {/* MODO ANÁLISE DE IMAGENS (ESQUERDA NO DESKTOP / TOPO NO MOBILE) */}
          {isAnaliseMode && (
            <div
              className={`shrink-0 border-b md:border-b-0 md:border-r ${
                isStudioMobile ? 'w-full h-[46%]' : 'w-full md:w-[55%] h-[44%] md:h-full'
              } ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}
            >
              <UltrasoundImageAnalyzer
                imagens={imagensUltrassom}
                activeIndex={activeImageIdx}
                onSelectIndex={setActiveImageIdx}
                darkMode={darkMode}
              />
            </div>
          )}

          {/* MODO EDITOR DE TEXTO / ÓRGÃOS (ESQUERDA NO SPLIT | DIREITA NA ANÁLISE) */}
          {(activeTab === 'edit' || activeTab === 'split' || isAnaliseMode) && (
            <div
              style={
                isStudioMode && activeTab === 'split'
                  ? { width: `${studioSplitPct}%` }
                  : undefined
              }
              className={`h-full overflow-y-auto vetaro-scrollbar p-4 sm:p-5 space-y-4 ${
                isAnaliseMode
                  ? 'flex-1 min-w-0'
                  : activeTab === 'split'
                  ? isStudioMode
                    ? 'shrink-0'
                    : 'w-1/2 border-r border-slate-800/80'
                  : 'w-full max-w-4xl mx-auto'
              }`}
            >
              {loadingData && (
                <div className="p-3 rounded-xl bg-teal-500/15 border border-vetaro-accent/30 flex items-center gap-2.5 text-xs text-vetaro-accent animate-pulse">
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>Carregando órgãos e dados completos do exame direto do banco de dados...</span>
                </div>
              )}

              {/* Card: Dados do Paciente e Tutor */}
              {mostrarCardPaciente && (
              <div
                className={`rounded-2xl border transition ${
                  darkMode ? 'bg-vetaro-surface border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div
                  onClick={() => {
                    if (!pacienteSempreAberto) setDadosPacienteAbertos(!dadosPacienteAbertos);
                  }}
                  className={`px-4 sm:px-5 py-3.5 flex items-center justify-between select-none ${
                    pacienteSempreAberto ? '' : 'cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-vetaro-accent-soft text-vetaro-accent flex items-center justify-center">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-extrabold">
                        Identificação do Paciente & Responsável
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {pacienteForm.nome || 'Não identificado'} • {pacienteForm.especie}
                        {pacienteForm.peso ? ` • Peso: ${pacienteForm.peso}` : ''} • Responsável:{' '}
                        {pacienteForm.tutor || 'Não informado'}
                      </p>
                    </div>
                  </div>
                  {!pacienteSempreAberto && (
                    dadosPacienteAbertos ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )
                  )}
                </div>

                {(pacienteSempreAberto || dadosPacienteAbertos) && (
                  <div className="p-4 sm:p-5 border-t border-slate-800/60 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Nome do Animal
                      </label>
                      <input
                        type="text"
                        value={pacienteForm.nome}
                        onChange={(e) => handlePacienteChange('nome', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white focus:border-vetaro-accent'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink focus:border-vetaro-accent'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Espécie
                      </label>
                      <select
                        value={pacienteForm.especie}
                        onChange={(e) => handlePacienteChange('especie', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white focus:border-vetaro-accent'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink focus:border-vetaro-accent'
                        }`}
                      >
                        <option value="Canina">Canina</option>
                        <option value="Felina">Felina</option>
                        <option value="Equina">Equina</option>
                        <option value="Outra">Outra</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Raça
                      </label>
                      <input
                        type="text"
                        value={pacienteForm.raca}
                        onChange={(e) => handlePacienteChange('raca', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Idade
                      </label>
                      <input
                        type="text"
                        value={pacienteForm.idade}
                        placeholder="Ex: 8 anos"
                        onChange={(e) => handlePacienteChange('idade', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Sexo
                      </label>
                      <select
                        value={pacienteForm.sexo}
                        onChange={(e) => handlePacienteChange('sexo', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                        }`}
                      >
                        <option value="Macho">Macho</option>
                        <option value="Fêmea">Fêmea</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Peso
                      </label>
                      <input
                        type="text"
                        value={pacienteForm.peso}
                        placeholder="Ex: 6 kg"
                        onChange={(e) => handlePacienteChange('peso', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white focus:border-vetaro-accent'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink focus:border-vetaro-accent'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Nome do Responsável
                      </label>
                      <input
                        type="text"
                        value={pacienteForm.tutor}
                        onChange={(e) => handlePacienteChange('tutor', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Veterinário(a) Requisitante / Clínica
                      </label>
                      <input
                        type="text"
                        value={pacienteForm.requisitante}
                        placeholder="Ex: Dra. Ana Paula (Clínica Veterinária Vida Animal)"
                        onChange={(e) => handlePacienteChange('requisitante', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Data do Exame
                      </label>
                      <input
                        type="text"
                        value={pacienteForm.data}
                        placeholder="DD/MM/AAAA"
                        onChange={(e) => handlePacienteChange('data', e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>
              )}

              {/* SEÇÃO ESPECÍFICA: CIRURGIA OU ULTRASSOM */}
              {isSurgery ? (
                /* FORMULÁRIO DE RELATÓRIO CIRÚRGICO */
                <div className="space-y-4">
                  {/* Card Colapsável: Diagramação & Estilo Exclusivo deste Relatório */}
                  {mostrarCardEstilo && (
                  <div
                    className={`rounded-2xl border transition ${
                      darkMode ? 'bg-vetaro-surface border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div
                      onClick={() => {
                        if (!estiloSempreAberto) setEstiloCirurgiaAberto(!estiloCirurgiaAberto);
                      }}
                      className={`px-4 sm:px-5 py-3.5 flex items-center justify-between select-none gap-2 ${
                        estiloSempreAberto ? '' : 'cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-vetaro-accent-soft text-vetaro-accent flex items-center justify-center shrink-0">
                          <Palette className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-xs sm:text-sm font-extrabold">
                              Estilo deste Relatório
                            </h4>
                            {temEstiloCustomizado && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-vetaro-accent-soft text-vetaro-accent border border-vetaro-accent/30">
                                Customizado
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            Alterações valem apenas para este relatório • {estiloCirurgiaForm.fontFamily.split(',')[0]} {estiloCirurgiaForm.fontSizeBody}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {temEstiloCustomizado && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleResetarEstiloCirurgia();
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition ${
                              darkMode
                                ? 'border-slate-700 bg-vetaro-bg text-slate-300 hover:border-vetaro-accent hover:text-vetaro-accent'
                                : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-vetaro-accent'
                            }`}
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Padrão</span>
                          </button>
                        )}
                        {!estiloSempreAberto && (
                          estiloCirurgiaAberto ? (
                            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          )
                        )}
                      </div>
                    </div>

                    {(estiloSempreAberto || estiloCirurgiaAberto) && (
                      <div className="p-4 sm:p-5 border-t border-slate-800/60 space-y-4 text-xs">

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Formato do Cabeçalho
                            </label>
                            <select
                              value={estiloCirurgiaForm.tipoCabecalho}
                              onChange={(e) => handleEstiloCirurgiaChange('tipoCabecalho', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              <option value="logo-esquerda-dados-direita">Logo à esquerda com dados à direita</option>
                              <option value="logo-centro">Logo centralizada no topo</option>
                              <option value="banner-superior">Banner superior colorido</option>
                              <option value="sem-logo-tipografico">Cabeçalho tipográfico (sem imagem)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Dados do Paciente
                            </label>
                            <select
                              value={estiloCirurgiaForm.tipoDadosPaciente}
                              onChange={(e) => handleEstiloCirurgiaChange('tipoDadosPaciente', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              <option value="duas-colunas-limpo">Duas colunas limpas</option>
                              <option value="tabela-zebrada">Tabela com fundo suave</option>
                              <option value="tabela-borda-simples">Tabela com bordas finas</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Estilo das Seções Cirúrgicas
                            </label>
                            <select
                              value={estiloCirurgiaForm.estiloSecoes}
                              onChange={(e) => handleEstiloCirurgiaChange('estiloSecoes', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              <option value="negrito-inline">Negrito inline clássico (SEÇÃO: texto)</option>
                              <option value="barra-lateral">Barra vertical colorida à esquerda</option>
                              <option value="tarja-colorida">Tarja sólida colorida por seção</option>
                              <option value="sublinhado">Título em caixa alta sublinhado</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Decoração do Título Principal
                            </label>
                            <select
                              value={estiloCirurgiaForm.decoracaoTitulo}
                              onChange={(e) => handleEstiloCirurgiaChange('decoracaoTitulo', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              <option value="nenhuma">Limpo (sem borda ou faixa)</option>
                              <option value="borda-inferior">Linha inferior colorida</option>
                              <option value="faixa-colorida">Faixa sólida na cor primária</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Posição da Assinatura
                            </label>
                            <select
                              value={estiloCirurgiaForm.posicaoAssinatura}
                              onChange={(e) => handleEstiloCirurgiaChange('posicaoAssinatura', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              <option value="centro">Centralizada</option>
                              <option value="direita">Alinhada à Direita</option>
                              <option value="esquerda">Alinhada à Esquerda</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Rótulo do Responsável
                            </label>
                            <select
                              value={estiloCirurgiaForm.rotuloResponsavel}
                              onChange={(e) => handleEstiloCirurgiaChange('rotuloResponsavel', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              <option value="Responsável">Responsável</option>
                              <option value="Tutor">Tutor</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Título Principal do Documento
                            </label>
                            <input
                              type="text"
                              value={estiloCirurgiaForm.tituloDocumento}
                              onChange={(e) => handleEstiloCirurgiaChange('tituloDocumento', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Subtítulo (opcional)
                            </label>
                            <input
                              type="text"
                              value={estiloCirurgiaForm.subtituloDocumento}
                              placeholder="Ex: Centro Cirúrgico Veterinário"
                              onChange={(e) => handleEstiloCirurgiaChange('subtituloDocumento', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Cor Primária
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={estiloCirurgiaForm.corPrimaria || '#1B365D'}
                                onChange={(e) => handleEstiloCirurgiaChange('corPrimaria', e.target.value)}
                                className="w-9 h-9 rounded-lg border border-slate-700 cursor-pointer bg-transparent"
                              />
                              <span className="text-xs font-mono text-slate-400">{estiloCirurgiaForm.corPrimaria}</span>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Cor Secundária
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={estiloCirurgiaForm.corSecundaria || '#4A777A'}
                                onChange={(e) => handleEstiloCirurgiaChange('corSecundaria', e.target.value)}
                                className="w-9 h-9 rounded-lg border border-slate-700 cursor-pointer bg-transparent"
                              />
                              <span className="text-xs font-mono text-slate-400">{estiloCirurgiaForm.corSecundaria}</span>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Fonte
                            </label>
                            <select
                              value={estiloCirurgiaForm.fontFamily}
                              onChange={(e) => handleEstiloCirurgiaChange('fontFamily', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              {FONTES_CIRURGIA.map((f) => (
                                <option key={f} value={f}>{f.split(',')[0]}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Fonte do Cabeçalho
                            </label>
                            <select
                              value={estiloCirurgiaForm.fontSizeCabecalho || estiloCirurgiaForm.fontSizeBody || '11pt'}
                              onChange={(e) => handleEstiloCirurgiaChange('fontSizeCabecalho', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              {TAMANHOS_FONTE_CORPO.map((sz) => (
                                <option key={sz} value={sz}>{sz}</option>
                              ))}
                              {estiloCirurgiaForm.fontSizeCabecalho && !TAMANHOS_FONTE_CORPO.includes(estiloCirurgiaForm.fontSizeCabecalho) && (
                                <option value={estiloCirurgiaForm.fontSizeCabecalho}>{estiloCirurgiaForm.fontSizeCabecalho} (Extraído)</option>
                              )}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Tamanho do Corpo
                            </label>
                            <select
                              value={estiloCirurgiaForm.fontSizeBody || '11pt'}
                              onChange={(e) => handleEstiloCirurgiaChange('fontSizeBody', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              {TAMANHOS_FONTE_CORPO.map((sz) => (
                                <option key={sz} value={sz}>{sz}</option>
                              ))}
                              {estiloCirurgiaForm.fontSizeBody && !TAMANHOS_FONTE_CORPO.includes(estiloCirurgiaForm.fontSizeBody) && (
                                <option value={estiloCirurgiaForm.fontSizeBody}>{estiloCirurgiaForm.fontSizeBody} (Extraído)</option>
                              )}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Tamanho do Título
                            </label>
                            <select
                              value={estiloCirurgiaForm.fontSizeTitulo || '13.5pt'}
                              onChange={(e) => handleEstiloCirurgiaChange('fontSizeTitulo', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              {TAMANHOS_FONTE_TITULO.map((sz) => (
                                <option key={sz} value={sz}>{sz}</option>
                              ))}
                              {estiloCirurgiaForm.fontSizeTitulo && !TAMANHOS_FONTE_TITULO.includes(estiloCirurgiaForm.fontSizeTitulo) && (
                                <option value={estiloCirurgiaForm.fontSizeTitulo}>{estiloCirurgiaForm.fontSizeTitulo} (Extraído)</option>
                              )}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Espaço entre Tópicos
                            </label>
                            <select
                              value={estiloCirurgiaForm.paragraphSpacing || '8pt'}
                              onChange={(e) => handleEstiloCirurgiaChange('paragraphSpacing', e.target.value)}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                              }`}
                            >
                              {ESPACAMENTOS_TOPICOS.map((sp) => (
                                <option key={sp} value={sp}>
                                  {sp}
                                  {sp === '6pt' ? ' (Compacto)' : sp === '10pt' ? ' (Equilibrado)' : sp === '16pt' ? ' (Amplo)' : ''}
                                </option>
                              ))}
                              {estiloCirurgiaForm.paragraphSpacing && !ESPACAMENTOS_TOPICOS.includes(estiloCirurgiaForm.paragraphSpacing) && (
                                <option value={estiloCirurgiaForm.paragraphSpacing}>{estiloCirurgiaForm.paragraphSpacing} (Extraído)</option>
                              )}
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-slate-800/40">
                          <label className="inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={estiloCirurgiaForm.mostrarAssinaturaImagem !== false}
                              onChange={(e) => handleEstiloCirurgiaChange('mostrarAssinaturaImagem', e.target.checked)}
                              className="rounded border-slate-600 accent-[var(--vetaro-accent)]"
                            />
                            <span className="text-slate-300">Exibir imagem da assinatura</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={estiloCirurgiaForm.mostrarAssinaturaTexto !== false}
                              onChange={(e) => handleEstiloCirurgiaChange('mostrarAssinaturaTexto', e.target.checked)}
                              className="rounded border-slate-600 accent-[var(--vetaro-accent)]"
                            />
                            <span className="text-slate-300">Exibir nome e CRMV</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                  {mostrarCardConteudo && (
                  <>
                  <div
                    className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${
                      darkMode ? 'bg-vetaro-surface border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <label className="block text-xs font-extrabold uppercase text-vetaro-accent">
                      Nome do Procedimento Cirúrgico
                    </label>
                    <input
                      type="text"
                      value={cirurgiaForm.procedimento}
                      onChange={(e) => handleCirurgiaChange('procedimento', e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border font-bold text-sm ${
                        darkMode
                          ? 'bg-vetaro-bg border-slate-700 text-white focus:border-vetaro-accent'
                          : 'bg-slate-50 border-slate-300 text-vetaro-ink focus:border-vetaro-accent'
                      }`}
                    />
                  </div>

                  <div className="flex items-center justify-between px-1 pt-1">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                      Seções do Relatório ({ordemSecoesCirurgia.length})
                    </h4>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                      <GripVertical className="w-3 h-3" />
                      Arraste ou use as setas para reposicionar
                    </span>
                  </div>

                  {ordemSecoesCirurgia.map((secaoKey, idx) => {
                    const metaSec = SECOES_CIRURGIA_META[secaoKey];
                    if (!metaSec) return null;
                    const isDragging = draggedSecaoCirIdx === idx;
                    const isDragOver = dragOverSecaoCirIdx === idx && draggedSecaoCirIdx !== null && draggedSecaoCirIdx !== idx;
                    return (
                      <div
                        key={secaoKey}
                        draggable
                        onDragStart={(e) => {
                          if (!dragSecaoCirPermitidoRef.current) {
                            e.preventDefault();
                            return;
                          }
                          setDraggedSecaoCirIdx(idx);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', String(idx));
                        }}
                        onDragOver={(e) => {
                          if (draggedSecaoCirIdx === null) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverSecaoCirIdx !== idx) setDragOverSecaoCirIdx(idx);
                        }}
                        onDragLeave={() => {
                          if (dragOverSecaoCirIdx === idx) setDragOverSecaoCirIdx(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (draggedSecaoCirIdx !== null && draggedSecaoCirIdx !== idx) {
                            handleReordenarSecaoCirurgia(draggedSecaoCirIdx, idx);
                          }
                          setDraggedSecaoCirIdx(null);
                          setDragOverSecaoCirIdx(null);
                          dragSecaoCirPermitidoRef.current = false;
                        }}
                        onDragEnd={() => {
                          setDraggedSecaoCirIdx(null);
                          setDragOverSecaoCirIdx(null);
                          dragSecaoCirPermitidoRef.current = false;
                        }}
                        className={`p-4 sm:p-5 rounded-2xl border space-y-2.5 transition-all duration-150 ${
                          isDragging
                            ? 'opacity-50 scale-[0.99] ring-1 ring-vetaro-accent/35 border-vetaro-accent/45'
                            : isDragOver
                            ? 'border-vetaro-accent ring-2 ring-vetaro-accent/25 shadow-lg shadow-sm'
                            : darkMode
                            ? 'bg-vetaro-surface border-slate-800 hover:border-slate-700'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        } ${isDragging || isDragOver ? (darkMode ? 'bg-vetaro-surface' : 'bg-white') : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div
                            onMouseDown={() => { dragSecaoCirPermitidoRef.current = true; }}
                            onMouseUp={() => { dragSecaoCirPermitidoRef.current = false; }}
                            title="Arraste para reposicionar esta seção"
                            className="flex items-center gap-2 min-w-0 flex-1 cursor-grab active:cursor-grabbing select-none"
                          >
                            <div
                              className={`p-1 -ml-1 rounded-lg transition shrink-0 ${
                                darkMode
                                  ? 'text-slate-500 hover:text-vetaro-accent hover:bg-vetaro-accent-soft'
                                  : 'text-slate-400 hover:text-vetaro-accent hover:bg-slate-100'
                              }`}
                            >
                              <GripVertical className="w-4 h-4" />
                            </div>
                            <span className="w-5 h-5 rounded-full bg-vetaro-accent-soft text-vetaro-accent text-[10px] font-extrabold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <label className="text-xs font-extrabold uppercase text-vetaro-accent cursor-grab active:cursor-grabbing truncate">
                              {metaSec.titulo}
                            </label>
                          </div>

                          <div
                            className={`inline-flex items-center rounded-lg border overflow-hidden shrink-0 ${
                              darkMode
                                ? 'bg-vetaro-bg border-slate-700/80'
                                : 'bg-slate-100 border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoverSecaoCirurgia(idx, 'cima')}
                              title="Subir seção"
                              className={`p-1.5 transition ${
                                idx === 0
                                  ? 'opacity-25 cursor-not-allowed text-slate-500'
                                  : darkMode
                                  ? 'text-slate-300 hover:bg-vetaro-accent-soft hover:text-vetaro-accent'
                                  : 'text-slate-600 hover:bg-vetaro-accent-soft hover:text-vetaro-accent'
                              }`}
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <div className={`w-px h-3.5 ${darkMode ? 'bg-slate-700/80' : 'bg-slate-200'}`} />
                            <button
                              type="button"
                              disabled={idx === ordemSecoesCirurgia.length - 1}
                              onClick={() => handleMoverSecaoCirurgia(idx, 'baixo')}
                              title="Descer seção"
                              className={`p-1.5 transition ${
                                idx === ordemSecoesCirurgia.length - 1
                                  ? 'opacity-25 cursor-not-allowed text-slate-500'
                                  : darkMode
                                  ? 'text-slate-300 hover:bg-vetaro-accent-soft hover:text-vetaro-accent'
                                  : 'text-slate-600 hover:bg-vetaro-accent-soft hover:text-vetaro-accent'
                              }`}
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex justify-end mb-1.5">
                          <VoiceDictationButton
                            darkMode={darkMode}
                            compact
                            label="Ditar"
                            title={`Ditar em ${metaSec.titulo} (pt-BR)`}
                            onTranscript={(chunk) => {
                              const atual = cirurgiaForm[metaSec.campo] || '';
                              handleCirurgiaChange(
                                metaSec.campo,
                                atual ? `${atual.trimEnd()} ${chunk}` : chunk
                              );
                            }}
                          />
                        </div>
                        <textarea
                          rows={metaSec.rows}
                          value={cirurgiaForm[metaSec.campo] || ''}
                          onChange={(e) => handleCirurgiaChange(metaSec.campo, e.target.value)}
                          className={`w-full p-3 rounded-xl border text-xs leading-relaxed ${metaSec.extraClass} ${
                            darkMode
                              ? 'bg-vetaro-bg border-slate-700 text-slate-100 focus:border-vetaro-accent'
                              : 'bg-slate-50 border-slate-300 text-vetaro-ink focus:border-vetaro-accent'
                          }`}
                        />
                      </div>
                    );
                  })}

                  {/* 4. Edição de Legendas das Imagens Intraoperatórias (Página 2) */}
                  {fotosCirurgia.length > 0 && (
                    <div
                      className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${
                        darkMode ? 'bg-vetaro-surface border-slate-800' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-extrabold uppercase text-vetaro-accent flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5" />
                          <span>4. Legendas das Imagens Intraoperatórias ({fotosCirurgia.length})</span>
                        </label>
                        <span className="text-[10px] text-slate-400">
                          Atualiza o PDF e o Word na página de registro fotográfico
                        </span>
                      </div>

                      <div className="space-y-3">
                        {fotosCirurgia.map((foto, idx) => (
                          <div
                            key={foto.nome || idx}
                            className={`p-3 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center gap-3 ${
                              darkMode
                                ? 'bg-vetaro-bg border-slate-800'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            {foto.url && (
                              <img
                                src={foto.url}
                                alt={`Figura ${idx + 1}`}
                                className="w-20 h-16 object-cover rounded-lg border border-slate-700/50 shrink-0 bg-slate-900"
                              />
                            )}
                            <div className="flex-1 w-full space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-extrabold text-vetaro-accent">
                                  Figura {idx + 1}
                                </span>
                                <span className="text-[10px] text-slate-500 truncate max-w-[160px]">
                                  {foto.nome}
                                </span>
                              </div>
                              <input
                                type="text"
                                value={foto.legenda || ''}
                                onChange={(e) => handleAlterarLegendaFoto(idx, e.target.value)}
                                placeholder={`Figura ${idx + 1} - Descreva a imagem intraoperatória...`}
                                className={`w-full px-3 py-2 rounded-lg border text-xs font-medium ${
                                  darkMode
                                    ? 'bg-vetaro-surface border-slate-700 text-slate-100 focus:border-vetaro-accent'
                                    : 'bg-white border-slate-300 text-slate-800 focus:border-vetaro-accent'
                                }`}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  </>
                  )}
                </div>
              ) : (
                /* LISTA DE ÓRGÃOS DO LAUDO DE ULTRASSOM */
                <div className="space-y-4">
                  {/* Card Colapsável: Diagramação & Estilo Exclusivo deste Laudo de Ultrassom */}
                  {mostrarCardEstilo && (
                  <div
                    className={`rounded-2xl border transition ${
                      darkMode ? 'bg-vetaro-surface border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div
                      onClick={() => {
                        if (!estiloSempreAberto) setEstiloUltrassomAberto(!estiloUltrassomAberto);
                      }}
                      className={`px-4 sm:px-5 py-3.5 flex items-center justify-between select-none gap-2 ${
                        estiloSempreAberto ? '' : 'cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-vetaro-accent-soft text-vetaro-accent flex items-center justify-center shrink-0">
                          <Palette className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-xs sm:text-sm font-extrabold">
                              Estilo deste Laudo
                            </h4>
                            {temEstiloUltrassomCustom && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-vetaro-accent-soft text-vetaro-accent border border-vetaro-accent/30">
                                Customizado
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            Vale apenas para este laudo • {estiloUltrassomForm.fontFamily.split(',')[0]} {estiloUltrassomForm.fontSizeBody}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {temEstiloUltrassomCustom && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleResetarEstiloUltrassom();
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition ${
                              darkMode
                                ? 'border-slate-700 bg-vetaro-bg text-slate-300 hover:border-vetaro-accent hover:text-vetaro-accent'
                                : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-vetaro-accent'
                            }`}
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Padrão</span>
                          </button>
                        )}
                        {!estiloSempreAberto && (
                          estiloUltrassomAberto ? (
                            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          )
                        )}
                      </div>
                    </div>

                    {(estiloSempreAberto || estiloUltrassomAberto) && (
                      <div className="p-4 sm:p-5 border-t border-slate-800/60 space-y-5 text-xs">
                        {/* Bloco 1: Tipografia */}
                        <div className="space-y-3">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            Tipografia & Fluxo
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Fonte
                              </label>
                              <select
                                value={estiloUltrassomForm.fontFamily}
                                onChange={(e) => handleEstiloUltrassomChange('fontFamily', e.target.value)}
                                className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                  darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                                }`}
                              >
                                {FONTES_CIRURGIA.map((f) => (
                                  <option key={f} value={f}>{f.split(',')[0]}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Cabeçalho
                              </label>
                              <select
                                value={estiloUltrassomForm.fontSizeCabecalho || '10pt'}
                                onChange={(e) => handleEstiloUltrassomChange('fontSizeCabecalho', e.target.value)}
                                className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                  darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                                }`}
                              >
                                {TAMANHOS_FONTE_CORPO.map((sz) => (
                                  <option key={sz} value={sz}>{sz}</option>
                                ))}
                                {estiloUltrassomForm.fontSizeCabecalho && !TAMANHOS_FONTE_CORPO.includes(estiloUltrassomForm.fontSizeCabecalho) && (
                                  <option value={estiloUltrassomForm.fontSizeCabecalho}>{estiloUltrassomForm.fontSizeCabecalho}</option>
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Corpo
                              </label>
                              <select
                                value={estiloUltrassomForm.fontSizeBody || '11pt'}
                                onChange={(e) => handleEstiloUltrassomChange('fontSizeBody', e.target.value)}
                                className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                  darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                                }`}
                              >
                                {TAMANHOS_FONTE_CORPO.map((sz) => (
                                  <option key={sz} value={sz}>{sz}</option>
                                ))}
                                {estiloUltrassomForm.fontSizeBody && !TAMANHOS_FONTE_CORPO.includes(estiloUltrassomForm.fontSizeBody) && (
                                  <option value={estiloUltrassomForm.fontSizeBody}>{estiloUltrassomForm.fontSizeBody}</option>
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Título
                              </label>
                              <select
                                value={estiloUltrassomForm.fontSizeTitulo || '14pt'}
                                onChange={(e) => handleEstiloUltrassomChange('fontSizeTitulo', e.target.value)}
                                className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                  darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                                }`}
                              >
                                {TAMANHOS_FONTE_TITULO.map((sz) => (
                                  <option key={sz} value={sz}>{sz}</option>
                                ))}
                                {estiloUltrassomForm.fontSizeTitulo && !TAMANHOS_FONTE_TITULO.includes(estiloUltrassomForm.fontSizeTitulo) && (
                                  <option value={estiloUltrassomForm.fontSizeTitulo}>{estiloUltrassomForm.fontSizeTitulo}</option>
                                )}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Espaço entre Órgãos
                              </label>
                              <select
                                value={estiloUltrassomForm.paragraphSpacing || '8pt'}
                                onChange={(e) => handleEstiloUltrassomChange('paragraphSpacing', e.target.value)}
                                className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                  darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                                }`}
                              >
                                {ESPACAMENTOS_TOPICOS.map((sp) => (
                                  <option key={sp} value={sp}>
                                    {sp}
                                    {sp === '6pt' ? ' (Compacto)' : sp === '10pt' ? ' (Equilibrado)' : sp === '16pt' ? ' (Amplo)' : ''}
                                  </option>
                                ))}
                                {estiloUltrassomForm.paragraphSpacing && !ESPACAMENTOS_TOPICOS.includes(estiloUltrassomForm.paragraphSpacing) && (
                                  <option value={estiloUltrassomForm.paragraphSpacing}>{estiloUltrassomForm.paragraphSpacing}</option>
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Entrelinha
                              </label>
                              <select
                                value={String(estiloUltrassomForm.lineHeight || '1.35')}
                                onChange={(e) => handleEstiloUltrassomChange('lineHeight', e.target.value)}
                                className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                  darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                                }`}
                              >
                                {['1.15', '1.2', '1.25', '1.3', '1.35', '1.4', '1.5', '1.6'].map((lh) => (
                                  <option key={lh} value={lh}>{lh}</option>
                                ))}
                                {estiloUltrassomForm.lineHeight && !['1.15', '1.2', '1.25', '1.3', '1.35', '1.4', '1.5', '1.6'].includes(String(estiloUltrassomForm.lineHeight)) && (
                                  <option value={estiloUltrassomForm.lineHeight}>{estiloUltrassomForm.lineHeight}</option>
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Quebra de Página
                              </label>
                              <select
                                value={estiloUltrassomForm.paginacaoTexto || 'preencher'}
                                onChange={(e) => handleEstiloUltrassomChange('paginacaoTexto', e.target.value)}
                                className={`w-full px-3 py-2 rounded-xl border font-bold text-xs ${
                                  darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                                }`}
                              >
                                <option value="preencher">Preencher máximo</option>
                                <option value="equilibrar">Equilibrar páginas</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Bloco 2: Cores */}
                        <div className={`pt-4 border-t space-y-2.5 ${darkMode ? 'border-slate-800/70' : 'border-slate-200'}`}>
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            Cores
                          </p>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Cor Primária
                              </label>
                              <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${darkMode ? 'bg-vetaro-bg border-slate-700' : 'bg-slate-50 border-slate-300'}`}>
                                <input
                                  type="color"
                                  value={estiloUltrassomForm.corPrimaria || '#1B365D'}
                                  onChange={(e) => handleEstiloUltrassomChange('corPrimaria', e.target.value)}
                                  className="w-6 h-6 rounded border-0 cursor-pointer bg-transparent shrink-0"
                                />
                                <span className="text-xs font-mono text-slate-400">{estiloUltrassomForm.corPrimaria}</span>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                Cor Secundária
                              </label>
                              <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${darkMode ? 'bg-vetaro-bg border-slate-700' : 'bg-slate-50 border-slate-300'}`}>
                                <input
                                  type="color"
                                  value={estiloUltrassomForm.corSecundaria || '#4A777A'}
                                  onChange={(e) => handleEstiloUltrassomChange('corSecundaria', e.target.value)}
                                  className="w-6 h-6 rounded border-0 cursor-pointer bg-transparent shrink-0"
                                />
                                <span className="text-xs font-mono text-slate-400">{estiloUltrassomForm.corSecundaria}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Bloco 3: Margens & Assinatura */}
                        <div className={`pt-4 border-t space-y-3 ${darkMode ? 'border-slate-800/70' : 'border-slate-200'}`}>
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            Margens (mm) & Assinatura
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {[
                              { key: 'marginTop', label: 'Superior', fallback: 20 },
                              { key: 'marginBottom', label: 'Inferior', fallback: 20 },
                              { key: 'marginLeft', label: 'Esquerda', fallback: 15 },
                              { key: 'marginRight', label: 'Direita', fallback: 15 }
                            ].map((m) => (
                              <div key={m.key}>
                                <label className="block text-[11px] font-bold text-slate-400 mb-1">{m.label}</label>
                                <div className={`flex items-center rounded-xl border overflow-hidden ${darkMode ? 'bg-vetaro-bg border-slate-700 focus-within:border-vetaro-accent' : 'bg-slate-50 border-slate-300 focus-within:border-vetaro-accent'}`}>
                                  <input
                                    type="number"
                                    min={0}
                                    max={60}
                                    step={1}
                                    value={parseMmVal(estiloUltrassomForm[m.key], m.fallback)}
                                    onChange={(e) => {
                                      const v = Math.max(0, Math.min(60, Number(e.target.value) || 0));
                                      handleEstiloUltrassomChange(m.key, `${v}mm`);
                                    }}
                                    className={`w-full px-2.5 py-1.5 bg-transparent font-bold text-xs outline-none ${darkMode ? 'text-white' : 'text-vetaro-ink'}`}
                                  />
                                  <span className="pr-2.5 text-[10px] font-bold text-slate-500 select-none">mm</span>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center gap-5 pt-1">
                            <label className="inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={estiloUltrassomForm.mostrarAssinaturaImagem !== false}
                                onChange={(e) => handleEstiloUltrassomChange('mostrarAssinaturaImagem', e.target.checked)}
                                className="rounded border-slate-600 accent-[var(--vetaro-accent)]"
                              />
                              <span className={darkMode ? 'text-slate-300' : 'text-slate-700'}>Imagem da assinatura</span>
                            </label>
                            <label className="inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={estiloUltrassomForm.mostrarAssinaturaTexto !== false}
                                onChange={(e) => handleEstiloUltrassomChange('mostrarAssinaturaTexto', e.target.checked)}
                                className="rounded border-slate-600 accent-[var(--vetaro-accent)]"
                              />
                              <span className={darkMode ? 'text-slate-300' : 'text-slate-700'}>Nome e CRMV</span>
                            </label>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                  {mostrarCardConteudo && (
                  <>
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                        Órgãos Avaliados ({laudoForm.length})
                      </h4>
                      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                        <GripVertical className="w-3 h-3" />
                        Arraste para reordenar
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAdicionandoOrgao(!adicionandoOrgao)}
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-vetaro-accent-soft text-vetaro-accent hover:bg-vetaro-accent-soft transition flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar Órgão</span>
                    </button>
                  </div>

                  {/* Formulário rápido para adicionar novo órgão */}
                  {adicionandoOrgao && (
                    <div
                      className={`p-4 rounded-2xl border space-y-3 animate-in fade-in ${
                        darkMode ? 'bg-vetaro-subtle border-vetaro-accent/35' : 'bg-emerald-50 border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-vetaro-accent">
                          Escolha ou digite o nome do órgão a incluir:
                        </span>
                        <button
                          type="button"
                          onClick={() => setAdicionandoOrgao(false)}
                          className="text-xs text-slate-400 hover:text-white"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {orgaosSugeridos.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => handleAdicionarNovoOrgao(sug)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                              darkMode
                                ? 'bg-vetaro-subtle border-slate-700 text-slate-300 hover:border-vetaro-accent hover:text-vetaro-accent'
                                : 'bg-white border-slate-300 text-slate-700 hover:border-vetaro-accent'
                            }`}
                          >
                            + {sug}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="Ou digite o nome do órgão..."
                          value={novoOrgaoNome}
                          onChange={(e) => setNovoOrgaoNome(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAdicionarNovoOrgao(novoOrgaoNome);
                          }}
                          className={`flex-1 px-3 py-2 rounded-xl border text-xs font-bold ${
                            darkMode
                              ? 'bg-vetaro-bg border-slate-700 text-white'
                              : 'bg-white border-slate-300 text-vetaro-ink'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleAdicionarNovoOrgao(novoOrgaoNome)}
                          className="px-4 py-2 rounded-xl text-xs font-extrabold bg-vetaro-accent text-white dark:text-[#05241D]"
                        >
                          Incluir
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Resumo e Transcrição do Áudio Clínico Auxiliar (Etapa 1B) */}
                  {metadadosAudio && (metadadosAudio.transcricao || metadadosAudio.aviso) && (
                    <div
                      className={`rounded-2xl border p-3.5 transition ${
                        (metadadosAudio.orgaosComConflito || []).length > 0
                          ? darkMode
                            ? 'bg-vetaro-bg border-amber-500/40'
                            : 'bg-amber-50/70 border-amber-300'
                          : darkMode
                          ? 'bg-vetaro-subtle border-vetaro-accent/30'
                          : 'bg-emerald-50/60 border-vetaro-accent/25'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setAudioDrawerAberto((v) => !v)}
                          className="flex items-center gap-2 text-left text-xs font-extrabold"
                        >
                          <Mic className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />
                          <span>
                            Áudio clínico auxiliar
                            {metadadosAudio.utilizado ? ' · integrado ao laudo' : ' · aviso'}
                          </span>
                          {(metadadosAudio.orgaosComConflito || []).length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-400">
                              <AlertTriangle className="w-3 h-3" />
                              {metadadosAudio.orgaosComConflito.length}{' '}
                              {metadadosAudio.orgaosComConflito.length === 1 ? 'divergência' : 'divergências'}
                            </span>
                          )}
                          {audioDrawerAberto ? (
                            <ChevronUp className="w-3.5 h-3.5 opacity-70" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                          )}
                        </button>
                      </div>

                      {metadadosAudio.aviso && (
                        <p className="mt-2 text-[11px] font-semibold text-amber-400">
                          {metadadosAudio.aviso}
                        </p>
                      )}

                      {audioDrawerAberto && (
                        <div className="mt-3 space-y-2">
                          {(metadadosAudio.orgaosComConflito || []).length > 0 && (
                            <div
                              className={`p-2.5 rounded-xl border text-[11px] space-y-1.5 ${
                                darkMode
                                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                                  : 'bg-amber-50 border-amber-300 text-amber-900'
                              }`}
                            >
                              <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Pontos de atenção (Áudio × Imagem)
                              </p>
                              <ul className="space-y-1 list-disc pl-4">
                                {metadadosAudio.orgaosComConflito.map((conf, cIdx) => (
                                  <li key={`${conf.orgao || 'conf'}-${cIdx}`}>
                                    <strong>{conf.orgao}:</strong> {conf.motivo || conf.resumoAudio}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {metadadosAudio.transcricao && (
                            <div
                              className={`p-2.5 rounded-xl border text-[11px] leading-relaxed ${
                                darkMode
                                  ? 'bg-vetaro-bg border-slate-800 text-slate-300'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <p className="text-[10px] font-extrabold uppercase tracking-wider text-vetaro-accent mb-1">
                                Transcrição do áudio
                              </p>
                              <p className="italic">“{metadadosAudio.transcricao}”</p>
                            </div>
                          )}

                          {metadadosAudio.suspeitaClinica && (
                            <p className={`text-[11px] ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                              <strong className="text-vetaro-accent">Suspeita clínica:</strong>{' '}
                              {metadadosAudio.suspeitaClinica}
                            </p>
                          )}

                          {metadadosAudio.observacoesGerais && (
                            <p className={`text-[11px] ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                              <strong className="text-vetaro-accent">Observações gerais:</strong>{' '}
                              {metadadosAudio.observacoesGerais}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Comparativo de Exames Anteriores do Mesmo Paciente */}
                  {examesAnteriores.length > 0 && (
                    <div className="rounded-xl border border-vetaro-accent/30 bg-vetaro-accent-soft/50 p-3.5 transition">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setEvolucaoAberta((v) => !v)}
                          className="flex items-center gap-2 text-left text-xs font-semibold text-vetaro-ink"
                        >
                          <FileText className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />
                          <span>
                            Evolução clínica · {examesAnteriores.length}{' '}
                            {examesAnteriores.length === 1 ? 'exame anterior' : 'exames anteriores'} de{' '}
                            {pacienteForm?.nome || 'este paciente'}
                          </span>
                          {evolucaoAberta ? (
                            <ChevronUp className="w-3.5 h-3.5 opacity-70" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                          )}
                        </button>

                        {evolucaoAberta && examesAnteriores.length > 1 && (
                          <div className="flex flex-wrap items-center gap-1">
                            {examesAnteriores.map((ant, aIdx) => (
                              <button
                                key={ant.id}
                                type="button"
                                onClick={() => setExameAnteriorIdx(aIdx)}
                                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition ${
                                  exameAnteriorIdx === aIdx
                                    ? 'bg-vetaro-accent text-white dark:text-[#05241D]'
                                    : darkMode
                                    ? 'bg-slate-800 text-slate-300 hover:text-white'
                                    : 'bg-white text-slate-600 border border-slate-200'
                                }`}
                              >
                                {ant.dataExame || new Date(ant.criadoEm).toLocaleDateString('pt-BR')}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {evolucaoAberta && examesAnteriores[exameAnteriorIdx] && (
                        <div className="mt-3 space-y-2 max-h-64 overflow-y-auto pr-1">
                          {Array.isArray(examesAnteriores[exameAnteriorIdx].laudoEstruturado) &&
                          examesAnteriores[exameAnteriorIdx].laudoEstruturado.length > 0 ? (
                            examesAnteriores[exameAnteriorIdx].laudoEstruturado.map((org, oIdx) => (
                              <div
                                key={`${examesAnteriores[exameAnteriorIdx].id}-${oIdx}`}
                                className={`p-2.5 rounded-xl border text-[11px] leading-relaxed ${
                                  darkMode
                                    ? 'bg-vetaro-bg border-slate-800 text-slate-300'
                                    : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                <span className="font-extrabold text-vetaro-accent mr-1.5">
                                  {org.orgao || 'ÓRGÃO'}:
                                </span>
                                <span>{org.texto || org.achados || ''}</span>
                              </div>
                            ))
                          ) : (
                            <p className="text-[11px] text-slate-400">
                              Sem achados estruturados registrados neste exame anterior.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Auditoria Automática de Assertividade (Biometria & Coerência Interna) */}
                  {auditoriaCoerencia &&
                    ((auditoriaCoerencia.alertas?.length || 0) > 0 ||
                      (auditoriaCoerencia.alertasBiometricos?.length || 0) > 0 ||
                      (auditoriaCoerencia.correcoesAutomaticas?.length || 0) > 0) && (
                    <div
                      className={`rounded-2xl border p-3.5 transition ${
                        (auditoriaCoerencia.totalAlertas || 0) > 0
                          ? darkMode
                            ? 'bg-vetaro-bg border-amber-500/40'
                            : 'bg-amber-50/75 border-amber-300'
                          : darkMode
                          ? 'bg-vetaro-subtle border-vetaro-accent/30'
                          : 'bg-emerald-50/60 border-vetaro-accent/25'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setAuditoriaAberta((v) => !v)}
                          className="flex items-center gap-2 text-left text-xs font-extrabold"
                        >
                          <ShieldCheck
                            className={`w-4 h-4 shrink-0 ${
                              (auditoriaCoerencia.totalAlertas || 0) > 0
                                ? darkMode ? 'text-amber-400' : 'text-amber-600'
                                : darkMode ? 'text-vetaro-accent' : 'text-vetaro-accent'
                            }`}
                          />
                          <span>Auditoria de Assertividade · Biometria & Coerência</span>
                          {(auditoriaCoerencia.totalAlertas || 0) > 0 && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                darkMode
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-amber-200/80 text-amber-900'
                              }`}
                            >
                              {auditoriaCoerencia.totalAlertas}{' '}
                              {auditoriaCoerencia.totalAlertas === 1 ? 'ponto para revisar' : 'pontos para revisar'}
                            </span>
                          )}
                          {auditoriaAberta ? (
                            <ChevronUp className="w-3.5 h-3.5 opacity-70" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                          )}
                        </button>
                      </div>

                      {auditoriaAberta && (
                        <div className="mt-2.5 space-y-1.5">
                          {(auditoriaCoerencia.alertas || []).map((al, aIdx) => (
                            <div
                              key={`coer-${aIdx}`}
                              className={`p-2 rounded-xl border text-[11px] leading-relaxed flex items-start gap-2 ${
                                darkMode
                                  ? 'bg-vetaro-bg border-amber-500/25 text-slate-200'
                                  : 'bg-white border-amber-200 text-slate-700'
                              }`}
                            >
                              <AlertTriangle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${darkMode ? 'text-amber-400' : 'text-amber-600'}`} />
                              <div>
                                <span className={`font-extrabold mr-1.5 ${darkMode ? 'text-amber-400' : 'text-amber-700'}`}>
                                  [{al.orgao || 'COERÊNCIA'}]
                                </span>
                                <span>{al.mensagem}</span>
                              </div>
                            </div>
                          ))}

                          {(auditoriaCoerencia.alertasBiometricos || []).map((bio, bIdx) => (
                            <div
                              key={`bio-${bIdx}`}
                              className={`p-2 rounded-xl border text-[11px] leading-relaxed flex items-start gap-2 ${
                                darkMode
                                  ? 'bg-vetaro-bg border-sky-500/25 text-slate-200'
                                  : 'bg-white border-sky-200 text-slate-700'
                              }`}
                            >
                              <AlertCircle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${darkMode ? 'text-sky-400' : 'text-sky-600'}`} />
                              <div>
                                <span className={`font-extrabold mr-1.5 ${darkMode ? 'text-sky-400' : 'text-sky-700'}`}>
                                  [BIOMETRIA · {bio.orgao}]
                                </span>
                                <span>{bio.mensagem}</span>
                              </div>
                            </div>
                          ))}

                          {(auditoriaCoerencia.correcoesAutomaticas || []).map((cor, cIdx) => (
                            <div
                              key={`fix-${cIdx}`}
                              className={`p-2 rounded-xl border text-[11px] leading-relaxed flex items-start gap-2 ${
                                darkMode
                                  ? 'bg-vetaro-bg border-vetaro-accent/25 text-slate-300'
                                  : 'bg-white border-emerald-200 text-slate-600'
                              }`}
                            >
                              <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${darkMode ? 'text-vetaro-accent' : 'text-vetaro-accent'}`} />
                              <span>{cor.mensagem}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cards de cada Órgão */}
                  {laudoForm.map((item, idx) => {
                    const isDragging = draggedOrgaoIdx === idx;
                    const isDragOver = dragOverOrgaoIdx === idx && draggedOrgaoIdx !== null && draggedOrgaoIdx !== idx;
                    const isSyncedFocus = isAnaliseMode && syncedOrgaoIdx === idx;
                    const isActiveCard = activeOrgaoIdx === idx;
                    const mostrarDiagDif = Boolean((item.diagDif || '').trim()) || Boolean(diagDifAbertos[idx]);
                    const matchedImgIdx = isAnaliseMode ? resolverIndiceImagemParaOrgao(item.orgao, imagensUltrassom) : -1;
                    const normOrgaoKey = normalizarOrgaoAuditoria(item.orgao);
                    const audioOrigemInfo = metadadosAudio?.origemPorOrgao
                      ? (metadadosAudio.origemPorOrgao[item.orgao] ||
                          Object.entries(metadadosAudio.origemPorOrgao).find(([k]) => {
                            const nk = normalizarOrgaoAuditoria(k);
                            return nk === normOrgaoKey;
                          })?.[1] ||
                          null)
                      : null;
                    const alertasCoerenciaOrgao = (auditoriaCoerencia?.alertas || []).filter((a) =>
                      alertaPertenceAoOrgao(a, normOrgaoKey)
                    );
                    const alertasBiometriaOrgao = (auditoriaCoerencia?.alertasBiometricos || []).filter((a) =>
                      alertaPertenceAoOrgao(a, normOrgaoKey)
                    );
                    return (
                    <div
                      key={idx}
                      ref={(el) => {
                        orgaoCardRefs.current[idx] = el;
                      }}
                      onClick={() => {
                        if (activeOrgaoIdx !== idx) {
                          setActiveOrgaoIdx(idx);
                          livePreviewRef.current?.highlightOrgan?.(item.orgao);
                        }
                      }}
                      onFocusCapture={() => {
                        if (activeOrgaoIdx !== idx) {
                          setActiveOrgaoIdx(idx);
                          livePreviewRef.current?.highlightOrgan?.(item.orgao);
                        }
                      }}
                      draggable
                      onDragStart={(e) => {
                        if (!dragOrgaoPermitidoRef.current) {
                          e.preventDefault();
                          return;
                        }
                        setDraggedOrgaoIdx(idx);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(idx));
                      }}
                      onDragOver={(e) => {
                        if (draggedOrgaoIdx === null) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverOrgaoIdx !== idx) setDragOverOrgaoIdx(idx);
                      }}
                      onDragLeave={() => {
                        if (dragOverOrgaoIdx === idx) setDragOverOrgaoIdx(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedOrgaoIdx !== null && draggedOrgaoIdx !== idx) {
                          handleReordenarOrgao(draggedOrgaoIdx, idx);
                        }
                        setDraggedOrgaoIdx(null);
                        setDragOverOrgaoIdx(null);
                        dragOrgaoPermitidoRef.current = false;
                      }}
                      onDragEnd={() => {
                        setDraggedOrgaoIdx(null);
                        setDragOverOrgaoIdx(null);
                        dragOrgaoPermitidoRef.current = false;
                      }}
                      className={`p-3.5 rounded-2xl border transition-all duration-200 group ${
                        isDragging
                          ? 'opacity-50 scale-[0.99] ring-1 ring-vetaro-accent/35 border-vetaro-accent/45'
                          : isDragOver || isSyncedFocus
                          ? 'border-vetaro-accent ring-2 ring-vetaro-accent/30 shadow-lg shadow-sm'
                          : isActiveCard
                          ? darkMode
                            ? 'bg-vetaro-surface border-vetaro-accent/40 shadow-sm shadow-sm'
                            : 'bg-white border-vetaro-accent/40 shadow-sm'
                          : darkMode
                          ? 'bg-vetaro-surface/90 border-slate-800/80 hover:border-slate-700'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      } ${isDragging || isDragOver || isSyncedFocus ? (darkMode ? 'bg-vetaro-surface' : 'bg-white') : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div
                            onMouseDown={() => { dragOrgaoPermitidoRef.current = true; }}
                            onMouseUp={() => { dragOrgaoPermitidoRef.current = false; }}
                            title="Arraste para reorganizar"
                            className={`p-1.5 -ml-1 rounded-lg cursor-grab active:cursor-grabbing transition shrink-0 ${
                              darkMode
                                ? 'text-slate-500 hover:text-vetaro-accent hover:bg-vetaro-accent-soft'
                                : 'text-slate-400 hover:text-vetaro-accent hover:bg-slate-100'
                            }`}
                          >
                            <GripVertical className="w-4 h-4" />
                          </div>
                          <span className="w-5 h-5 rounded-full bg-vetaro-accent-soft text-vetaro-accent text-[10px] font-extrabold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={item.orgao}
                            onChange={(e) => handleAlterarOrgao(idx, 'orgao', e.target.value)}
                            className={`font-extrabold text-xs uppercase tracking-wide px-2 py-0.5 rounded-lg border border-transparent focus:border-vetaro-accent bg-transparent min-w-0 flex-1 ${
                              darkMode ? 'text-white' : 'text-vetaro-ink'
                            }`}
                          />
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {audioOrigemInfo?.conflito ? (
                            <span
                              title={`Divergência Áudio × Imagem: ${audioOrigemInfo.resumoAudio || ''}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-400 border border-amber-500/35"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              <span className="hidden sm:inline">Revisar · Conflito</span>
                            </span>
                          ) : audioOrigemInfo?.origem === 'somente_audio' ? (
                            <span
                              title={`Relatado no áudio: ${audioOrigemInfo.resumoAudio || ''}`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                darkMode
                                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              <Mic className="w-3 h-3" />
                              <span className="hidden sm:inline">Só Áudio</span>
                            </span>
                          ) : audioOrigemInfo?.origem === 'audio_imagem' ? (
                            <span
                              title={`Complementado pelo áudio: ${audioOrigemInfo.resumoAudio || ''}`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                darkMode
                                  ? 'bg-vetaro-accent-soft text-vetaro-accent border-vetaro-accent/30'
                                  : 'bg-emerald-50 text-vetaro-accent border-emerald-200'
                              }`}
                            >
                              <Mic className="w-3 h-3" />
                              <span className="hidden sm:inline">Áudio + Imagem</span>
                            </span>
                          ) : null}
                          {alertasCoerenciaOrgao.length > 0 && (
                            <span
                              title={alertasCoerenciaOrgao.map((a) => a.mensagem).join(' • ')}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                darkMode
                                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/35'
                                  : 'bg-amber-100 text-amber-800 border-amber-300'
                              }`}
                            >
                              <ShieldCheck className="w-3 h-3" />
                              <span className="hidden sm:inline">Coerência</span>
                            </span>
                          )}
                          {alertasBiometriaOrgao.length > 0 && (
                            <span
                              title={alertasBiometriaOrgao.map((a) => a.mensagem).join(' • ')}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                darkMode
                                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              <AlertCircle className="w-3 h-3" />
                              <span className="hidden sm:inline">Biometria</span>
                            </span>
                          )}
                          {isSyncedFocus && (
                            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-vetaro-accent-soft text-vetaro-accent">
                              Foto {activeImageIdx + 1}/{imagensUltrassom.length}
                            </span>
                          )}
                          {isAnaliseMode && matchedImgIdx !== -1 && matchedImgIdx !== activeImageIdx && (
                            <button
                              type="button"
                              onClick={() => setActiveImageIdx(matchedImgIdx)}
                              title={`Ir para a foto de ${item.orgao}`}
                              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border inline-flex items-center gap-1 transition ${
                                darkMode
                                  ? 'border-vetaro-accent/35 bg-vetaro-accent-soft text-vetaro-accent hover:bg-vetaro-accent-soft'
                                  : 'border-teal-300 bg-teal-50 text-vetaro-accent hover:bg-teal-100'
                              }`}
                            >
                              <Camera className="w-3 h-3" />
                              <span>Ver foto</span>
                            </button>
                          )}
                          <div
                            className={`inline-flex items-center rounded-lg border overflow-hidden ${
                              darkMode
                                ? 'bg-vetaro-bg border-slate-700/80'
                                : 'bg-slate-100 border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoverOrgao(idx, 'cima')}
                              title="Subir posição"
                              className={`p-1.5 transition ${
                                idx === 0
                                  ? 'opacity-25 cursor-not-allowed text-slate-500'
                                  : darkMode
                                  ? 'text-slate-300 hover:bg-vetaro-accent-soft hover:text-vetaro-accent'
                                  : 'text-slate-600 hover:bg-vetaro-accent-soft hover:text-vetaro-accent'
                              }`}
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <div className={`w-px h-3.5 ${darkMode ? 'bg-slate-700/80' : 'bg-slate-200'}`} />
                            <button
                              type="button"
                              disabled={idx === laudoForm.length - 1}
                              onClick={() => handleMoverOrgao(idx, 'baixo')}
                              title="Descer posição"
                              className={`p-1.5 transition ${
                                idx === laudoForm.length - 1
                                  ? 'opacity-25 cursor-not-allowed text-slate-500'
                                  : darkMode
                                  ? 'text-slate-300 hover:bg-vetaro-accent-soft hover:text-vetaro-accent'
                                  : 'text-slate-600 hover:bg-vetaro-accent-soft hover:text-vetaro-accent'
                              }`}
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoverOrgao(idx)}
                            title="Remover este órgão do laudo"
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Textarea da Descrição do Órgão */}
                      <textarea
                        rows={3}
                        value={item.texto}
                        onChange={(e) => handleAlterarOrgao(idx, 'texto', e.target.value)}
                        placeholder="Descrição ultrassonográfica do órgão..."
                        className={`w-full p-3 rounded-xl border text-xs leading-relaxed font-sans ${
                          darkMode
                            ? 'bg-vetaro-bg border-slate-800 text-slate-200 focus:border-vetaro-accent'
                            : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-vetaro-accent'
                        }`}
                      />

                      {/* Barra rápida: ditado por voz + macros clínicas + Diag. Dif. sob demanda */}
                      <div
                        className={`mt-2 flex flex-wrap items-center gap-1.5 transition-opacity duration-150 ${
                          isActiveCard || isSyncedFocus
                            ? 'opacity-100'
                            : 'opacity-55 group-hover:opacity-100 focus-within:opacity-100'
                        }`}
                      >
                        <VoiceDictationButton
                          darkMode={darkMode}
                          compact
                          label="Ditar"
                          title={`Ditar achados em ${item.orgao || 'órgão'} (pt-BR)`}
                          onTranscript={(chunk) => {
                            const atual = item.texto || '';
                            handleAlterarOrgao(
                              idx,
                              'texto',
                              atual ? `${atual.trimEnd()} ${chunk}` : chunk
                            );
                          }}
                        />
                        {obterTemplatesParaOrgao(templatesUsuario, item.orgao).slice(0, 7).map((tpl) => {
                          const dotColor =
                            tpl.categoria === 'NORMAL'
                              ? 'bg-vetaro-accent'
                              : tpl.categoria === 'OBSERVACAO'
                              ? 'bg-sky-400'
                              : 'bg-amber-400';
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => {
                                const atual = (item.texto || '').trim();
                                const substituir = tpl.modoInsercao === 'SUBSTITUIR';
                                const proximo =
                                  substituir || !atual
                                    ? tpl.texto
                                    : `${atual} ${tpl.texto}`;
                                handleAlterarOrgao(idx, 'texto', proximo);
                                if (tpl.categoria === 'NORMAL' && substituir) {
                                  handleAlterarOrgao(idx, 'diagDif', '');
                                } else if (tpl.diagDif) {
                                  const diagAtual = (item.diagDif || '').trim();
                                  if (!diagAtual || substituir) {
                                    handleAlterarOrgao(idx, 'diagDif', tpl.diagDif);
                                  } else if (!diagAtual.toLowerCase().includes(tpl.diagDif.toLowerCase())) {
                                    handleAlterarOrgao(idx, 'diagDif', `${diagAtual.replace(/\.$/, '')}; ${tpl.diagDif}`);
                                  }
                                }
                                if (!tpl.isFallback && tpl.id) {
                                  api.registrarUsoTemplateFrase(tpl.id).catch(() => {});
                                }
                              }}
                              title={`${tpl.padraoIa ? '[Padrão automático da IA] ' : ''}${tpl.texto}${tpl.diagDif ? `\nDIAG. DIF.: ${tpl.diagDif}` : ''}`}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition ${
                                darkMode
                                  ? 'bg-vetaro-bg border-slate-800 text-slate-300 hover:border-vetaro-accent hover:text-vetaro-accent'
                                  : 'bg-white border-slate-200 text-slate-600 hover:border-vetaro-accent hover:text-vetaro-accent'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                              <span>+ {tpl.titulo}</span>
                            </button>
                          );
                        })}
                        {!mostrarDiagDif && (
                          <button
                            type="button"
                            onClick={() => setDiagDifAbertos((prev) => ({ ...prev, [idx]: true }))}
                            title="Adicionar Diagnóstico Diferencial neste órgão"
                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                              darkMode
                                ? 'border-slate-700/80 text-slate-400 hover:border-amber-400/60 hover:text-amber-300'
                                : 'border-slate-200 text-slate-500 hover:border-amber-500 hover:text-amber-700'
                            }`}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Diag. Dif.</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setNovoTplModal({
                              open: true,
                              orgao: item.orgao || 'GERAL',
                              textoAtual: item.texto || '',
                              diagDifAtual: item.diagDif || ''
                            })
                          }
                          title={`Criar novo template para ${item.orgao || 'este órgão'}`}
                          className="px-2 py-1 rounded-lg border border-dashed border-vetaro-accent/45 text-vetaro-accent hover:bg-vetaro-accent-soft text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Template</span>
                        </button>
                      </div>

                      {/* Campo Diagnóstico Diferencial (exibido apenas quando preenchido ou aberto sob demanda) */}
                      {mostrarDiagDif && (
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-[10px] font-bold text-amber-400/90 uppercase shrink-0">
                            Diag. Dif.:
                          </span>
                          <input
                            type="text"
                            autoFocus={!item.diagDif}
                            value={item.diagDif || ''}
                            placeholder="Ex: Sugere nefropatia crônica incipiente"
                            onChange={(e) => handleAlterarOrgao(idx, 'diagDif', e.target.value)}
                            className={`w-full px-2.5 py-1 rounded-lg border text-[11px] ${
                              darkMode
                                ? 'bg-vetaro-bg border-slate-700 text-slate-200 focus:border-vetaro-accent'
                                : 'bg-slate-50 border-slate-200 text-slate-700 focus:border-vetaro-accent'
                            }`}
                          />
                          {!(item.diagDif || '').trim() && (
                            <button
                              type="button"
                              onClick={() => setDiagDifAbertos((prev) => ({ ...prev, [idx]: false }))}
                              title="Ocultar campo vazio"
                              className="p-1 rounded-md text-slate-500 hover:text-slate-300 transition"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    );
                  })}
                  </>
                  )}

                  {/* Reorganizador de Imagens do Exame (Ultrassom — Drag & Drop + Setas) */}
                  {mostrarCardFotos && (
                    <div
                      className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 transition ${
                        darkMode ? 'bg-vetaro-surface border-slate-800' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-vetaro-accent-soft text-vetaro-accent flex items-center justify-center shrink-0">
                            <Camera className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs sm:text-sm font-extrabold">
                              Ordem das Imagens no PDF ({imagensUltrassom.length})
                            </h4>
                            <p className="text-[11px] text-slate-400">
                              Arraste as capturas ou use as setas para ajustar a sequência antes de baixar o PDF.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {imagensUltrassom.map((img, idx) => {
                          const isDragging = dragFotoUsIdx === idx;
                          const isDragOver = dragOverFotoUsIdx === idx && dragFotoUsIdx !== null && dragFotoUsIdx !== idx;
                          return (
                            <div
                              key={img.id || img.nome}
                              draggable
                              onDragStart={() => setDragFotoUsIdx(idx)}
                              onDragOver={(e) => {
                                e.preventDefault();
                                if (dragOverFotoUsIdx !== idx) setDragOverFotoUsIdx(idx);
                              }}
                              onDragLeave={() => {
                                if (dragOverFotoUsIdx === idx) setDragOverFotoUsIdx(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                handleDropFotoUs(dragFotoUsIdx, idx);
                                setDragFotoUsIdx(null);
                                setDragOverFotoUsIdx(null);
                              }}
                              onDragEnd={() => {
                                setDragFotoUsIdx(null);
                                setDragOverFotoUsIdx(null);
                              }}
                              className={`rounded-xl border overflow-hidden transition cursor-grab active:cursor-grabbing ${
                                isDragging
                                  ? 'opacity-45 border-vetaro-accent scale-[0.98]'
                                  : isDragOver
                                  ? 'border-vetaro-accent ring-2 ring-vetaro-accent/35'
                                  : darkMode
                                  ? 'bg-vetaro-bg border-slate-800 hover:border-slate-600'
                                  : 'bg-slate-50 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <div className="relative aspect-[4/3] bg-black overflow-hidden">
                                <img
                                  src={img.url}
                                  alt={`Captura ${idx + 1}`}
                                  loading="lazy"
                                  className="w-full h-full object-contain pointer-events-none select-none"
                                />
                                <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full text-[10px] font-black bg-vetaro-bg/90 text-vetaro-accent border border-vetaro-accent/35">
                                  #{idx + 1}
                                </span>
                                <span className="absolute top-1.5 right-1.5 p-1 rounded-md bg-vetaro-bg/85 text-slate-300">
                                  <GripVertical className="w-3.5 h-3.5" />
                                </span>
                              </div>
                              <div className="px-2.5 py-1.5 flex items-center justify-between gap-1 border-t border-slate-800/60">
                                <span className="text-[10px] font-bold text-slate-400 truncate">
                                  Foto {idx + 1}
                                </span>
                                <div className="inline-flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleMoverFotoUs(idx, 'antes')}
                                    title="Mover para antes"
                                    className="px-2 py-1 rounded-lg text-[11px] font-extrabold border border-slate-700/80 text-slate-300 hover:border-vetaro-accent hover:text-vetaro-accent disabled:opacity-25 disabled:cursor-not-allowed transition"
                                  >
                                    ←
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === imagensUltrassom.length - 1}
                                    onClick={() => handleMoverFotoUs(idx, 'depois')}
                                    title="Mover para depois"
                                    className="px-2 py-1 rounded-lg text-[11px] font-extrabold border border-slate-700/80 text-slate-300 hover:border-vetaro-accent hover:text-vetaro-accent disabled:opacity-25 disabled:cursor-not-allowed transition"
                                  >
                                    →
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* DIVISOR ARRASTÁVEL DO STUDIO (RESIZABLE SPLIT) */}
          {isStudioMode && activeTab === 'split' && (
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                setIsResizingSplit(true);
              }}
              title="Arraste para redimensionar editor e PDF"
              className={`w-1.5 shrink-0 cursor-col-resize flex items-center justify-center transition-colors group ${
                isResizingSplit
                  ? 'bg-vetaro-accent'
                  : darkMode
                  ? 'bg-slate-800 hover:bg-vetaro-accent/70'
                  : 'bg-slate-200 hover:bg-vetaro-accent/70'
              }`}
            >
              <div className="w-0.5 h-10 rounded-full bg-slate-500/60 group-hover:bg-white" />
            </div>
          )}

          {/* MODO PREVIEW A4 EM TEMPO REAL (BARRA ÚNICA LIMPA + EXPANDIR TELA CHEIA) */}
          {(activeTab === 'preview' || activeTab === 'split') && (
            <div
              className={`h-full min-h-0 flex flex-col relative ${
                darkMode ? 'bg-vetaro-bg' : 'bg-slate-200'
              } ${
                activeTab === 'split' ? (isStudioMode ? 'flex-1 min-w-0' : 'w-1/2') : 'w-full'
              }`}
            >
              {isResizingSplit && <div className="absolute inset-0 z-20 cursor-col-resize" />}
              {initialJobId ? (
                <LiveA4HtmlPreview
                  ref={livePreviewRef}
                  html={liveHtml}
                  loading={isLoadingLiveHtml}
                  error={liveHtmlError}
                  onRetry={atualizarPreviewHtmlAoVivo}
                  darkMode={darkMode}
                  title={`Pré-visualização A4 — ${pacienteForm.nome || 'Paciente'}`}
                  statusLabel={isRecompiling ? 'Compilando PDF oficial...' : ''}
                  emptyMessage="Montando folha A4 em tempo real..."
                  toolbarRightSlot={
                    <div className="flex items-center gap-1">
                      {pdfUrlLive && (
                        <a
                          href={pdfUrlLive}
                          target="_blank"
                          rel="noreferrer"
                          onClick={handleAbrirPdfNovaAba}
                          title={hasUnsavedChanges ? 'Salvar e abrir PDF oficial em nova aba' : 'Abrir PDF oficial em nova aba'}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition inline-flex items-center gap-1 ${
                            darkMode
                              ? 'border-slate-700/80 hover:border-vetaro-accent text-slate-300 hover:text-white'
                              : 'border-slate-300 hover:border-vetaro-accent text-slate-700 hover:text-slate-900'
                          }`}
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>PDF</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSelectTab(activeTab === 'preview' ? 'split' : 'preview')}
                        title={activeTab === 'preview' ? 'Voltar para editor lado a lado' : 'Expandir preview em tela cheia'}
                        className={`hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold transition ${
                          activeTab === 'preview'
                            ? 'border-vetaro-accent/45 bg-vetaro-accent-soft text-vetaro-accent'
                            : darkMode
                            ? 'border-slate-700/80 hover:border-vetaro-accent text-slate-300 hover:text-white'
                            : 'border-slate-300 hover:border-vetaro-accent text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        {activeTab === 'preview' ? (
                          <>
                            <Minimize2 className="w-3 h-3" />
                            <span>Editar</span>
                          </>
                        ) : (
                          <Maximize2 className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  }
                />
              ) : pdfDirectUrl ? (
                <iframe
                  key={pdfDirectUrl}
                  title="Pré-visualização do Laudo PDF"
                  src={pdfDirectUrl}
                  className="w-full h-full border-0 flex-1 block bg-slate-900"
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
                  <FileText className="w-12 h-12 mb-3 text-slate-500 opacity-60" />
                  <p className="text-sm font-bold">Arquivo PDF ainda não gerado nesta sessão.</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Edite as informações na aba "Editar Texto" e clique em "Salvar e Gerar Novo PDF".
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* BOTTOM SHEET MOBILE: DIAGRAMAÇÃO & ESTILO DESTE LAUDO (SOMENTE STUDIO MOBILE) */}
        {isStudioMobile && mobileStyleSheetOpen && (
          <div
            onClick={() => setMobileStyleSheetOpen(false)}
            className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-[2px] flex flex-col justify-end animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-h-[82vh] rounded-t-3xl border-t flex flex-col overflow-hidden shadow-2xl ${
                darkMode
                  ? 'bg-vetaro-surface border-slate-700/80 text-white'
                  : 'bg-white border-slate-200 text-vetaro-ink'
              }`}
            >
              {/* Alça (drag handle) */}
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-500/40" />
              </div>

              {/* Cabeçalho do Bottom Sheet */}
              <div className="px-4 py-2.5 border-b border-slate-700/40 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-vetaro-accent-soft text-vetaro-accent flex items-center justify-center shrink-0">
                    <Palette className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-extrabold truncate">Estilo deste Laudo</h4>
                    <p className="text-[11px] text-slate-400 truncate">
                      Vale só para este documento (não muda o padrão)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileStyleSheetOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white"
                  aria-label="Fechar ajustes de estilo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Controles Rápidos */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                {isSurgery ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2">
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Fonte</label>
                        <select
                          value={estiloCirurgiaForm.fontFamily}
                          onChange={(e) => handleEstiloCirurgiaChange('fontFamily', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {FONTES_CIRURGIA.map((f) => (
                            <option key={f} value={f}>{f.split(',')[0]}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Corpo</label>
                        <select
                          value={estiloCirurgiaForm.fontSizeBody}
                          onChange={(e) => handleEstiloCirurgiaChange('fontSizeBody', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {TAMANHOS_FONTE_CORPO.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Título</label>
                        <select
                          value={estiloCirurgiaForm.fontSizeTitulo}
                          onChange={(e) => handleEstiloCirurgiaChange('fontSizeTitulo', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {TAMANHOS_FONTE_TITULO.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Cabeçalho</label>
                        <select
                          value={estiloCirurgiaForm.fontSizeCabecalho}
                          onChange={(e) => handleEstiloCirurgiaChange('fontSizeCabecalho', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {TAMANHOS_FONTE_CORPO.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Espaço Tópicos</label>
                        <select
                          value={estiloCirurgiaForm.paragraphSpacing}
                          onChange={(e) => handleEstiloCirurgiaChange('paragraphSpacing', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {ESPACAMENTOS_TOPICOS.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <label className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border cursor-pointer ${
                        darkMode ? 'bg-vetaro-bg border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}>
                        <span className="font-bold text-[11px]">Imagem Assinatura</span>
                        <input
                          type="checkbox"
                          checked={estiloCirurgiaForm.mostrarAssinaturaImagem !== false}
                          onChange={(e) => handleEstiloCirurgiaChange('mostrarAssinaturaImagem', e.target.checked)}
                          className="accent-[var(--vetaro-accent)] w-4 h-4"
                        />
                      </label>
                      <label className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border cursor-pointer ${
                        darkMode ? 'bg-vetaro-bg border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}>
                        <span className="font-bold text-[11px]">Nome + CRMV</span>
                        <input
                          type="checkbox"
                          checked={estiloCirurgiaForm.mostrarAssinaturaTexto !== false}
                          onChange={(e) => handleEstiloCirurgiaChange('mostrarAssinaturaTexto', e.target.checked)}
                          className="accent-[var(--vetaro-accent)] w-4 h-4"
                        />
                      </label>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2">
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Fonte</label>
                        <select
                          value={estiloUltrassomForm.fontFamily}
                          onChange={(e) => handleEstiloUltrassomChange('fontFamily', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {FONTES_CIRURGIA.map((f) => (
                            <option key={f} value={f}>{f.split(',')[0]}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Corpo</label>
                        <select
                          value={estiloUltrassomForm.fontSizeBody}
                          onChange={(e) => handleEstiloUltrassomChange('fontSizeBody', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {TAMANHOS_FONTE_CORPO.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Título</label>
                        <select
                          value={estiloUltrassomForm.fontSizeTitulo}
                          onChange={(e) => handleEstiloUltrassomChange('fontSizeTitulo', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {TAMANHOS_FONTE_TITULO.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Cabeçalho</label>
                        <select
                          value={estiloUltrassomForm.fontSizeCabecalho}
                          onChange={(e) => handleEstiloUltrassomChange('fontSizeCabecalho', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {TAMANHOS_FONTE_CORPO.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Espaço Órgãos</label>
                        <select
                          value={estiloUltrassomForm.paragraphSpacing}
                          onChange={(e) => handleEstiloUltrassomChange('paragraphSpacing', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          {ESPACAMENTOS_TOPICOS.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Quebra de Página</label>
                        <select
                          value={estiloUltrassomForm.paginacaoTexto || 'preencher'}
                          onChange={(e) => handleEstiloUltrassomChange('paginacaoTexto', e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border font-bold text-xs ${
                            darkMode ? 'bg-vetaro-bg border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-vetaro-ink'
                          }`}
                        >
                          <option value="preencher">Preencher máximo por página</option>
                          <option value="equilibrar">Equilibrar conteúdo entre páginas</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <label className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border cursor-pointer ${
                        darkMode ? 'bg-vetaro-bg border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}>
                        <span className="font-bold text-[11px]">Imagem Assinatura</span>
                        <input
                          type="checkbox"
                          checked={estiloUltrassomForm.mostrarAssinaturaImagem !== false}
                          onChange={(e) => handleEstiloUltrassomChange('mostrarAssinaturaImagem', e.target.checked)}
                          className="accent-[var(--vetaro-accent)] w-4 h-4"
                        />
                      </label>
                      <label className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border cursor-pointer ${
                        darkMode ? 'bg-vetaro-bg border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}>
                        <span className="font-bold text-[11px]">Nome + CRMV</span>
                        <input
                          type="checkbox"
                          checked={estiloUltrassomForm.mostrarAssinaturaTexto !== false}
                          onChange={(e) => handleEstiloUltrassomChange('mostrarAssinaturaTexto', e.target.checked)}
                          className="accent-[var(--vetaro-accent)] w-4 h-4"
                        />
                      </label>
                    </div>
                  </>
                )}
              </div>

              {/* Rodapé do Bottom Sheet */}
              <div className="px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-slate-700/40 flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => (isSurgery ? handleResetarEstiloCirurgia() : handleResetarEstiloUltrassom())}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 shrink-0 ${
                    darkMode
                      ? 'border-slate-700 bg-vetaro-bg text-slate-300'
                      : 'border-slate-300 bg-slate-50 text-slate-700'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Padrão</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileStyleSheetOpen(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-extrabold bg-vetaro-accent text-white dark:text-[#05241D] shadow-sm active:scale-[0.98] transition"
                >
                  Aplicar e Fechar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* BARRA INFERIOR (FOOTER / ACTIONS) — no Studio Mobile com hierarquia limpa em linha única */}
        {isStudioMobile ? (
          <div
            className={`px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t flex items-center gap-2 shrink-0 relative ${
              darkMode ? 'bg-vetaro-surface border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={() => handleSalvarERecompilar()}
                disabled={isRecompiling}
                className="min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold border border-amber-500/45 bg-amber-500/15 text-amber-300 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition disabled:opacity-50"
              >
                {isRecompiling ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Save className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{isRecompiling ? 'Salvando...' : 'Salvar'}</span>
              </button>
            )}

            {shareDocId && (
              <button
                type="button"
                disabled={isRecompiling}
                onClick={handleAbrirCompartilhamento}
                aria-label="Compartilhar no WhatsApp"
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition active:scale-[0.98] disabled:opacity-50 ${
                  darkMode
                    ? 'border-vetaro-accent/35 bg-vetaro-accent-soft text-vetaro-accent'
                    : 'border-teal-300 bg-teal-50 text-vetaro-accent'
                }`}
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>WhatsApp</span>
              </button>
            )}

            {pdfUrlLive && (
              <a
                href={pdfUrlLive}
                target="_blank"
                rel="noreferrer"
                onClick={handleBaixarPdf}
                className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-extrabold bg-vetaro-accent text-white dark:text-[#05241D] flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm active:scale-[0.98] transition"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{isRecompiling ? 'Gerando...' : 'Baixar PDF'}</span>
              </a>
            )}

            {/* Menu compacto ⋯ (abre para cima) para Word, Abrir PDF, Regerar e Restaurar */}
            <div ref={mobileMoreRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMobileMoreOpen((v) => !v)}
                aria-label="Mais opções"
                className={`w-[42px] h-[42px] rounded-xl border flex items-center justify-center transition active:scale-[0.96] ${
                  mobileMoreOpen
                    ? 'border-vetaro-accent bg-vetaro-accent-soft text-vetaro-accent'
                    : darkMode
                    ? 'border-slate-700 bg-vetaro-surface text-slate-300'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {mobileMoreOpen && (
                <div
                  className={`absolute bottom-full right-0 mb-2 w-56 rounded-2xl border shadow-2xl py-1.5 z-50 text-xs ${
                    darkMode
                      ? 'bg-vetaro-surface border-slate-700 text-slate-200'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  {docxUrlLive && (
                    <a
                      href={docxUrlLive}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => {
                        setMobileMoreOpen(false);
                        handleBaixarWord(e);
                      }}
                      className={`w-full px-3.5 py-2.5 flex items-center gap-2.5 font-bold transition ${
                        darkMode ? 'active:bg-white/10' : 'active:bg-slate-100'
                      }`}
                    >
                      <FileCheck className="w-4 h-4 text-vetaro-accent" />
                      <span>Baixar Word (.docx)</span>
                    </a>
                  )}
                  {pdfUrlLive && (
                    <a
                      href={pdfUrlLive}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => {
                        setMobileMoreOpen(false);
                        handleAbrirPdfNovaAba(e);
                      }}
                      className={`w-full px-3.5 py-2.5 flex items-center gap-2.5 font-bold transition ${
                        darkMode ? 'active:bg-white/10' : 'active:bg-slate-100'
                      }`}
                    >
                      <ExternalLink className="w-4 h-4 text-slate-400" />
                      <span>Abrir PDF em nova aba</span>
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={isRecompiling}
                    onClick={() => {
                      setMobileMoreOpen(false);
                      handleSalvarERecompilar();
                    }}
                    className={`w-full px-3.5 py-2.5 flex items-center gap-2.5 font-bold text-left transition disabled:opacity-50 ${
                      darkMode ? 'active:bg-white/10' : 'active:bg-slate-100'
                    }`}
                  >
                    <RefreshCw className={`w-4 h-4 text-slate-400 ${isRecompiling ? 'animate-spin' : ''}`} />
                    <span>Forçar regeração do PDF</span>
                  </button>
                  {hasUnsavedChanges && (
                    <>
                      <div className={`my-1 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`} />
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMoreOpen(false);
                          handleRestaurar();
                        }}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 font-bold text-left text-rose-400 active:bg-rose-500/10 transition"
                      >
                        <Undo2 className="w-4 h-4" />
                        <span>Restaurar original da IA</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
        <div
          className={`px-4 sm:px-6 py-3.5 border-t border-vetaro-border bg-vetaro-surface flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            isStudioMode ? 'xl:hidden ' : ''
          }`}
        >
          {/* Lado Esquerdo: Restaurar ou Descartar */}
          <div className="flex items-center gap-2">
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={handleRestaurar}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-vetaro-muted hover:text-rose-500 flex items-center gap-1.5 transition"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Restaurar Original</span>
              </button>
            )}
          </div>

          {/* Lado Direito: Salvar e Gerar Novo PDF + Downloads */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Botão de Salvar e Recompilar */}
            <button
              type="button"
              onClick={handleSalvarERecompilar}
              disabled={isRecompiling}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                isRecompiling
                  ? 'bg-vetaro-border text-vetaro-muted cursor-wait'
                  : 'bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover'
              }`}
            >
              {isRecompiling ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Recompilando PDF e Word...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>{hasUnsavedChanges ? 'Salvar e Gerar Novo PDF' : 'Regerar PDF'}</span>
                </>
              )}
            </button>

            {/* Links de Download Atualizados */}
            {docxUrlLive && (
              <a
                href={docxUrlLive}
                target="_blank"
                rel="noreferrer"
                onClick={handleBaixarWord}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-subtle text-vetaro-ink hover:border-vetaro-accent flex items-center gap-1.5 transition"
              >
                <FileCheck className="w-3.5 h-3.5 text-vetaro-accent" />
                <span className="hidden sm:inline">Baixar</span> Word
              </a>
            )}

            {shareDocId && (
              <button
                type="button"
                disabled={isRecompiling}
                onClick={handleAbrirCompartilhamento}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-vetaro-accent/35 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent flex items-center gap-1.5 transition disabled:opacity-50"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            )}

            {pdfUrlLive && (
              <a
                href={pdfUrlLive}
                target="_blank"
                rel="noreferrer"
                onClick={handleBaixarPdf}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover flex items-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isRecompiling ? 'Gerando' : 'Baixar'}</span> PDF
              </a>
            )}
          </div>
        </div>
        )}
      </div>

      <TemplateFraseModal
        isOpen={novoTplModal.open}
        onClose={() => setNovoTplModal({ open: false, orgao: '', textoAtual: '', diagDifAtual: '' })}
        defaultOrgao={novoTplModal.orgao}
        currentOrganText={novoTplModal.textoAtual}
        currentOrganDiagDif={novoTplModal.diagDifAtual}
        templatesExistentes={templatesUsuario}
        darkMode={darkMode}
        onSaved={(salvo) => {
          const orgaoSalvo = normalizarChaveOrgaoClient(salvo.orgao);
          setTemplatesUsuario((prev) => {
            const base = [salvo, ...prev];
            return salvo.padraoIa
              ? base.map((t) =>
                  t.id !== salvo.id && normalizarChaveOrgaoClient(t.orgao) === orgaoSalvo
                    ? { ...t, padraoIa: false }
                    : t
                )
              : base;
          });
          if (onToast) onToast(`Template "${salvo.titulo}" salvo para ${salvo.orgao}!`);
        }}
      />

      <ShareReportModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        tipo={shareTipo}
        documentoId={shareDocId}
        pacienteNome={pacienteForm?.nome || report.paciente?.nome || report.patient || 'Paciente'}
        pacienteEspecie={pacienteForm?.especie || report.paciente?.especie || ''}
        tutorNome={pacienteForm?.tutor || report.paciente?.tutor || report.tutor || ''}
        procedimento={cirurgiaForm?.procedimento || report.cirurgia?.procedimento || ''}
        darkMode={darkMode}
        onToast={onToast}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
