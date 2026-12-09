import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles,
  FileText,
  Upload,
  RotateCcw,
  Layers,
  Type,
  X,
  Stethoscope,
  Building2,
  FileUp,
  Eye,
  Layout,
  Camera,
  RefreshCw,
  MoreVertical,
  Maximize2,
  Minimize2,
  ArrowUpRight,
  Check
} from 'lucide-react';
import { api } from '../services/api';
import LiveA4HtmlPreview from './LiveA4HtmlPreview';
import {
  ImportarPadraoPdfModal,
  ConfirmarRestauracaoModal
} from './modals/ImportarPadraoPdfModal';

const FONTES_DISPONIVEIS = [
  'Calibri, sans-serif',
  'Arial, sans-serif',
  'Helvetica, sans-serif',
  'Roboto, sans-serif',
  'Times New Roman, serif',
  'Segoe UI, sans-serif'
];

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

const ROTULOS_PADRAO = {
  data: 'DATA DO PROCEDIMENTO CIRÚRGICO',
  procedimento: 'PROCEDIMENTO',
  diagnostico: 'DIAGNÓSTICO PRÉ-CIRÚRGICO',
  descricao: 'DESCRIÇÃO DO PROCEDIMENTO CIRÚRGICO',
  evolucao: 'EVOLUÇÃO E CONSIDERAÇÕES'
};

const PESSOAS_VERBAIS_PADRAO = [
  { value: 'impessoal / 3ª pessoa', label: 'Impessoal / 3ª pessoa (Realizou-se, Procedeu-se)' },
  { value: '1ª pessoa do plural', label: '1ª pessoa do plural (Realizamos, Procedemos)' },
  { value: '1ª pessoa do singular', label: '1ª pessoa do singular (Realizei, Procedi)' }
];

function normalizarCorHexPicker(valor, fallback) {
  return typeof valor === 'string' && /^#[0-9a-fA-F]{6}$/.test(valor.trim())
    ? valor.trim()
    : fallback;
}

export default function EstiloCirurgiaTab({
  darkMode,
  isMobileLayout,
  isVisible = true,
  onToast,
  userProfile,
  setUserProfile,
  onOpenPerfilMarca,
  onDirtyChange
}) {
  const fileInputRef = useRef(null);
  const modalFileInputRef = useRef(null);
  const menuMaisRef = useRef(null);
  const timersAnaliseRef = useRef([]);

  const [perfilDb, setPerfilDb] = useState(null);
  const [carregando, setCarregando] = useState(true);

  const [arquivosPdfs, setArquivosPdfs] = useState([]);
  const [dragAtivo, setDragAtivo] = useState(false);
  const [analisando, setAnalisando] = useState(false);
  const [etapaAnalise, setEtapaAnalise] = useState('');

  const [perfilEditando, setPerfilEditando] = useState(null);
  const [perfilSalvoSnapshot, setPerfilSalvoSnapshot] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [redefinindo, setRedefinindo] = useState(false);

  // 4 abas funcionais + controle independente de visualização A4
  const [abaEditorAtiva, setAbaEditorAtiva] = useState('identidade'); // 'identidade' | 'diagramacao' | 'tipografia' | 'redacao'
  const [previewExpandido, setPreviewExpandido] = useState(false);
  const [mostrarPreviewMobile, setMostrarPreviewMobile] = useState(false);

  // Modais e menu overflow
  const [modalImportarAberto, setModalImportarAberto] = useState(false);
  const [modalResetAberto, setModalResetAberto] = useState(false);
  const [menuMaisAberto, setMenuMaisAberto] = useState(false);

  // Preview A4 ao vivo
  const [previewHtml, setPreviewHtml] = useState('');
  const [gerandoPdfPreview, setGerandoPdfPreview] = useState(false);
  const [gerandoPdfTeste, setGerandoPdfTeste] = useState(false);
  const [erroPdfPreview, setErroPdfPreview] = useState('');
  const previewAbortRef = useRef(0);
  const previewControllerRef = useRef(null);

  const montarEstadoEdicao = (origem, usuarioFallback, layoutFallback) => {
    const tVisual = origem.templateVisual || origem.layoutDetectado || {};
    const rotulos = {
      ...ROTULOS_PADRAO,
      ...(tVisual.rotulosSecoes || {})
    };
    return {
      nomeDetectado: origem.nomeDetectado || usuarioFallback?.nome || userProfile?.name || '',
      crmvDetectado: origem.crmvDetectado || usuarioFallback?.crmv || userProfile?.crmv || '',
      clinicaDetectada: origem.clinicaDetectada || usuarioFallback?.nomeClinica || userProfile?.clinicName || '',
      layoutDetectado: origem.layoutDetectado || layoutFallback || {},
      templateVisual: {
        ...tVisual,
        tipoCabecalho: tVisual.tipoCabecalho || 'logo-esquerda-dados-direita',
        tipoDadosPaciente: tVisual.tipoDadosPaciente || 'duas-colunas-limpo',
        tituloDocumento: tVisual.tituloDocumento || 'RELATÓRIO CIRÚRGICO',
        subtituloDocumento: tVisual.subtituloDocumento || '',
        alinhamentoTitulo: tVisual.alinhamentoTitulo || 'center',
        decoracaoTitulo: tVisual.decoracaoTitulo || 'nenhuma',
        estiloSecoes: tVisual.estiloSecoes || 'negrito-inline',
        rotuloResponsavel: tVisual.rotuloResponsavel || 'Responsável',
        rotulosSecoes: rotulos,
        tituloRegistroFotografico: tVisual.tituloRegistroFotografico || 'REGISTRO FOTOGRÁFICO INTRAOPERATÓRIO',
        legendaPadraoFoto: tVisual.legendaPadraoFoto || 'Registro fotográfico intraoperatório / peça cirúrgica',
        posicaoAssinatura: tVisual.posicaoAssinatura || 'centro',
        linhaAssinatura: tVisual.linhaAssinatura !== undefined ? Boolean(tVisual.linhaAssinatura) : false,
        mostrarAssinaturaImagem: tVisual.mostrarAssinaturaImagem !== undefined ? Boolean(tVisual.mostrarAssinaturaImagem) : true,
        mostrarAssinaturaTexto: tVisual.mostrarAssinaturaTexto !== undefined ? Boolean(tVisual.mostrarAssinaturaTexto) : true,
        textoAvisoLegal: tVisual.textoAvisoLegal || '',
        rodapeContato: tVisual.rodapeContato || '',
        corPrimaria: tVisual.corPrimaria || layoutFallback?.cor_primaria || '#1B365D',
        corSecundaria: tVisual.corSecundaria || layoutFallback?.cor_secundaria || '#4A777A',
        corFundoBlocos: tVisual.corFundoBlocos || '#F8FAFC',
        corBordaTabelas: tVisual.corBordaTabelas || '#E2E8F0',
        fontFamily: tVisual.fontFamily || layoutFallback?.font_family || 'Calibri, sans-serif',
        fontSizeBody: tVisual.fontSizeBody || layoutFallback?.font_size_body || '11pt',
        fontSizeCabecalho: tVisual.fontSizeCabecalho || layoutFallback?.font_size_cabecalho || tVisual.fontSizeBody || layoutFallback?.font_size_body || '11pt',
        fontSizeTitulo: tVisual.fontSizeTitulo || layoutFallback?.font_size_titulo || '13.5pt',
        marginTop: tVisual.marginTop || layoutFallback?.margin_top || '18mm',
        marginBottom: tVisual.marginBottom || layoutFallback?.margin_bottom || '18mm',
        marginLeft: tVisual.marginLeft || layoutFallback?.margin_left || '20mm',
        marginRight: tVisual.marginRight || layoutFallback?.margin_right || '20mm',
        lineHeight: tVisual.lineHeight || layoutFallback?.line_height || '1.35',
        paragraphSpacing: tVisual.paragraphSpacing || layoutFallback?.paragraph_spacing || '8pt'
      },
      ordemSecoes: Array.isArray(origem.ordemSecoes) && origem.ordemSecoes.length > 0
        ? [...origem.ordemSecoes]
        : Object.values(rotulos),
      estiloRedacao: {
        frasePadraoAntissepsia: origem.estiloRedacao?.frasePadraoAntissepsia || '',
        frasePadraoEvolucao: origem.estiloRedacao?.frasePadraoEvolucao || '',
        pessoaVerbal: origem.estiloRedacao?.pessoaVerbal || 'impessoal / 3ª pessoa',
        detalhamentoFios: origem.estiloRedacao?.detalhamentoFios || 'detalhado por planos anatômicos'
      },
      vocabularioPreferido: origem.vocabularioPreferido || {},
      observacoesEstilo: origem.observacoesEstilo || '',
      atualizarUsuarioCrmv: true,
      atualizarUsuarioClinica: true,
      atualizarUsuarioNome: false,
      amostras: origem.arquivosAmostras || origem.amostras || []
    };
  };

  const carregarPerfil = async () => {
    setCarregando(true);
    try {
      const res = await api.getPerfilCirurgico();
      if (res && res.sucesso) {
        setPerfilDb(res.perfil);
        if (res.perfil && res.perfil.ativo) {
          const estado = montarEstadoEdicao(res.perfil, res.usuario, res.layout);
          setPerfilEditando(estado);
          setPerfilSalvoSnapshot(JSON.stringify(estado));
        } else {
          setPerfilEditando(null);
          setPerfilSalvoSnapshot(null);
        }
      }
    } catch (err) {
      console.warn('Erro ao carregar perfil cirúrgico:', err.message);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarPerfil();
  }, []);

  useEffect(() => {
    if (!menuMaisAberto) return undefined;
    const onClickFora = (e) => {
      if (menuMaisRef.current && !menuMaisRef.current.contains(e.target)) {
        setMenuMaisAberto(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuMaisAberto(false);
    };
    document.addEventListener('mousedown', onClickFora);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickFora);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuMaisAberto]);

  const gerarPreviewHtmlAoVivo = async (perfilAtual) => {
    const alvo = perfilAtual || perfilEditando;
    if (!alvo) return;
    const reqId = ++previewAbortRef.current;
    if (previewControllerRef.current) {
      previewControllerRef.current.abort();
    }
    const controller = new AbortController();
    previewControllerRef.current = controller;
    setGerandoPdfPreview(true);
    setErroPdfPreview('');
    try {
      const html = await api.previewPadraoCirurgiaHtml({
        nomeDetectado: alvo.nomeDetectado,
        crmvDetectado: alvo.crmvDetectado,
        clinicaDetectada: alvo.clinicaDetectada,
        templateVisual: alvo.templateVisual,
        estiloRedacao: alvo.estiloRedacao,
        ordemSecoes: alvo.ordemSecoes
      }, { signal: controller.signal });
      if (reqId !== previewAbortRef.current) return;
      setPreviewHtml(html);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (reqId === previewAbortRef.current) {
        setErroPdfPreview(err.message || 'Falha ao gerar pré-visualização A4.');
      }
    } finally {
      if (reqId === previewAbortRef.current) {
        setGerandoPdfPreview(false);
      }
    }
  };

  const handleTestarPdfReal = async () => {
    if (!perfilEditando || gerandoPdfTeste) return;
    setGerandoPdfTeste(true);
    const novaAba = window.open('about:blank', '_blank', 'noopener,noreferrer');
    try {
      const blob = await api.previewPadraoCirurgia({
        nomeDetectado: perfilEditando.nomeDetectado,
        crmvDetectado: perfilEditando.crmvDetectado,
        clinicaDetectada: perfilEditando.clinicaDetectada,
        templateVisual: perfilEditando.templateVisual,
        estiloRedacao: perfilEditando.estiloRedacao,
        ordemSecoes: perfilEditando.ordemSecoes
      });
      const url = URL.createObjectURL(blob);
      if (novaAba) {
        novaAba.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      if (novaAba) novaAba.close();
      if (onToast) onToast('Erro ao gerar PDF de teste: ' + err.message, 'error');
    } finally {
      setGerandoPdfTeste(false);
    }
  };

  useEffect(() => {
    if (!perfilEditando) return undefined;
    if (isMobileLayout && !mostrarPreviewMobile) return undefined;
    const delayMs = previewHtml ? 180 : 0;
    const timer = setTimeout(() => {
      gerarPreviewHtmlAoVivo(perfilEditando);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [perfilEditando, isMobileLayout, mostrarPreviewMobile]);

  useEffect(() => {
    return () => {
      if (previewControllerRef.current) {
        previewControllerRef.current.abort();
      }
      timersAnaliseRef.current.forEach((t) => clearTimeout(t));
      timersAnaliseRef.current = [];
    };
  }, []);

  const formatarTamanho = (bytes) => {
    if (!bytes) return '0 KB';
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(0)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  };

  const handleSelecionarArquivos = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const pdfsValidos = [];
    let ignorados = 0;

    for (const f of files) {
      const isPdf = f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf';
      if (!isPdf) {
        ignorados++;
        continue;
      }
      if (f.size > 15 * 1024 * 1024) {
        if (onToast) onToast(`O arquivo "${f.name}" excede o limite de 15MB.`);
        continue;
      }
      pdfsValidos.push(f);
    }

    if (ignorados > 0 && onToast) {
      onToast(`${ignorados} arquivo(s) foram ignorados porque não são PDFs.`);
    }

    const total = [...arquivosPdfs, ...pdfsValidos];
    if (total.length > 10) {
      setArquivosPdfs(total.slice(0, 10));
      if (onToast) onToast('Limite de 10 PDFs atingido.');
    } else {
      setArquivosPdfs(total);
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
    if (modalFileInputRef.current) modalFileInputRef.current.value = '';
  };

  const handleRemoverArquivo = (index) => {
    setArquivosPdfs((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAnalisarPdfs = async () => {
    if (arquivosPdfs.length === 0) {
      if (onToast) onToast('Selecione pelo menos 1 relatório cirúrgico em PDF.');
      return;
    }

    setAnalisando(true);
    setEtapaAnalise('Enviando relatórios cirúrgicos e iniciando análise visual com IA...');

    let timer1 = null;
    let timer2 = null;

    try {
      const formData = new FormData();
      arquivosPdfs.forEach((file) => formData.append('pdfs', file));

      timer1 = setTimeout(() => {
        setEtapaAnalise('Identificando cabeçalho, logotipo, paleta de cores, margens e seções cirúrgicas...');
      }, 3200);

      timer2 = setTimeout(() => {
        setEtapaAnalise('Mapeando estilo de redação técnica, antissepsia, síntese e registro fotográfico...');
      }, 7000);

      timersAnaliseRef.current = [timer1, timer2];

      const res = await api.aprenderPadraoCirurgia(formData);

      if (res && res.sucesso && res.perfilDetectado) {
        const estado = montarEstadoEdicao(res.perfilDetectado, userProfile, res.perfilDetectado.layoutDetectado);
        setPerfilEditando(estado);
        setModalImportarAberto(false);
        setArquivosPdfs([]);

        const ativos = res.perfilDetectado.templateVisual?.ativosVisuais;
        if (setUserProfile && (ativos?.headerLogoUrl || ativos?.assinaturaUrl)) {
          setUserProfile((prev) => {
            const temLogoManual = typeof prev?.logoUrl === 'string' && prev.logoUrl.includes('/uploads/logos/');
            return {
              ...prev,
              ...(!temLogoManual && ativos.headerLogoUrl ? { logoUrl: ativos.headerLogoUrl } : {}),
              ...(ativos.assinaturaUrl ? { assinaturaUrl: ativos.assinaturaUrl } : {})
            };
          });
        }

        if (onToast) {
          onToast('Padrão cirúrgico identificado! Revise os ajustes e clique em Salvar Padrão.');
        }
      }
    } catch (err) {
      console.error('Erro na análise de padrão cirúrgico:', err);
      if (onToast) onToast(`Falha ao analisar relatórios cirúrgicos: ${err.message}`);
    } finally {
      if (timer1) clearTimeout(timer1);
      if (timer2) clearTimeout(timer2);
      timersAnaliseRef.current = [];
      setAnalisando(false);
      setEtapaAnalise('');
    }
  };

  const handleSalvarPerfil = async () => {
    if (!perfilEditando) return;
    setSalvando(true);
    try {
      const payload = {
        ativo: true,
        nomeDetectado: perfilEditando.nomeDetectado,
        crmvDetectado: perfilEditando.crmvDetectado,
        clinicaDetectada: perfilEditando.clinicaDetectada,
        layoutDetectado: perfilEditando.templateVisual || perfilEditando.layoutDetectado,
        templateVisual: perfilEditando.templateVisual,
        ordemSecoes: perfilEditando.ordemSecoes,
        estiloRedacao: perfilEditando.estiloRedacao,
        vocabularioPreferido: perfilEditando.vocabularioPreferido,
        observacoesEstilo: perfilEditando.observacoesEstilo,
        atualizarUsuarioCrmv: perfilEditando.atualizarUsuarioCrmv,
        atualizarUsuarioClinica: perfilEditando.atualizarUsuarioClinica,
        atualizarUsuarioNome: perfilEditando.atualizarUsuarioNome,
        amostras: perfilEditando.amostras
      };

      const res = await api.salvarPerfilCirurgico(payload);
      if (res && res.sucesso) {
        setPerfilDb(res.perfil);
        setPerfilSalvoSnapshot(JSON.stringify(perfilEditando));
        if (setUserProfile) {
          setUserProfile((prev) => ({
            ...prev,
            crmv: perfilEditando.atualizarUsuarioCrmv && perfilEditando.crmvDetectado ? perfilEditando.crmvDetectado : prev.crmv,
            nomeClinica: perfilEditando.atualizarUsuarioClinica && perfilEditando.clinicaDetectada ? perfilEditando.clinicaDetectada : prev.nomeClinica,
            clinicName: perfilEditando.atualizarUsuarioClinica && perfilEditando.clinicaDetectada ? perfilEditando.clinicaDetectada : prev.clinicName,
            nome: perfilEditando.atualizarUsuarioNome && perfilEditando.nomeDetectado ? perfilEditando.nomeDetectado : prev.nome,
            name: perfilEditando.atualizarUsuarioNome && perfilEditando.nomeDetectado ? perfilEditando.nomeDetectado : prev.name
          }));
        }
        setArquivosPdfs([]);
        if (onToast) onToast('Padrão cirúrgico salvo! Seus novos relatórios cirúrgicos seguirão este modelo.');
      }
    } catch (err) {
      if (onToast) onToast(`Erro ao salvar padrão cirúrgico: ${err.message}`);
    } finally {
      setSalvando(false);
    }
  };

  const handleDescartarEdicao = () => {
    if (perfilSalvoSnapshot) {
      try {
        setPerfilEditando(JSON.parse(perfilSalvoSnapshot));
        if (onToast) onToast('Alterações descartadas.');
        return;
      } catch (_) {}
    }
    setPerfilEditando(null);
  };

  const handleConfirmarResetarPadrao = async () => {
    setRedefinindo(true);
    try {
      await api.resetPerfilCirurgico();
      setPreviewHtml('');
      setErroPdfPreview('');
      setPerfilDb(null);
      setPerfilEditando(null);
      setPerfilSalvoSnapshot(null);
      setArquivosPdfs([]);
      setModalResetAberto(false);
      await carregarPerfil();
      if (onToast) onToast('Padrão cirúrgico oficial restaurado.');
    } catch (err) {
      if (onToast) onToast(`Erro ao restaurar padrão cirúrgico: ${err.message}`);
    } finally {
      setRedefinindo(false);
    }
  };

  const handleCriarManualmente = () => {
    setPerfilEditando(montarEstadoEdicao({}, userProfile, {}));
  };

  const temPerfilAtivo = Boolean(perfilDb && perfilDb.ativo);
  const tv = perfilEditando?.templateVisual || {};

  const temAlteracoesPendentes = useMemo(() => {
    if (!perfilEditando) return false;
    if (!perfilSalvoSnapshot) return true;
    return JSON.stringify(perfilEditando) !== perfilSalvoSnapshot;
  }, [perfilEditando, perfilSalvoSnapshot]);

  useEffect(() => {
    if (onDirtyChange) onDirtyChange(temAlteracoesPendentes);
  }, [temAlteracoesPendentes, onDirtyChange]);

  const inputClass = `w-full px-3 py-2 rounded-xl text-xs border font-medium transition focus:outline-none focus:border-[#00D296] ${
    darkMode ? 'bg-[#0A141D] border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-800'
  }`;

  const abasEditor = [
    { id: 'identidade', label: 'Identidade', icon: Building2 },
    { id: 'diagramacao', label: 'Diagramação', icon: Layout },
    { id: 'tipografia', label: 'Cores & Fonte', icon: Type },
    { id: 'redacao', label: 'Seções & Redação', icon: Layers }
  ];

  const qtdAmostras = perfilDb?.quantidadeAmostras || perfilEditando?.amostras?.length || 0;

  return (
    <div className={`space-y-4 ${isMobileLayout ? 'pb-24' : 'pb-16'}`}>
      {/* 1. Barra de Status & Ações Compacta */}
      <div
        className={`px-4 py-3 sm:px-5 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-3 transition ${
          darkMode ? 'bg-[#0F1C26] border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          {temPerfilAtivo ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[#00D296]/15 text-[#0D5C56] dark:text-[#00D296] border border-[#00D296]/30 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00D296]" />
              <span>
                Cirúrgico personalizado{qtdAmostras > 0 ? ` · ${qtdAmostras} PDF${qtdAmostras > 1 ? 's' : ''}` : ''}
              </span>
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border shrink-0 ${
                darkMode
                  ? 'bg-slate-800/80 text-slate-300 border-slate-700'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <span>Padrão Oficial Vetaro</span>
            </span>
          )}
          <p className={`text-xs truncate ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            {temPerfilAtivo
              ? `Ativo para ${perfilDb.nomeDetectado || userProfile?.name || 'Cirurgião(ã)'} · ${perfilDb.clinicaDetectada || userProfile?.clinicName || 'Clínica'}`
              : 'Envie de 1 a 10 relatórios cirúrgicos em PDF para a IA copiar seu padrão ou personalize manualmente.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start md:self-auto">
          {temPerfilAtivo && (
            <button
              type="button"
              onClick={() => setModalImportarAberto(true)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                darkMode
                  ? 'bg-[#0A141D] border-slate-700 text-slate-200 hover:border-[#00D296]'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-[#0D5C56]'
              }`}
            >
              <FileUp className="w-3.5 h-3.5 text-[#00D296]" />
              <span>Importar PDF (IA)</span>
            </button>
          )}

          {!temPerfilAtivo && !perfilEditando && !carregando && (
            <button
              type="button"
              onClick={handleCriarManualmente}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                darkMode
                  ? 'border-[#00D296]/40 text-[#00D296] hover:bg-[#00D296]/10'
                  : 'border-[#0D5C56]/35 bg-[#E3FAF2] text-[#0D5C56] hover:bg-[#ccf5e7]'
              }`}
            >
              Personalizar Manualmente
            </button>
          )}

          {temPerfilAtivo && (
            <div className="relative" ref={menuMaisRef}>
              <button
                type="button"
                onClick={() => setMenuMaisAberto((v) => !v)}
                title="Mais opções"
                aria-label="Mais opções"
                aria-expanded={menuMaisAberto}
                className={`p-1.5 rounded-xl border transition ${
                  darkMode
                    ? 'bg-[#0A141D] border-slate-700 text-slate-300 hover:border-slate-500'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuMaisAberto && (
                <div
                  className={`absolute right-0 mt-1.5 w-56 rounded-xl border shadow-xl py-1.5 z-30 text-xs ${
                    darkMode
                      ? 'bg-[#121E28] border-slate-700 text-slate-200'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {onOpenPerfilMarca && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuMaisAberto(false);
                        onOpenPerfilMarca();
                      }}
                      className={`w-full px-3.5 py-2 text-left flex items-center gap-2 font-semibold transition ${
                        darkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5 text-[#00D296]" />
                      <span>Editar logo e carimbo</span>
                    </button>
                  )}
                  {perfilEditando && (
                    <button
                      type="button"
                      disabled={gerandoPdfTeste}
                      onClick={() => {
                        setMenuMaisAberto(false);
                        handleTestarPdfReal();
                      }}
                      className={`w-full px-3.5 py-2 text-left flex items-center gap-2 font-semibold transition ${
                        darkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-400" />
                      <span>Abrir PDF de teste</span>
                    </button>
                  )}
                  <div className={`my-1 border-t ${darkMode ? 'border-slate-800' : 'border-slate-100'}`} />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuMaisAberto(false);
                      setModalResetAberto(true);
                    }}
                    className={`w-full px-3.5 py-2 text-left flex items-center gap-2 font-bold text-rose-500 transition ${
                      darkMode ? 'hover:bg-rose-500/10' : 'hover:bg-rose-50'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurar Padrão Oficial</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Dropzone visível diretamente SOMENTE quando ainda não há padrão cirúrgico salvo */}
      {!temPerfilAtivo && (
        <div
          className={`p-5 sm:p-6 rounded-2xl border space-y-4 ${
            darkMode
              ? 'bg-gradient-to-br from-[#0D2527]/80 to-[#0F1C26] border-[#00D296]/35'
              : 'bg-gradient-to-br from-[#E9FBF5]/70 to-white border-[#00D296]/40'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#00D296]" />
                <span>Copiar seu Padrão Cirúrgico com IA</span>
              </h4>
              <p className={`text-xs mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Suba de 1 a 10 relatórios cirúrgicos em PDF. A IA copiará cabeçalho, cores, rótulos das seções, redação e fotos.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold self-start sm:self-auto ${
                arquivosPdfs.length > 0
                  ? darkMode
                    ? 'bg-[#00D296]/20 text-[#00D296]'
                    : 'bg-[#DDF7F0] text-[#0D5C56]'
                  : darkMode
                  ? 'bg-slate-800 text-slate-400'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {arquivosPdfs.length} / 10 PDFs selecionados
            </span>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              if (!dragAtivo) setDragAtivo(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              if (!e.currentTarget.contains(e.relatedTarget)) setDragAtivo(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragAtivo(false);
              const files = e.dataTransfer?.files;
              if (files && files.length > 0) {
                handleSelecionarArquivos({ target: { files } });
              }
            }}
            className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
              dragAtivo
                ? 'border-[#00D296] bg-[#00D296]/10 ring-2 ring-[#00D296]/25'
                : darkMode
                ? 'border-slate-700 bg-[#0A141D]/80 hover:border-[#00D296] hover:bg-slate-800/40'
                : 'border-slate-300 bg-white/80 hover:border-[#00D296] hover:bg-slate-50'
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              multiple
              accept=".pdf,application/pdf"
              onChange={handleSelecionarArquivos}
              className="hidden"
            />
            <div className="w-11 h-11 rounded-2xl bg-[#00D296]/15 text-[#00D296] flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-xs sm:text-sm font-extrabold">
              Clique para selecionar até 10 relatórios cirúrgicos em PDF
            </p>
            <p className={`text-[11px] max-w-md ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Arquivos aceitos: <strong className={darkMode ? 'text-slate-200' : 'text-slate-700'}>.pdf</strong> (máx. 15MB cada).
            </p>
          </div>

          {arquivosPdfs.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {arquivosPdfs.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                      darkMode ? 'bg-[#0A141D] border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="w-4 h-4 text-rose-400 shrink-0" />
                      <span className="font-bold truncate">{file.name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        ({formatarTamanho(file.size)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoverArquivo(idx)}
                      className="p-1 hover:text-rose-400 transition text-slate-400 shrink-0"
                      title="Remover arquivo"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={analisando}
                  onClick={handleAnalisarPdfs}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 bg-[#00D296] text-[#062E2B] hover:bg-[#00ba84] shadow-md shadow-[#00D296]/20 transition disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Analisar e Copiar Meu Padrão Cirúrgico (IA)</span>
                </button>
              </div>
            </div>
          )}

          {analisando && (
            <div
              className={`p-5 rounded-2xl border text-center space-y-2.5 animate-pulse ${
                darkMode ? 'bg-[#0A141D] border-[#00D296]/40' : 'bg-[#00D296]/5 border-[#00D296]/30'
              }`}
            >
              <div className="w-9 h-9 rounded-full border-2 border-[#00D296] border-t-transparent animate-spin mx-auto" />
              <p className="text-xs sm:text-sm font-extrabold text-[#00D296]">
                {etapaAnalise || 'Analisando relatórios cirúrgicos com IA...'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* 3. Estúdio Split: Editor em 4 Abas (Esquerda) + Prévia A4 Sticky (Direita) */}
      {perfilEditando && (
        <div className="space-y-4">
          {isMobileLayout && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setMostrarPreviewMobile((v) => !v)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition ${
                  darkMode
                    ? 'bg-[#00D296]/15 text-[#00D296] border-[#00D296]/30'
                    : 'bg-[#DDF7F0] text-[#0D5C56] border-[#0D5C56]/25'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{mostrarPreviewMobile ? 'Voltar ao Editor' : 'Ver Prévia A4'}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* COLUNA ESQUERDA: Editor em 4 Abas */}
            {!previewExpandido && (!isMobileLayout || !mostrarPreviewMobile) && (
              <div
                className={`lg:col-span-6 rounded-2xl border overflow-hidden ${
                  darkMode ? 'bg-[#0F1C26] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div
                  className={`px-3 pt-2.5 border-b flex items-center gap-1 overflow-x-auto ${
                    darkMode
                      ? 'bg-[#0A141D]/60 border-slate-800'
                      : 'bg-slate-50/80 border-slate-200'
                  }`}
                >
                  {abasEditor.map((aba) => {
                    const Icon = aba.icon;
                    const ativa = abaEditorAtiva === aba.id;
                    return (
                      <button
                        key={aba.id}
                        type="button"
                        onClick={() => setAbaEditorAtiva(aba.id)}
                        className={`px-3 py-2.5 text-xs font-extrabold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                          ativa
                            ? 'border-[#00D296] text-[#0D5C56] dark:text-[#00D296]'
                            : darkMode
                            ? 'border-transparent text-slate-400 hover:text-slate-200'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{aba.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="p-5 space-y-5">
                  {/* ABA 1: IDENTIDADE */}
                  {abaEditorAtiva === 'identidade' && (
                    <div className="space-y-5">
                      {onOpenPerfilMarca && (
                        <div
                          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                            darkMode
                              ? 'bg-[#0A141D] border-slate-800'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold truncate">
                              Logotipo da Clínica & Assinatura Digital
                            </p>
                            <p className={`text-[11px] truncate mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                              Gerencie logo, enquadramento e carimbo no seu perfil.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={onOpenPerfilMarca}
                            className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition ${
                              darkMode
                                ? 'bg-[#0F1C26] border-slate-700 text-[#00D296] hover:border-[#00D296]'
                                : 'bg-white border-slate-200 text-[#0D5C56] hover:border-[#0D5C56]'
                            }`}
                          >
                            <span>Editar marca</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}

                      <div className="space-y-3">
                        <h5 className="text-[11px] font-black uppercase text-[#00D296] tracking-wider flex items-center gap-1.5">
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>Identificação Profissional</span>
                        </h5>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Nome do(a) Cirurgião(ã)
                            </label>
                            <input
                              type="text"
                              value={perfilEditando.nomeDetectado}
                              onChange={(e) =>
                                setPerfilEditando({ ...perfilEditando, nomeDetectado: e.target.value })
                              }
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              CRMV
                            </label>
                            <input
                              type="text"
                              value={perfilEditando.crmvDetectado}
                              onChange={(e) =>
                                setPerfilEditando({ ...perfilEditando, crmvDetectado: e.target.value })
                              }
                              className={inputClass}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Clínica / Hospital
                            </label>
                            <input
                              type="text"
                              value={perfilEditando.clinicaDetectada}
                              onChange={(e) =>
                                setPerfilEditando({ ...perfilEditando, clinicaDetectada: e.target.value })
                              }
                              className={inputClass}
                            />
                          </div>
                        </div>

                        <div className={`flex flex-wrap items-center gap-4 pt-1 text-xs ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={perfilEditando.atualizarUsuarioCrmv}
                              onChange={(e) =>
                                setPerfilEditando({ ...perfilEditando, atualizarUsuarioCrmv: e.target.checked })
                              }
                              className="rounded accent-[#00D296]"
                            />
                            <span>Sincronizar meu CRMV</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={perfilEditando.atualizarUsuarioClinica}
                              onChange={(e) =>
                                setPerfilEditando({ ...perfilEditando, atualizarUsuarioClinica: e.target.checked })
                              }
                              className="rounded accent-[#00D296]"
                            />
                            <span>Sincronizar nome da clínica</span>
                          </label>
                        </div>
                      </div>

                      <div className={`space-y-3 pt-4 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                        <h5 className="text-[11px] font-black uppercase text-[#00D296] tracking-wider">
                          Títulos & Rodapé do Relatório
                        </h5>
                        <div className="space-y-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Título Principal do Relatório
                            </label>
                            <input
                              type="text"
                              value={tv.tituloDocumento ?? 'RELATÓRIO CIRÚRGICO'}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, tituloDocumento: e.target.value }
                                })
                              }
                              placeholder="RELATÓRIO CIRÚRGICO"
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Subtítulo (opcional)
                            </label>
                            <input
                              type="text"
                              value={tv.subtituloDocumento || ''}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, subtituloDocumento: e.target.value }
                                })
                              }
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Rodapé / Contato da Clínica
                            </label>
                            <input
                              type="text"
                              value={tv.rodapeContato || ''}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, rodapeContato: e.target.value }
                                })
                              }
                              placeholder="Ex: Rua Exemplo, 123 • Tel: (31) 99999-9999"
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Aviso Legal / Observação de Rodapé (opcional)
                            </label>
                            <input
                              type="text"
                              value={tv.textoAvisoLegal || ''}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, textoAvisoLegal: e.target.value }
                                })
                              }
                              className={inputClass}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ABA 2: DIAGRAMAÇÃO */}
                  {abaEditorAtiva === 'diagramacao' && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Formato do Cabeçalho
                          </label>
                          <select
                            value={tv.tipoCabecalho || 'logo-esquerda-dados-direita'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, tipoCabecalho: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="logo-esquerda-dados-direita">Logo à esquerda + dados do paciente à direita</option>
                            <option value="logo-centro">Logo centralizado no topo</option>
                            <option value="banner-superior">Banner horizontal colorido</option>
                            <option value="duas-colunas-timbrado">Timbrado corporativo clássico</option>
                            <option value="sem-logo-tipografico">Somente tipográfico (sem logo)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Dados do Paciente
                          </label>
                          <select
                            value={tv.tipoDadosPaciente || 'duas-colunas-limpo'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, tipoDadosPaciente: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="duas-colunas-limpo">Duas colunas limpas (sem grade)</option>
                            <option value="tabela-zebrada">Tabela zebrada com bordas</option>
                            <option value="tabela-borda-simples">Tabela com borda fina</option>
                            <option value="grade-boxes">Cartões individuais</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Estilo dos Títulos de Seção
                          </label>
                          <select
                            value={tv.estiloSecoes || 'negrito-inline'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, estiloSecoes: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="negrito-inline">Negrito inline clássico (SEÇÃO: texto)</option>
                            <option value="barra-lateral">Barra lateral colorida</option>
                            <option value="tarja-colorida">Tarja colorida (badge)</option>
                            <option value="sublinhado">Título caixa alta com linha inferior</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Decoração do Título Principal
                          </label>
                          <select
                            value={tv.decoracaoTitulo || 'nenhuma'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, decoracaoTitulo: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="nenhuma">Negrito limpo (sem linha)</option>
                            <option value="borda-inferior">Sublinhado com linha inferior</option>
                            <option value="caixa-suave">Caixa suave com fundo claro</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Posição da Assinatura
                          </label>
                          <select
                            value={tv.posicaoAssinatura || 'centro'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, posicaoAssinatura: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="centro">Centralizada</option>
                            <option value="direita">Alinhada à Direita</option>
                            <option value="esquerda">Alinhada à Esquerda</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Rótulo para o Tutor
                          </label>
                          <input
                            type="text"
                            value={tv.rotuloResponsavel ?? 'Responsável'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, rotuloResponsavel: e.target.value }
                              })
                            }
                            placeholder="Responsável ou Tutor"
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className={`pt-4 border-t space-y-2.5 ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                        <p className="text-[11px] font-black uppercase text-[#00D296] tracking-wider">
                          Elementos da Assinatura
                        </p>
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={tv.mostrarAssinaturaImagem !== false}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, mostrarAssinaturaImagem: e.target.checked }
                                })
                              }
                              className="rounded border-slate-600 accent-[#00D296]"
                            />
                            <span className={darkMode ? 'text-slate-300' : 'text-slate-700'}>
                              Exibir imagem da assinatura
                            </span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={tv.mostrarAssinaturaTexto !== false}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, mostrarAssinaturaTexto: e.target.checked }
                                })
                              }
                              className="rounded border-slate-600 accent-[#00D296]"
                            />
                            <span className={darkMode ? 'text-slate-300' : 'text-slate-700'}>
                              Exibir nome e CRMV
                            </span>
                          </label>
                        </div>
                      </div>

                      <div className={`pt-4 border-t space-y-3 ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                        <p className="text-[11px] font-black uppercase text-[#00D296] tracking-wider flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5" />
                          <span>Página de Registro Fotográfico</span>
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Título da Página de Fotos
                            </label>
                            <input
                              type="text"
                              value={tv.tituloRegistroFotografico ?? 'REGISTRO FOTOGRÁFICO INTRAOPERATÓRIO'}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, tituloRegistroFotografico: e.target.value }
                                })
                              }
                              placeholder="REGISTRO FOTOGRÁFICO INTRAOPERATÓRIO"
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Legenda Padrão das Fotos
                            </label>
                            <input
                              type="text"
                              value={tv.legendaPadraoFoto || ''}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, legendaPadraoFoto: e.target.value }
                                })
                              }
                              className={inputClass}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ABA 3: CORES & TIPOGRAFIA */}
                  {abaEditorAtiva === 'tipografia' && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">Cor Primária</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={normalizarCorHexPicker(tv.corPrimaria, '#1B365D')}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, corPrimaria: e.target.value }
                                })
                              }
                              className="w-9 h-9 rounded-xl cursor-pointer border-0 bg-transparent p-0 shrink-0"
                            />
                            <input
                              type="text"
                              value={tv.corPrimaria ?? '#1B365D'}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, corPrimaria: e.target.value }
                                })
                              }
                              placeholder="#1B365D"
                              className={`${inputClass} font-mono`}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">Cor Secundária</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={normalizarCorHexPicker(tv.corSecundaria, '#4A777A')}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, corSecundaria: e.target.value }
                                })
                              }
                              className="w-9 h-9 rounded-xl cursor-pointer border-0 bg-transparent p-0 shrink-0"
                            />
                            <input
                              type="text"
                              value={tv.corSecundaria ?? '#4A777A'}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, corSecundaria: e.target.value }
                                })
                              }
                              placeholder="#4A777A"
                              className={`${inputClass} font-mono`}
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">Tipografia</label>
                          <select
                            value={tv.fontFamily || 'Calibri, sans-serif'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, fontFamily: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            {FONTES_DISPONIVEIS.map((f) => (
                              <option key={f} value={f}>{f.split(',')[0]}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Fonte Cabeçalho (Paciente)
                          </label>
                          <select
                            value={tv.fontSizeCabecalho || tv.fontSizeBody || '11pt'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, fontSizeCabecalho: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            {TAMANHOS_FONTE_CORPO.map((sz) => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                            {tv.fontSizeCabecalho && !TAMANHOS_FONTE_CORPO.includes(tv.fontSizeCabecalho) && (
                              <option value={tv.fontSizeCabecalho}>{tv.fontSizeCabecalho} (Extraído)</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Tamanho do Corpo
                          </label>
                          <select
                            value={tv.fontSizeBody || '11pt'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, fontSizeBody: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            {TAMANHOS_FONTE_CORPO.map((sz) => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                            {tv.fontSizeBody && !TAMANHOS_FONTE_CORPO.includes(tv.fontSizeBody) && (
                              <option value={tv.fontSizeBody}>{tv.fontSizeBody} (Extraído)</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Tamanho do Título
                          </label>
                          <select
                            value={tv.fontSizeTitulo || '13.5pt'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, fontSizeTitulo: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            {TAMANHOS_FONTE_TITULO.map((sz) => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                            {tv.fontSizeTitulo && !TAMANHOS_FONTE_TITULO.includes(tv.fontSizeTitulo) && (
                              <option value={tv.fontSizeTitulo}>{tv.fontSizeTitulo} (Extraído)</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Espaço entre Tópicos
                          </label>
                          <select
                            value={tv.paragraphSpacing || '8pt'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, paragraphSpacing: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            {ESPACAMENTOS_TOPICOS.map((sp) => (
                              <option key={sp} value={sp}>{sp}</option>
                            ))}
                            {tv.paragraphSpacing && !ESPACAMENTOS_TOPICOS.includes(tv.paragraphSpacing) && (
                              <option value={tv.paragraphSpacing}>{tv.paragraphSpacing} (Extraído)</option>
                            )}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ABA 4: SEÇÕES & REDAÇÃO CIRÚRGICA */}
                  {abaEditorAtiva === 'redacao' && (
                    <div className="space-y-5">
                      <div className="space-y-3">
                        <h5 className="text-[11px] font-black uppercase text-[#00D296] tracking-wider">
                          Rótulos Personalizados das Seções Cirúrgicas
                        </h5>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {[
                            { key: 'data', label: 'Seção de Data' },
                            { key: 'procedimento', label: 'Seção de Procedimento' },
                            { key: 'diagnostico', label: 'Diagnóstico Pré-Cirúrgico' },
                            { key: 'descricao', label: 'Descrição Técnica' },
                            { key: 'evolucao', label: 'Evolução e Considerações' }
                          ].map((item) => (
                            <div key={item.key}>
                              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                                {item.label}
                              </label>
                              <input
                                type="text"
                                value={tv.rotulosSecoes?.[item.key] ?? ROTULOS_PADRAO[item.key]}
                                onChange={(e) =>
                                  setPerfilEditando({
                                    ...perfilEditando,
                                    templateVisual: {
                                      ...tv,
                                      rotulosSecoes: {
                                        ...(tv.rotulosSecoes || ROTULOS_PADRAO),
                                        [item.key]: e.target.value
                                      }
                                    }
                                  })
                                }
                                placeholder={ROTULOS_PADRAO[item.key]}
                                className={inputClass}
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className={`space-y-3.5 pt-4 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                        <h5 className="text-[11px] font-black uppercase text-[#00D296] tracking-wider">
                          Estilo de Redação Cirúrgica (Diretrizes para a IA)
                        </h5>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Pessoa Verbal Preferida
                            </label>
                            <select
                              value={perfilEditando.estiloRedacao?.pessoaVerbal || 'impessoal / 3ª pessoa'}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  estiloRedacao: { ...perfilEditando.estiloRedacao, pessoaVerbal: e.target.value }
                                })
                              }
                              className={inputClass}
                            >
                              {PESSOAS_VERBAIS_PADRAO.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                              {perfilEditando.estiloRedacao?.pessoaVerbal &&
                                !PESSOAS_VERBAIS_PADRAO.some(
                                  (opt) => opt.value === perfilEditando.estiloRedacao.pessoaVerbal
                                ) && (
                                  <option value={perfilEditando.estiloRedacao.pessoaVerbal}>
                                    {perfilEditando.estiloRedacao.pessoaVerbal} (Extraído)
                                  </option>
                                )}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Detalhamento de Fios & Sutura
                            </label>
                            <input
                              type="text"
                              value={perfilEditando.estiloRedacao?.detalhamentoFios || ''}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  estiloRedacao: { ...perfilEditando.estiloRedacao, detalhamentoFios: e.target.value }
                                })
                              }
                              placeholder="Ex: detalhado por planos anatômicos com calibres"
                              className={inputClass}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Frase Padrão de Antissepsia / Preparo
                          </label>
                          <textarea
                            rows={2}
                            value={perfilEditando.estiloRedacao?.frasePadraoAntissepsia || ''}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                estiloRedacao: { ...perfilEditando.estiloRedacao, frasePadraoAntissepsia: e.target.value }
                              })
                            }
                            placeholder="Ex: Após tricotomia ampla e antissepsia cirúrgica rigorosa com clorexidina..."
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Frase Padrão de Evolução / Encerramento
                          </label>
                          <textarea
                            rows={2}
                            value={perfilEditando.estiloRedacao?.frasePadraoEvolucao || ''}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                estiloRedacao: { ...perfilEditando.estiloRedacao, frasePadraoEvolucao: e.target.value }
                              })
                            }
                            placeholder="Ex: Procedimento transcorreu sem intercorrências, paciente encaminhado à recuperação anestésica..."
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Observações Gerais de Estilo para a IA
                          </label>
                          <textarea
                            rows={2}
                            value={perfilEditando.observacoesEstilo || ''}
                            onChange={(e) =>
                              setPerfilEditando({ ...perfilEditando, observacoesEstilo: e.target.value })
                            }
                            placeholder="Ex: Manter parágrafos objetivos, sempre mencionar envio para histopatológico quando houver nódulo..."
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* COLUNA DIREITA: Prévia A4 Sticky */}
            {(!isMobileLayout || mostrarPreviewMobile) && (
              <div
                className={`${
                  previewExpandido ? 'lg:col-span-12' : 'lg:col-span-6 lg:sticky lg:top-4'
                } rounded-2xl border overflow-hidden flex flex-col ${
                  darkMode ? 'bg-[#0A141D] border-slate-800' : 'bg-slate-100 border-slate-300'
                }`}
                style={{ height: previewExpandido ? '82vh' : '740px' }}
              >
                <div
                  className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${
                    darkMode ? 'bg-[#0F1C26] border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#00D296] shrink-0" />
                    <span className="text-xs font-extrabold truncate">Prévia A4 ao Vivo</span>
                    {gerandoPdfPreview && (
                      <span className="text-[10px] font-bold text-[#00D296] animate-pulse shrink-0">
                        Atualizando...
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isMobileLayout && (
                      <button
                        type="button"
                        onClick={() => setPreviewExpandido((v) => !v)}
                        title={previewExpandido ? 'Voltar ao modo dividido' : 'Ampliar prévia A4'}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                          darkMode
                            ? 'border-slate-700 hover:border-[#00D296] text-slate-300 hover:text-white'
                            : 'border-slate-300 hover:border-[#0D5C56] text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        {previewExpandido ? (
                          <>
                            <Minimize2 className="w-3 h-3" />
                            <span>Voltar ao Editor</span>
                          </>
                        ) : (
                          <>
                            <Maximize2 className="w-3 h-3" />
                            <span>Ampliar</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={gerandoPdfTeste}
                      onClick={handleTestarPdfReal}
                      title="Compilar um PDF de teste real em nova aba"
                      className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#0D5C56] dark:bg-[#00D296] text-white dark:text-[#062E2B] hover:opacity-90 transition inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${gerandoPdfTeste ? 'animate-spin' : ''}`} />
                      <span>{gerandoPdfTeste ? 'Gerando...' : 'Testar PDF ↗'}</span>
                    </button>
                  </div>
                </div>

                <div className={`flex-1 min-h-0 relative ${darkMode ? 'bg-[#111c27]' : 'bg-slate-200/90'}`}>
                  <LiveA4HtmlPreview
                    html={previewHtml}
                    loading={gerandoPdfPreview}
                    error={erroPdfPreview}
                    onRetry={() => gerarPreviewHtmlAoVivo(perfilEditando)}
                    darkMode={darkMode}
                    title="Pré-visualização A4 do Padrão Cirúrgico"
                    emptyMessage="Montando pré-visualização A4 do seu padrão..."
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Barra Flutuante Sticky de Salvamento */}
      {isVisible && perfilEditando && temAlteracoesPendentes && (
        <div
          className={`fixed ${isMobileLayout ? 'bottom-20' : 'bottom-4'} left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl rounded-2xl border px-4 py-3 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0A141D]/95 border-slate-700 text-white backdrop-blur-md`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 animate-pulse" />
            <span className="text-xs font-bold truncate">
              Alterações não salvas no padrão cirúrgico
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 justify-end">
            <button
              type="button"
              disabled={salvando}
              onClick={handleDescartarEdicao}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10 transition disabled:opacity-40"
            >
              Descartar
            </button>
            <button
              type="button"
              disabled={salvando}
              onClick={handleSalvarPerfil}
              className="px-4 py-1.5 rounded-xl bg-[#00D296] hover:bg-[#00ba84] text-[#062E2B] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{salvando ? 'Salvando...' : 'Salvar Padrão'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Modal de Reimportação de Relatórios Cirúrgicos (IA) */}
      <ImportarPadraoPdfModal
        isOpen={modalImportarAberto}
        darkMode={darkMode}
        titulo="Importar Novo Padrão Cirúrgico (IA)"
        subtitulo="Envie de 1 a 10 relatórios cirúrgicos em PDF para extrair visual e estilo de redação."
        textoDropzone="Clique para selecionar até 10 relatórios cirúrgicos em PDF"
        descricaoDropzone="Arquivos aceitos: .pdf (máx. 15MB). A IA extrai cabeçalho, cores, seções, escrita cirúrgica e legendas."
        textoBotaoAnalisar="Analisar e Copiar Padrão (IA)"
        arquivosPdfs={arquivosPdfs}
        analisando={analisando}
        etapaAnalise={etapaAnalise}
        fileInputRef={modalFileInputRef}
        onSelecionarArquivos={handleSelecionarArquivos}
        onRemoverArquivo={handleRemoverArquivo}
        onAnalisar={handleAnalisarPdfs}
        onClose={() => setModalImportarAberto(false)}
        formatarTamanho={formatarTamanho}
      />

      {/* Modal de Confirmação Segura para Restaurar Padrão Oficial */}
      <ConfirmarRestauracaoModal
        isOpen={modalResetAberto}
        darkMode={darkMode}
        titulo="Restaurar Padrão Cirúrgico Oficial?"
        descricao="Seu padrão cirúrgico personalizado será desativado e os próximos relatórios voltarão ao formato oficial Vetaro."
        textoConfirmar="Sim, restaurar padrão"
        carregando={redefinindo}
        onConfirm={handleConfirmarResetarPadrao}
        onClose={() => setModalResetAberto(false)}
      />
    </div>
  );
}
