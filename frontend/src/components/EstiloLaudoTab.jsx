import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles,
  FileText,
  Upload,
  Trash2,
  RotateCcw,
  Layers,
  Type,
  ChevronDown,
  ChevronUp,
  Plus,
  X,
  Stethoscope,
  Building2,
  FileUp,
  Check,
  Eye,
  Layout,
  GripVertical,
  RefreshCw,
  MoreVertical,
  Maximize2,
  Minimize2,
  ArrowUpRight
} from 'lucide-react';
import { api } from '../services/api';
import DicionarioTemplatesPanel from './DicionarioTemplatesPanel';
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

const TAMANHOS_FONTE_LAUDO = [
  '8pt', '8.5pt', '9pt', '9.5pt', '10pt', '10.5pt', '11pt', '11.5pt',
  '12pt', '13pt', '14pt', '15pt', '16pt', '18pt', '20pt', '22pt',
  '24pt', '26pt', '28pt', '30pt'
];

const ESPACAMENTOS_PARAGRAFO = [
  '4pt', '6pt', '8pt', '10pt', '12pt', '14pt', '16pt', '18pt', '20pt', '22pt'
];

const ENTRELINHAS_DISPONIVEIS = ['1.15', '1.2', '1.25', '1.3', '1.35', '1.4', '1.5', '1.6'];

function normalizarCorHexPicker(valor, fallback) {
  return typeof valor === 'string' && /^#[0-9a-fA-F]{6}$/.test(valor.trim())
    ? valor.trim()
    : fallback;
}

export default function EstiloLaudoTab({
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
  const [layoutDb, setLayoutDb] = useState(null);
  const [carregando, setCarregando] = useState(true);

  // Arquivos selecionados para análise IA
  const [arquivosPdfs, setArquivosPdfs] = useState([]);
  const [dragAtivo, setDragAtivo] = useState(false);
  const [analisando, setAnalisando] = useState(false);
  const [etapaAnalise, setEtapaAnalise] = useState('');

  // Input inline para adicionar órgão (substitui window.prompt)
  const [adicionandoOrgao, setAdicionandoOrgao] = useState(false);
  const [novoOrgaoInput, setNovoOrgaoInput] = useState('');

  // Perfil em edição / revisão + snapshot salvo para detectar alterações pendentes
  const [perfilEditando, setPerfilEditando] = useState(null);
  const [perfilSalvoSnapshot, setPerfilSalvoSnapshot] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [redefinindo, setRedefinindo] = useState(false);

  // Navegação do editor (4 abas funcionais) + controle independente de visualização A4
  const [abaEditorAtiva, setAbaEditorAtiva] = useState('identidade'); // 'identidade' | 'diagramacao' | 'tipografia' | 'clinico'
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

  // Drag & Drop de órgãos
  const [draggedOrgaoIdx, setDraggedOrgaoIdx] = useState(null);
  const [dragOverOrgaoIdx, setDragOverOrgaoIdx] = useState(null);

  const montarEstadoEdicao = (perfil, usuarioFallback, layoutFallback) => {
    const tVisual = perfil?.templateVisual || perfil?.layoutDetectado || {};
    return {
      nomeDetectado: perfil?.nomeDetectado || usuarioFallback?.nome || userProfile?.nome || userProfile?.name || '',
      crmvDetectado: perfil?.crmvDetectado || usuarioFallback?.crmv || userProfile?.crmv || '',
      clinicaDetectada: perfil?.clinicaDetectada || usuarioFallback?.nomeClinica || userProfile?.nomeClinica || userProfile?.clinicName || '',
      layoutDetectado: layoutFallback || perfil?.layoutDetectado || {},
      templateVisual: {
        ...tVisual,
        tipoCabecalho: tVisual.tipoCabecalho || 'logo-esquerda-texto-direita',
        tipoDadosPaciente: tVisual.tipoDadosPaciente || 'tabela-zebrada',
        tituloDocumento: tVisual.tituloDocumento || 'RELATÓRIO DE ULTRASSONOGRAFIA ABDOMINAL',
        subtituloDocumento: tVisual.subtituloDocumento || '',
        alinhamentoTitulo: tVisual.alinhamentoTitulo || 'center',
        decoracaoTitulo: tVisual.decoracaoTitulo || 'nenhuma',
        estiloOrgaos: tVisual.estiloOrgaos || 'barra-lateral',
        estiloConclusao: tVisual.estiloConclusao || 'caixa-destaque',
        tituloConclusao: tVisual.tituloConclusao || 'IMPRESSÃO DIAGNÓSTICA',
        posicaoAssinatura: tVisual.posicaoAssinatura || 'direita',
        linhaAssinatura: tVisual.linhaAssinatura !== undefined ? tVisual.linhaAssinatura : true,
        textoAvisoLegal: tVisual.textoAvisoLegal || 'O exame ultrassonográfico é um método complementar e deve ser correlacionado com o quadro clínico.',
        rodapeContato: tVisual.rodapeContato || '',
        corPrimaria: tVisual.corPrimaria || layoutFallback?.cor_primaria || '#1B365D',
        corSecundaria: tVisual.corSecundaria || layoutFallback?.cor_secundaria || '#4A777A',
        corFundoBlocos: tVisual.corFundoBlocos || '#F8FAFC',
        corBordaTabelas: tVisual.corBordaTabelas || '#E2E8F0',
        fontFamily: tVisual.fontFamily || layoutFallback?.font_family || 'Calibri, sans-serif',
        fontSizeBody: tVisual.fontSizeBody || layoutFallback?.font_size_body || '11pt',
        fontSizeCabecalho: tVisual.fontSizeCabecalho || layoutFallback?.font_size_cabecalho || tVisual.visualConfigClonado?.patientHeader?.fontSize || '10pt',
        fontSizeTitulo: tVisual.fontSizeTitulo || layoutFallback?.font_size_titulo || '14pt',
        marginTop: tVisual.marginTop || layoutFallback?.margin_top || '20mm',
        marginBottom: tVisual.marginBottom || layoutFallback?.margin_bottom || '20mm',
        marginLeft: tVisual.marginLeft || layoutFallback?.margin_left || '15mm',
        marginRight: tVisual.marginRight || layoutFallback?.margin_right || '15mm',
        lineHeight: tVisual.lineHeight || layoutFallback?.line_height || '1.4',
        paragraphSpacing: tVisual.paragraphSpacing || layoutFallback?.paragraph_spacing || '8pt',
        paginacaoTexto: tVisual.paginacaoTexto || 'preencher',
        mostrarAssinaturaImagem: tVisual.mostrarAssinaturaImagem !== undefined ? Boolean(tVisual.mostrarAssinaturaImagem) : true,
        mostrarAssinaturaTexto: tVisual.mostrarAssinaturaTexto !== undefined ? Boolean(tVisual.mostrarAssinaturaTexto) : true
      },
      ordemOrgaos: Array.isArray(perfil?.ordemOrgaos) ? [...perfil.ordemOrgaos] : [],
      frasesNormalidade: perfil?.frasesNormalidade || {},
      vocabularioPreferido: perfil?.vocabularioPreferido || {},
      estiloConclusao: perfil?.estiloConclusao || '',
      observacoesEstilo: perfil?.observacoesEstilo || '',
      atualizarUsuarioCrmv: true,
      atualizarUsuarioClinica: true,
      atualizarUsuarioNome: false,
      amostras: perfil?.arquivosAmostras || perfil?.amostras || []
    };
  };

  const carregarPerfil = async () => {
    setCarregando(true);
    try {
      const res = await api.getPerfilLaudo();
      if (res && res.sucesso) {
        setPerfilDb(res.perfil);
        setLayoutDb(res.layout);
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
      console.warn('Erro ao carregar perfil de laudo:', err.message);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarPerfil();
  }, []);

  // Fechar menu overflow ao clicar fora ou pressionar Esc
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

  // Pré-visualização A4 ao vivo em HTML leve (zero Puppeteer)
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
      const html = await api.previewPadraoLaudoHtml({
        nomeDetectado: alvo.nomeDetectado,
        crmvDetectado: alvo.crmvDetectado,
        clinicaDetectada: alvo.clinicaDetectada,
        templateVisual: alvo.templateVisual,
        ordemOrgaos: alvo.ordemOrgaos,
        frasesNormalidade: alvo.frasesNormalidade,
        estiloConclusao: alvo.estiloConclusao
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

  // Compilação PDF binária sob demanda ("Testar PDF")
  const handleTestarPdfReal = async () => {
    if (!perfilEditando || gerandoPdfTeste) return;
    setGerandoPdfTeste(true);
    const novaAba = window.open('about:blank', '_blank', 'noopener,noreferrer');
    try {
      const blob = await api.previewPadraoLaudo({
        nomeDetectado: perfilEditando.nomeDetectado,
        crmvDetectado: perfilEditando.crmvDetectado,
        clinicaDetectada: perfilEditando.clinicaDetectada,
        templateVisual: perfilEditando.templateVisual,
        ordemOrgaos: perfilEditando.ordemOrgaos,
        frasesNormalidade: perfilEditando.frasesNormalidade,
        estiloConclusao: perfilEditando.estiloConclusao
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
    let arquivosIgnorados = 0;

    for (const f of files) {
      const isPdf = f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf';
      if (!isPdf) {
        arquivosIgnorados++;
        continue;
      }
      if (f.size > 15 * 1024 * 1024) {
        if (onToast) onToast(`O arquivo "${f.name}" excede o limite de 15MB.`, 'error');
        continue;
      }
      pdfsValidos.push(f);
    }

    if (arquivosIgnorados > 0 && onToast) {
      onToast(`${arquivosIgnorados} arquivo(s) foram ignorados porque não são PDFs.`, 'warning');
    }

    const totalPossivel = [...arquivosPdfs, ...pdfsValidos];
    if (totalPossivel.length > 10) {
      const excedente = totalPossivel.length - 10;
      setArquivosPdfs(totalPossivel.slice(0, 10));
      if (onToast) onToast(`Limite de 10 PDFs atingido. Os últimos ${excedente} arquivos foram desconsiderados.`, 'warning');
    } else {
      setArquivosPdfs(totalPossivel);
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
    if (modalFileInputRef.current) modalFileInputRef.current.value = '';
  };

  const handleRemoverArquivo = (index) => {
    setArquivosPdfs((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAnalisarPdfs = async () => {
    if (arquivosPdfs.length === 0) {
      if (onToast) onToast('Selecione pelo menos 1 arquivo PDF de laudo seu.', 'warning');
      return;
    }

    setAnalisando(true);
    setEtapaAnalise('Enviando PDFs e iniciando análise visual e clínica com IA...');

    let timer1 = null;
    let timer2 = null;

    try {
      const formData = new FormData();
      arquivosPdfs.forEach((file) => {
        formData.append('pdfs', file);
      });

      timer1 = setTimeout(() => {
        setEtapaAnalise('Identificando geometria, cabeçalho, tabelas de paciente e paleta de cores...');
      }, 3500);

      timer2 = setTimeout(() => {
        setEtapaAnalise('Mapeando ordem dos órgãos, frases de normalidade e estilo da conclusão...');
      }, 7500);

      timersAnaliseRef.current = [timer1, timer2];

      const res = await api.aprenderPadraoLaudo(formData);

      if (res && res.sucesso && res.perfilDetectado) {
        const detectado = res.perfilDetectado;
        const estado = montarEstadoEdicao(detectado, userProfile, detectado.layoutDetectado);
        estado.atualizarUsuarioNome = Boolean(!userProfile?.nome || userProfile?.nome === 'Camila Bastos');
        setPerfilEditando(estado);
        setModalImportarAberto(false);
        setArquivosPdfs([]);

        if (onToast) {
          onToast('Padrão visual e estrutural identificado! Revise os ajustes e clique em Salvar Padrão.', 'success');
        }
      }
    } catch (err) {
      console.error('Erro na análise de padrão:', err);
      if (onToast) onToast(`Falha na identificação do padrão: ${err.message}`, 'error');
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
        ordemOrgaos: perfilEditando.ordemOrgaos,
        frasesNormalidade: perfilEditando.frasesNormalidade,
        vocabularioPreferido: perfilEditando.vocabularioPreferido,
        estiloConclusao: perfilEditando.estiloConclusao,
        observacoesEstilo: perfilEditando.observacoesEstilo,
        atualizarUsuarioCrmv: perfilEditando.atualizarUsuarioCrmv,
        atualizarUsuarioClinica: perfilEditando.atualizarUsuarioClinica,
        atualizarUsuarioNome: perfilEditando.atualizarUsuarioNome,
        amostras: perfilEditando.amostras
      };

      const res = await api.salvarPerfilLaudo(payload);
      if (res && res.sucesso) {
        setPerfilDb(res.perfil);
        setLayoutDb(res.perfil?.layoutDetectado);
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
        if (onToast) {
          onToast('Seu padrão visual e clínico foi salvo! Os novos laudos seguirão este formato.', 'success');
        }
      }
    } catch (err) {
      console.error('Erro ao salvar perfil:', err);
      if (onToast) onToast(`Erro ao salvar padrão: ${err.message}`, 'error');
    } finally {
      setSalvando(false);
    }
  };

  const handleDescartarEdicao = () => {
    if (perfilSalvoSnapshot) {
      try {
        setPerfilEditando(JSON.parse(perfilSalvoSnapshot));
        if (onToast) onToast('Alterações descartadas.', 'info');
        return;
      } catch (_) {}
    }
    setPerfilEditando(null);
  };

  const handleConfirmarResetarPadrao = async () => {
    setRedefinindo(true);
    try {
      await api.resetPerfilLaudo();
      setPreviewHtml('');
      setErroPdfPreview('');
      setPerfilDb(null);
      setPerfilEditando(null);
      setPerfilSalvoSnapshot(null);
      setArquivosPdfs([]);
      setModalResetAberto(false);
      await carregarPerfil();
      if (onToast) onToast('Padrão institucional UPA PET restaurado.', 'info');
    } catch (err) {
      if (onToast) onToast(`Erro ao restaurar: ${err.message}`, 'error');
    } finally {
      setRedefinindo(false);
    }
  };

  const handleCriarManualmente = () => {
    const estado = montarEstadoEdicao({}, userProfile, layoutDb || {});
    setPerfilEditando(estado);
  };

  const moverOrgao = (index, direcao) => {
    if (!perfilEditando || !Array.isArray(perfilEditando.ordemOrgaos)) return;
    const lista = [...perfilEditando.ordemOrgaos];
    const alvo = index + direcao;
    if (alvo < 0 || alvo >= lista.length) return;
    const item = lista.splice(index, 1)[0];
    lista.splice(alvo, 0, item);
    setPerfilEditando((prev) => ({ ...prev, ordemOrgaos: lista }));
  };

  const reordenarOrgao = (origemIdx, destinoIdx) => {
    if (origemIdx === null || destinoIdx === null || origemIdx === destinoIdx) return;
    if (!perfilEditando || !Array.isArray(perfilEditando.ordemOrgaos)) return;
    const lista = [...perfilEditando.ordemOrgaos];
    if (origemIdx < 0 || origemIdx >= lista.length || destinoIdx < 0 || destinoIdx >= lista.length) return;
    const [movido] = lista.splice(origemIdx, 1);
    lista.splice(destinoIdx, 0, movido);
    setPerfilEditando((prev) => ({ ...prev, ordemOrgaos: lista }));
  };

  const removerOrgao = (index) => {
    if (!perfilEditando || !Array.isArray(perfilEditando.ordemOrgaos)) return;
    const lista = perfilEditando.ordemOrgaos.filter((_, i) => i !== index);
    setPerfilEditando((prev) => ({ ...prev, ordemOrgaos: lista }));
  };

  const confirmarAdicionarOrgao = () => {
    const nomeLimpo = novoOrgaoInput.trim().toUpperCase();
    if (!nomeLimpo) return;
    if ((perfilEditando?.ordemOrgaos || []).includes(nomeLimpo)) {
      if (onToast) onToast('Este órgão já está na lista.', 'warning');
      return;
    }
    setPerfilEditando((prev) => ({
      ...prev,
      ordemOrgaos: [...(prev.ordemOrgaos || []), nomeLimpo]
    }));
    setNovoOrgaoInput('');
    setAdicionandoOrgao(false);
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

  const labelClass = `block text-[11px] font-bold mb-1 ${darkMode ? 'text-slate-400' : 'text-slate-600'}`;

  const inputClass = `w-full px-3 py-2 rounded-xl text-xs border font-medium transition focus:outline-none focus:border-[#00D296] ${
    darkMode
      ? 'bg-[#0A141D] border-slate-800 text-slate-100'
      : 'bg-slate-50 border-slate-200 text-slate-800'
  }`;

  const abasEditor = [
    { id: 'identidade', label: 'Identidade', icon: Building2 },
    { id: 'diagramacao', label: 'Diagramação', icon: Layout },
    { id: 'tipografia', label: 'Cores & Fonte', icon: Type },
    { id: 'clinico', label: 'Órgãos & Frases', icon: Layers }
  ];

  const qtdAmostras = perfilDb?.quantidadeAmostras || perfilEditando?.amostras?.length || 0;

  return (
    <div className={`space-y-4 ${isMobileLayout ? 'pb-24' : 'pb-16'}`}>
      {/* 1. Barra de Status & Ações Compacta (substitui banner grande + dropzone fixa quando já existe padrão) */}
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
                Personalizado ativo{qtdAmostras > 0 ? ` · ${qtdAmostras} PDF${qtdAmostras > 1 ? 's' : ''}` : ''}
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
              <span>Padrão Institucional UPA PET</span>
            </span>
          )}
          <p className={`text-xs truncate ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            {temPerfilAtivo
              ? `Ativo para ${perfilDb.nomeDetectado || userProfile?.nome || 'Veterinário(a)'} · ${perfilDb.clinicaDetectada || userProfile?.nomeClinica || 'Clínica'}`
              : 'Envie de 1 a 10 laudos em PDF para a IA clonar seu layout ou personalize manualmente.'}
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
                    <span>Restaurar Padrão UPA PET</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Área de Upload (Exibida diretamente SOMENTE no 1º uso / quando não há padrão ativo salvo) */}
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
                <span>Clonar seu Padrão de Laudo com IA</span>
              </h4>
              <p className={`text-xs mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Envie de 1 a 10 laudos antigos em PDF. A IA extrairá o layout, cabeçalho, cores, ordem dos órgãos e escrita.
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
              {arquivosPdfs.length} / 10 laudos selecionados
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
              Clique para selecionar ou arraste até 10 laudos em PDF aqui
            </p>
            <p className={`text-[11px] max-w-md ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Arquivos suportados: <strong className={darkMode ? 'text-slate-200' : 'text-slate-700'}>.pdf</strong> (máx. 15MB por arquivo).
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
                  <span>Analisar e Reproduzir Meu Formato Visual (IA)</span>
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
                {etapaAnalise || 'Processando laudos com IA Multimodal...'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* 3. Estúdio Split: Editor em Abas (Esquerda) + Prévia A4 Sticky (Direita) */}
      {perfilEditando && (
        <div className="space-y-4">
          {/* Controle de prévia no mobile */}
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
            {/* COLUNA ESQUERDA: Editor Organizado em 4 Abas Reais */}
            {!previewExpandido && (!isMobileLayout || !mostrarPreviewMobile) && (
              <div
                className={`lg:col-span-6 rounded-2xl border overflow-hidden ${
                  darkMode ? 'bg-[#0F1C26] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                {/* Barra de Abas */}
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

                {/* Conteúdo das Abas */}
                <div className="p-5 space-y-5">
                  {/* ABA 1: IDENTIDADE & CABEÇALHO */}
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
                              Gerencie imagem da logo, enquadramento e carimbo no seu perfil.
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
                          <span>Identificação Profissional & Clínica</span>
                        </h5>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Nome do Médico Veterinário
                            </label>
                            <input
                              type="text"
                              value={perfilEditando.nomeDetectado}
                              onChange={(e) =>
                                setPerfilEditando({ ...perfilEditando, nomeDetectado: e.target.value })
                              }
                              placeholder="Ex: Dra. Mariana Costa"
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              CRMV com Estado
                            </label>
                            <input
                              type="text"
                              value={perfilEditando.crmvDetectado}
                              onChange={(e) =>
                                setPerfilEditando({ ...perfilEditando, crmvDetectado: e.target.value })
                              }
                              placeholder="Ex: CRMV/SP: 45678"
                              className={inputClass}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Clínica / Hospital / Serviço Volante
                            </label>
                            <input
                              type="text"
                              value={perfilEditando.clinicaDetectada}
                              onChange={(e) =>
                                setPerfilEditando({ ...perfilEditando, clinicaDetectada: e.target.value })
                              }
                              placeholder="Ex: Centro de Diagnóstico Vet"
                              className={inputClass}
                            />
                          </div>
                        </div>
                      </div>

                      <div className={`space-y-3 pt-4 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                        <h5 className="text-[11px] font-black uppercase text-[#00D296] tracking-wider">
                          Títulos & Rodapé do Documento
                        </h5>
                        <div className="space-y-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Título do Documento (Cabeçalho do Laudo)
                            </label>
                            <input
                              type="text"
                              value={tv.tituloDocumento ?? 'RELATÓRIO DE ULTRASSONOGRAFIA ABDOMINAL'}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, tituloDocumento: e.target.value }
                                })
                              }
                              placeholder="RELATÓRIO DE ULTRASSONOGRAFIA ABDOMINAL"
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Subtítulo Técnico / Metodologia (opcional)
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
                              placeholder="Ex: Exame ultrassonográfico realizado em modo B com transdutor linear..."
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Aviso Legal / Disclaimer do Rodapé
                            </label>
                            <textarea
                              rows={2}
                              value={tv.textoAvisoLegal || ''}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, textoAvisoLegal: e.target.value }
                                })
                              }
                              className={`${inputClass} resize-none`}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">
                              Dados de Contato / Rodapé da Clínica
                            </label>
                            <textarea
                              rows={2}
                              value={tv.rodapeContato || ''}
                              onChange={(e) =>
                                setPerfilEditando({
                                  ...perfilEditando,
                                  templateVisual: { ...tv, rodapeContato: e.target.value }
                                })
                              }
                              placeholder="Ex: Av. Veterinária 1000 • Tel: (11) 99999-9999 • contato@vet.com"
                              className={`${inputClass} resize-none`}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ABA 2: DIAGRAMAÇÃO VISUAL (2 colunas confortáveis — zero texto cortado) */}
                  {abaEditorAtiva === 'diagramacao' && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Formato do Cabeçalho
                          </label>
                          <select
                            value={tv.tipoCabecalho || 'logo-esquerda-texto-direita'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, tipoCabecalho: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="logo-esquerda-texto-direita">Logo à esquerda com dados à direita</option>
                            <option value="logo-centro">Logo e dados centralizados no topo</option>
                            <option value="banner-superior">Banner horizontal sólido no topo</option>
                            <option value="duas-colunas-timbrado">Timbrado corporativo clássico</option>
                            <option value="sem-logo-tipografico">Sem logo (cabeçalho tipográfico)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Formato dos Dados do Paciente
                          </label>
                          <select
                            value={tv.tipoDadosPaciente || 'tabela-zebrada'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, tipoDadosPaciente: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="tabela-zebrada">Tabela formal com bordas e cabeçalhos</option>
                            <option value="tabela-borda-simples">Tabela com bordas finas sutis</option>
                            <option value="grade-boxes">Grade de cartões individuais</option>
                            <option value="duas-colunas-limpo">Duas colunas com rótulos em negrito</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Destaque Visual dos Órgãos
                          </label>
                          <select
                            value={tv.estiloOrgaos || 'barra-lateral'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, estiloOrgaos: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="barra-lateral">Barra vertical na cor primária à esquerda</option>
                            <option value="tarja-colorida">Tarja sólida colorida (badge no órgão)</option>
                            <option value="sublinhado">Título em caixa alta com linha inferior</option>
                            <option value="negrito-inline">Negrito inline clássico (ÓRGÃO: texto)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Destaque da Conclusão / Diagnóstico
                          </label>
                          <select
                            value={tv.estiloConclusao || 'caixa-destaque'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, estiloConclusao: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="caixa-destaque">Caixa de destaque com borda colorida</option>
                            <option value="secao-sublinhada">Seção separada por divisória</option>
                            <option value="texto-simples">Texto simples corrido</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Título da Conclusão
                          </label>
                          <input
                            type="text"
                            value={tv.tituloConclusao ?? 'IMPRESSÃO DIAGNÓSTICA'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, tituloConclusao: e.target.value }
                              })
                            }
                            placeholder="Ex: IMPRESSÃO DIAGNÓSTICA ou CONCLUSÃO"
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Posição da Assinatura
                          </label>
                          <select
                            value={tv.posicaoAssinatura || 'direita'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, posicaoAssinatura: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="direita">Alinhada à Direita</option>
                            <option value="centro">Centralizada no Rodapé</option>
                            <option value="esquerda">Alinhada à Esquerda</option>
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Quebra de Página (Paginação)
                          </label>
                          <select
                            value={tv.paginacaoTexto || 'preencher'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, paginacaoTexto: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            <option value="preencher">Preencher máximo da página</option>
                            <option value="equilibrar">Equilibrar conteúdo entre páginas</option>
                          </select>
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
                    </div>
                  )}

                  {/* ABA 3: CORES, TIPOGRAFIA & MARGENS */}
                  {abaEditorAtiva === 'tipografia' && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Cor Primária (Títulos e Barras)
                          </label>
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
                          <label className={labelClass}>
                            Cor Secundária (Subtítulos/Apoio)
                          </label>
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
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Tipografia (Família da Fonte)
                          </label>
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
                              <option key={f} value={f}>
                                {f.split(',')[0]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-4 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Fonte Cabeçalho
                          </label>
                          <select
                            value={tv.fontSizeCabecalho || '10pt'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, fontSizeCabecalho: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            {TAMANHOS_FONTE_LAUDO.map((sz) => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                            {tv.fontSizeCabecalho && !TAMANHOS_FONTE_LAUDO.includes(tv.fontSizeCabecalho) && (
                              <option value={tv.fontSizeCabecalho}>{tv.fontSizeCabecalho} (Extraído)</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Tamanho Corpo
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
                            {TAMANHOS_FONTE_LAUDO.map((sz) => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                            {tv.fontSizeBody && !TAMANHOS_FONTE_LAUDO.includes(tv.fontSizeBody) && (
                              <option value={tv.fontSizeBody}>{tv.fontSizeBody} (Extraído)</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Tamanho Título
                          </label>
                          <select
                            value={tv.fontSizeTitulo || '14pt'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, fontSizeTitulo: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            {TAMANHOS_FONTE_LAUDO.map((sz) => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                            {tv.fontSizeTitulo && !TAMANHOS_FONTE_LAUDO.includes(tv.fontSizeTitulo) && (
                              <option value={tv.fontSizeTitulo}>{tv.fontSizeTitulo} (Extraído)</option>
                            )}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Espaço entre Categorias (Órgãos)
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
                            {ESPACAMENTOS_PARAGRAFO.map((sp) => (
                              <option key={sp} value={sp}>
                                {sp}
                                {sp === '6pt' ? ' (Compacto)' : sp === '10pt' ? ' (Equilibrado)' : sp === '16pt' ? ' (Amplo)' : ''}
                              </option>
                            ))}
                            {tv.paragraphSpacing && !ESPACAMENTOS_PARAGRAFO.includes(tv.paragraphSpacing) && (
                              <option value={tv.paragraphSpacing}>{tv.paragraphSpacing} (Extraído)</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Espaçamento entre Linhas
                          </label>
                          <select
                            value={tv.lineHeight || '1.35'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, lineHeight: e.target.value }
                              })
                            }
                            className={inputClass}
                          >
                            {ENTRELINHAS_DISPONIVEIS.map((lh) => (
                              <option key={lh} value={lh}>{lh}</option>
                            ))}
                            {tv.lineHeight && !ENTRELINHAS_DISPONIVEIS.includes(String(tv.lineHeight)) && (
                              <option value={tv.lineHeight}>{tv.lineHeight} (Extraído)</option>
                            )}
                          </select>
                        </div>
                      </div>

                      <div className={`grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">Margem Sup.</label>
                          <input
                            type="text"
                            value={tv.marginTop || '20mm'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, marginTop: e.target.value }
                              })
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">Margem Inf.</label>
                          <input
                            type="text"
                            value={tv.marginBottom || '20mm'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, marginBottom: e.target.value }
                              })
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">Margem Esq.</label>
                          <input
                            type="text"
                            value={tv.marginLeft || '15mm'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, marginLeft: e.target.value }
                              })
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">Margem Dir.</label>
                          <input
                            type="text"
                            value={tv.marginRight || '15mm'}
                            onChange={(e) =>
                              setPerfilEditando({
                                ...perfilEditando,
                                templateVisual: { ...tv, marginRight: e.target.value }
                              })
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ABA 4: ESTRUTURA CLÍNICA, ÓRGÃOS & FRASES */}
                  {abaEditorAtiva === 'clinico' && (
                    <div className="space-y-5">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h5 className="text-[11px] font-black uppercase text-[#00D296] tracking-wider flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5" />
                              <span>Sequência dos Órgãos ({perfilEditando.ordemOrgaos?.length || 0})</span>
                            </h5>
                            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                              <GripVertical className="w-3 h-3" />
                              Arraste para ordenar
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAdicionandoOrgao((v) => !v)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                              darkMode
                                ? 'bg-[#00D296]/15 text-[#00D296] hover:bg-[#00D296]/25'
                                : 'bg-[#DDF7F0] text-[#0D5C56] hover:bg-[#c8f2e6]'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar Órgão</span>
                          </button>
                        </div>

                        {adicionandoOrgao && (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus
                              value={novoOrgaoInput}
                              onChange={(e) => setNovoOrgaoInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  confirmarAdicionarOrgao();
                                } else if (e.key === 'Escape') {
                                  setAdicionandoOrgao(false);
                                  setNovoOrgaoInput('');
                                }
                              }}
                              placeholder="Nome do órgão (ex: PRÓSTATA, OLHO, ADRENAL)..."
                              className={inputClass}
                            />
                            <button
                              type="button"
                              onClick={confirmarAdicionarOrgao}
                              disabled={!novoOrgaoInput.trim()}
                              className="px-3 py-2 rounded-xl bg-[#00D296] hover:bg-[#00ba84] text-[#062E2B] text-xs font-extrabold shrink-0 transition disabled:opacity-40"
                            >
                              Incluir
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAdicionandoOrgao(false);
                                setNovoOrgaoInput('');
                              }}
                              aria-label="Cancelar inclusão de órgão"
                              className={`p-2 rounded-xl border shrink-0 transition ${
                                darkMode
                                  ? 'border-slate-700 text-slate-400 hover:text-slate-200'
                                  : 'border-slate-200 text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {perfilEditando.ordemOrgaos?.map((orgao, idx) => {
                            const isDragging = draggedOrgaoIdx === idx;
                            const isDragOver = dragOverOrgaoIdx === idx && draggedOrgaoIdx !== null && draggedOrgaoIdx !== idx;
                            return (
                              <div
                                key={`${orgao}-${idx}`}
                                draggable
                                onDragStart={(e) => {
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
                                    reordenarOrgao(draggedOrgaoIdx, idx);
                                  }
                                  setDraggedOrgaoIdx(null);
                                  setDragOverOrgaoIdx(null);
                                }}
                                onDragEnd={() => {
                                  setDraggedOrgaoIdx(null);
                                  setDragOverOrgaoIdx(null);
                                }}
                                className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-bold cursor-grab active:cursor-grabbing transition-all duration-150 select-none ${
                                  isDragging
                                    ? 'opacity-50 scale-[0.98] border-[#00D296]/50 ring-1 ring-[#00D296]/40'
                                    : isDragOver
                                    ? 'border-[#00D296] ring-2 ring-[#00D296]/30 shadow-md shadow-[#00D296]/10'
                                    : darkMode
                                    ? 'bg-[#0A141D] border-slate-800 hover:border-slate-700'
                                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 truncate">
                                  <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                  <span className="w-5 h-5 rounded-full bg-[#00D296]/20 text-[#00D296] text-[10px] flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <span className="truncate">{orgao}</span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <div
                                    className={`inline-flex items-center rounded-lg border overflow-hidden ${
                                      darkMode
                                        ? 'bg-[#0F1C26] border-slate-700/80'
                                        : 'bg-white border-slate-200'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => moverOrgao(idx, -1)}
                                      title="Subir posição"
                                      className={`p-1 transition ${
                                        idx === 0
                                          ? 'opacity-25 cursor-not-allowed text-slate-500'
                                          : darkMode
                                          ? 'text-slate-300 hover:bg-[#00D296]/15 hover:text-[#00D296]'
                                          : 'text-slate-600 hover:bg-[#00D296]/15 hover:text-[#0D5C56]'
                                      }`}
                                    >
                                      <ChevronUp className="w-3 h-3" />
                                    </button>
                                    <div className={`w-px h-3 ${darkMode ? 'bg-slate-700/80' : 'bg-slate-200'}`} />
                                    <button
                                      type="button"
                                      disabled={idx === perfilEditando.ordemOrgaos.length - 1}
                                      onClick={() => moverOrgao(idx, 1)}
                                      title="Descer posição"
                                      className={`p-1 transition ${
                                        idx === perfilEditando.ordemOrgaos.length - 1
                                          ? 'opacity-25 cursor-not-allowed text-slate-500'
                                          : darkMode
                                          ? 'text-slate-300 hover:bg-[#00D296]/15 hover:text-[#00D296]'
                                          : 'text-slate-600 hover:bg-[#00D296]/15 hover:text-[#0D5C56]'
                                      }`}
                                    >
                                      <ChevronDown className="w-3 h-3" />
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removerOrgao(idx)}
                                    title="Remover órgão"
                                    className="p-1 rounded-lg hover:bg-rose-500/15 hover:text-rose-400 text-slate-400 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {Object.keys(perfilEditando.frasesNormalidade || {}).length > 0 && (
                        <div className={`space-y-3 pt-4 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                          <h5 className="text-[11px] font-black uppercase text-[#00D296] tracking-wider flex items-center gap-1.5">
                            <Type className="w-3.5 h-3.5" />
                            <span>Frases de Normalidade Habitualmente Usadas</span>
                          </h5>
                          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                            {Object.entries(perfilEditando.frasesNormalidade || {}).map(([orgao, frase]) => (
                              <div
                                key={orgao}
                                className={`p-2.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center gap-1.5 ${
                                  darkMode ? 'bg-[#0A141D] border-slate-800' : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <span className="font-extrabold text-[#00D296] shrink-0 sm:w-28">
                                  {orgao}:
                                </span>
                                <input
                                  type="text"
                                  value={frase}
                                  onChange={(e) => {
                                    const novo = { ...perfilEditando.frasesNormalidade, [orgao]: e.target.value };
                                    setPerfilEditando({ ...perfilEditando, frasesNormalidade: novo });
                                  }}
                                  className={`flex-1 px-2 py-1 rounded-lg text-xs border bg-transparent ${
                                    darkMode ? 'border-slate-800 text-slate-200' : 'border-slate-300 text-slate-700'
                                  }`}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <DicionarioTemplatesPanel
                        darkMode={darkMode}
                        ordemOrgaos={perfilEditando.ordemOrgaos || []}
                        onToast={onToast}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* COLUNA DIREITA: Pré-visualização A4 ao Vivo (Sticky no desktop) */}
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
                    title="Pré-visualização A4 do Padrão de Laudo"
                    emptyMessage="Montando pré-visualização A4 do seu padrão..."
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Barra Flutuante Sticky de Salvamento (aparece sempre que há alterações não salvas) */}
      {isVisible && perfilEditando && temAlteracoesPendentes && (
        <div
          className={`fixed ${isMobileLayout ? 'bottom-20' : 'bottom-4'} left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl rounded-2xl border px-4 py-3 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            darkMode
              ? 'bg-[#0C1720]/95 border-slate-700 text-white backdrop-blur-md'
              : 'bg-[#0A141D]/95 border-slate-700 text-white backdrop-blur-md'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 animate-pulse" />
            <span className="text-xs font-bold truncate">
              Alterações não salvas no padrão de ultrassom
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

      {/* Modal de Reimportação de PDFs (IA) */}
      <ImportarPadraoPdfModal
        isOpen={modalImportarAberto}
        darkMode={darkMode}
        titulo="Importar Novo Padrão de Ultrassom (IA)"
        subtitulo="Envie de 1 a 10 laudos em PDF para a IA extrair layout, cores e órgãos."
        textoDropzone="Clique para selecionar ou arraste até 10 laudos em PDF"
        descricaoDropzone="Arquivos suportados: .pdf (máx. 15MB). A IA reconhece logotipo, cabeçalho, margens, cores e órgãos."
        textoBotaoAnalisar="Analisar e Reproduzir Formato (IA)"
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

      {/* Modal de Confirmação Segura para Restaurar Padrão */}
      <ConfirmarRestauracaoModal
        isOpen={modalResetAberto}
        darkMode={darkMode}
        titulo="Restaurar Padrão Institucional UPA PET?"
        descricao="Seu estilo personalizado de laudo de ultrassom será desativado e os próximos documentos voltarão ao layout institucional UPA PET."
        textoConfirmar="Sim, restaurar padrão"
        carregando={redefinindo}
        onConfirm={handleConfirmarResetarPadrao}
        onClose={() => setModalResetAberto(false)}
      />
    </div>
  );
}
