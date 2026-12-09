import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  User,
  CheckCircle2,
  Wand2,
  Download,
  FileCheck,
  Eye,
  Copy,
  Plus,
  Search,
  Lock,
  FileText,
  Sparkles,
  X,
  Clock,
  Loader2,
  AlertCircle,
  RotateCcw,
  BookOpen,
  SlidersHorizontal,
  AlignLeft,
  Paperclip,
  FilePlus2,
  Camera,
  Building2,
  UploadCloud,
  Image as ImageIcon,
  ArrowLeftToLine
} from 'lucide-react';
import {
  VetaroLogo,
  UltrasoundIcon
} from '../components/icons/VetaroIcons';
import ModeloCirurgicoModal from '../components/modals/ModeloCirurgicoModal';
import ReportPreviewModal from '../components/modals/ReportPreviewModal';
import VoiceDictationButton from '../components/VoiceDictationButton';
import VolanteSelectorBar from '../components/VolanteSelectorBar';
import { api } from '../services/api';

// Limites seguros calibrados para VPS Linux 2 vCPUs / 4 GB RAM
// (Frontend limita 5 abas abertas e no máximo 2 gerações simultâneas; excedentes entram na fila automática)
const MAX_SURGERY_TABS = 5;
const MAX_CONCURRENT_GENERATIONS = 2;
const EXTENSOES_DOC_ACEITAS = ['.docx', '.pages', '.txt', '.m4a', '.mp3', '.wav', '.ogg', '.opus'];

function normalizarTextoBusca(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function createEmptyTab(seq) {
  return {
    id: `cir-tab-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`,
    seq,
    inputMode: 'text', // 'text' | 'file'
    surgeryText: '',
    surgeryDocFile: null,
    rawDocFile: null,
    surgeryPhotos: [],
    rawPhotoFiles: [],
    photosOpen: false,
    volanteOpen: false,
    status: 'idle', // 'idle' | 'queued' | 'generating' | 'done' | 'error'
    errorMessage: '',
    generatedOutput: '',
    downloadLinks: { pdfUrl: '', docxUrl: '' },
    reportPageTab: 'p1',
    reportParaEdicao: null
  };
}

function getTabLabel(tab) {
  const nomeGerado = tab.reportParaEdicao?.paciente?.nome;
  if (nomeGerado && nomeGerado.trim() && nomeGerado.trim().toLowerCase() !== 'paciente') {
    return nomeGerado.trim().slice(0, 22);
  }
  if (tab.surgeryText) {
    const m = tab.surgeryText.match(/(?:paciente|nome)\s*[:\-]\s*([^\n|;,]{2,26})/i);
    if (m && m[1] && m[1].trim()) {
      return m[1].trim().slice(0, 22);
    }
  }
  if (tab.surgeryDocFile?.name) {
    return tab.surgeryDocFile.name.replace(/\.[^.]+$/, '').slice(0, 22);
  }
  return `Laudo #${tab.seq}`;
}

function detectarModeloCompativel(texto, modelos) {
  const q = normalizarTextoBusca(texto);
  if (q.length < 4 || !Array.isArray(modelos) || modelos.length === 0) return null;
  for (const m of modelos) {
    const proc = normalizarTextoBusca(m.procedimento);
    if (proc.length >= 4 && q.includes(proc)) return m;
    const nome = normalizarTextoBusca(m.nome);
    if (nome.length >= 4 && q.includes(nome)) return m;
    if (Array.isArray(m.sinonimos)) {
      for (const s of m.sinonimos) {
        const syn = normalizarTextoBusca(s);
        if (syn.length >= 3 && q.includes(syn)) return m;
      }
    }
  }
  return null;
}

function revokeTabPhotos(tab) {
  if (!tab || !Array.isArray(tab.surgeryPhotos)) return;
  tab.surgeryPhotos.forEach((p) => {
    if (p?.previewUrl && p.previewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(p.previewUrl);
      } catch (_) {}
    }
  });
}

function loadSavedTabs(storageKey) {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.slice(0, MAX_SURGERY_TABS).map((t, idx) => ({
      ...createEmptyTab(t.seq || idx + 1),
      id: t.id || createEmptyTab(idx + 1).id,
      seq: t.seq || idx + 1,
      inputMode: t.inputMode === 'file' ? 'file' : 'text',
      surgeryText: typeof t.surgeryText === 'string' ? t.surgeryText : '',
      status: t.status === 'done' ? 'done' : 'idle',
      generatedOutput: typeof t.generatedOutput === 'string' ? t.generatedOutput : '',
      downloadLinks:
        t.downloadLinks && typeof t.downloadLinks === 'object'
          ? { pdfUrl: t.downloadLinks.pdfUrl || '', docxUrl: t.downloadLinks.docxUrl || '' }
          : { pdfUrl: '', docxUrl: '' },
      reportPageTab: t.reportPageTab === 'p2' ? 'p2' : 'p1',
      reportParaEdicao: t.reportParaEdicao || null
    }));
  } catch (_) {
    return null;
  }
}

export default function SurgeryGenerator({
  darkMode,
  isMobileLayout = false,
  newUiEnabled = false,
  userProfile,
  layoutConfig,
  onOpenProfile,
  onNavigateHome,
  onAddActivity,
  onToast
}) {
  const storageKey = `vetaro_surgery_tabs_${userProfile?.id || 'default'}`;
  const docInputRef = useRef(null);
  const photoInputRef = useRef(null);
  const nextSeqRef = useRef(2);
  const activeGenerationsRef = useRef(0);
  const queueOrderRef = useRef([]);

  const [tabs, setTabs] = useState(() => {
    const restored = loadSavedTabs(storageKey);
    if (restored && restored.length > 0) {
      const maxSeq = restored.reduce((acc, t) => Math.max(acc, t.seq || 1), 1);
      nextSeqRef.current = maxSeq + 1;
      return restored;
    }
    return [createEmptyTab(1)];
  });

  const [activeTabId, setActiveTabId] = useState(() => tabs[0]?.id || '');
  const [previewModalTabId, setPreviewModalTabId] = useState(null);
  const [volanteInfo, setVolanteInfo] = useState({
    clinicaParceiraId: '',
    valorExame: '',
    quemPagou: 'CLINICA'
  });
  const [clinicasVolante, setClinicasVolante] = useState([]);
  const [modelsDrawerOpen, setModelsDrawerOpen] = useState(false);
  const [confirmCloseTabId, setConfirmCloseTabId] = useState(null);
  const [pendingApplyTemplate, setPendingApplyTemplate] = useState(null);
  const [docDragActive, setDocDragActive] = useState(false);
  const [photoDragActive, setPhotoDragActive] = useState(false);
  const [modelos, setModelos] = useState([]);
  const [filtroOrigem, setFiltroOrigem] = useState('todos');
  const [buscaModelo, setBuscaModelo] = useState('');
  const [modalMode, setModalMode] = useState(null);
  const [modeloSelecionado, setModeloSelecionado] = useState(null);

  const tabsRef = useRef(tabs);
  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  // Garante que sempre exista uma aba ativa válida
  useEffect(() => {
    if (!tabs.some((t) => t.id === activeTabId) && tabs.length > 0) {
      setActiveTabId(tabs[0].id);
    }
  }, [tabs, activeTabId]);

  // Fecha o modal de confirmação ou o drawer com tecla Escape (respeitando empilhamento)
  useEffect(() => {
    if (!modelsDrawerOpen && !confirmCloseTabId && !pendingApplyTemplate) return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (pendingApplyTemplate) {
        setPendingApplyTemplate(null);
        return;
      }
      if (confirmCloseTabId) {
        setConfirmCloseTabId(null);
        return;
      }
      if (modelsDrawerOpen && !modalMode) {
        setModelsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modelsDrawerOpen, modalMode, confirmCloseTabId, pendingApplyTemplate]);

  // Persiste rascunhos/resultados textuais das abas em sessionStorage (sobrevive navegação no menu)
  useEffect(() => {
    try {
      const serializable = tabs.map((t) => ({
        id: t.id,
        seq: t.seq,
        inputMode: t.inputMode,
        surgeryText: t.surgeryText,
        status: t.status === 'done' ? 'done' : 'idle',
        generatedOutput: t.generatedOutput,
        downloadLinks: t.downloadLinks,
        reportPageTab: t.reportPageTab,
        reportParaEdicao: t.reportParaEdicao
      }));
      sessionStorage.setItem(storageKey, JSON.stringify(serializable));
    } catch (_) {}
  }, [tabs, storageKey]);

  // Libera ObjectURLs das fotos ao desmontar componente (evita vazamento de RAM no navegador)
  useEffect(() => {
    return () => {
      tabsRef.current.forEach((t) => revokeTabPhotos(t));
    };
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const previewTab = previewModalTabId
    ? tabs.find((t) => t.id === previewModalTabId) || null
    : null;
  const confirmCloseTab = confirmCloseTabId
    ? tabs.find((t) => t.id === confirmCloseTabId) || null
    : null;

  const updateTabById = useCallback((tabId, updater) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId) return t;
        return typeof updater === 'function' ? updater(t) : { ...t, ...updater };
      })
    );
  }, []);

  const podeEmitir =
    userProfile?.podeGerarCirurgia ||
    userProfile?.role === 'admin' ||
    userProfile?.role === 'veterinario';

  // Gerenciamento de Abas
  const handleAddTab = () => {
    if (tabs.length >= MAX_SURGERY_TABS) {
      if (onToast) {
        onToast(
          `Limite seguro de ${MAX_SURGERY_TABS} abas simultâneas atingido. Feche uma aba concluída para abrir outra.`
        );
      }
      return;
    }
    const seq = nextSeqRef.current++;
    const nova = createEmptyTab(seq);
    setTabs((prev) => [...prev, nova]);
    setActiveTabId(nova.id);
  };

  const executeCloseTab = (tabId) => {
    const target = tabs.find((t) => t.id === tabId);
    if (!target) return;

    queueOrderRef.current = queueOrderRef.current.filter((id) => id !== tabId);
    revokeTabPhotos(target);

    if (tabs.length === 1) {
      const seq = nextSeqRef.current++;
      const fresh = createEmptyTab(seq);
      setTabs([fresh]);
      setActiveTabId(fresh.id);
      return;
    }

    const idx = tabs.findIndex((t) => t.id === tabId);
    const restantes = tabs.filter((t) => t.id !== tabId);
    setTabs(restantes);
    if (activeTabId === tabId) {
      const nextActive = restantes[Math.max(0, idx - 1)] || restantes[0];
      setActiveTabId(nextActive.id);
    }
  };

  const handleCloseTab = (e, tabId) => {
    e.stopPropagation();
    const target = tabs.find((t) => t.id === tabId);
    if (!target) return;

    if (target.status === 'generating') {
      if (onToast) onToast('Aguarde a conclusão da geração antes de fechar esta aba.');
      return;
    }

    const temConteudo =
      Boolean(target.surgeryText?.trim()) ||
      Boolean(target.rawDocFile) ||
      target.rawPhotoFiles.length > 0;

    if (temConteudo && target.status !== 'done') {
      setConfirmCloseTabId(tabId);
      return;
    }

    executeCloseTab(tabId);
  };

  const handleResetActiveTab = () => {
    if (!activeTab || activeTab.status === 'generating') return;
    revokeTabPhotos(activeTab);
    updateTabById(activeTab.id, (t) => ({
      ...createEmptyTab(t.seq),
      id: t.id
    }));
    if (onToast) onToast('Aba limpa e pronta para um novo relatório!');
  };

  const aplicarTextoNoEditor = (texto, mensagemToast, fecharDrawer = false, modo = 'replace') => {
    if (!activeTab) return;
    updateTabById(activeTab.id, (t) => ({
      ...t,
      inputMode: 'text',
      surgeryText:
        modo === 'append' && t.surgeryText?.trim()
          ? `${t.surgeryText.trim()}\n\n${texto}`
          : texto
    }));
    if (fecharDrawer) setModelsDrawerOpen(false);
    if (onToast && mensagemToast) onToast(mensagemToast);
  };

  const solicitarAplicarTexto = ({ label, texto, mensagemToast, fecharDrawer = false }) => {
    if (!activeTab) return;
    if (activeTab.surgeryText && activeTab.surgeryText.trim().length > 0) {
      setPendingApplyTemplate({ label, texto, mensagemToast, fecharDrawer });
      return;
    }
    aplicarTextoNoEditor(texto, mensagemToast, fecharDrawer, 'replace');
  };

  const handleInsertTemplate = () => {
    const template = `Paciente: Thor | Espécie: Canina | Sexo: Macho | Idade: 5 anos | Peso: 14 kg
Responsável: Carlos Silva | Data: ${new Date().toLocaleDateString('pt-BR')}
Procedimento: Orquiectomia pré-escrotal eletiva
Diagnóstico pré-cirúrgico: Esterilização eletiva

Descrição da técnica:
Antissepsia rigorosa em 3 ciclos com clorexidina degermante e alcoólica.
Incisão cutânea pré-escrotal longitudinal na rafe mediana.
Exteriorização dos testículos com dissecção romba da fáscia espermática.
Ligadura tripla do cordão espermático e vasos testiculares com fio Nylon 2-0.
Síntese do tecido subcutâneo com fio Poliglecaprone 3-0 em padrão intradérmico.
Síntese cutânea com fio Nylon 3-0 em pontos simples separados.

Recuperação pós-anestésica:
Paciente extubado acordado, parâmetros fisiológicos estáveis, sem hipotermia ou sangramentos.`;

    solicitarAplicarTexto({
      label: 'Modelo de exemplo',
      texto: template,
      mensagemToast: 'Modelo de exemplo inserido nesta aba!',
      fecharDrawer: false
    });
  };

  const handleAplicarModeloNoEditor = (modelo) => {
    if (!modelo || !activeTab) return;
    const textoModelo = `Paciente: [Nome] | Espécie: Canina | Sexo: [M/F] | Idade: [anos] | Peso: [kg]
Responsável: [Tutor] | Data: ${new Date().toLocaleDateString('pt-BR')}
Procedimento: ${modelo.procedimento || modelo.nome}
${modelo.diagnosticoPreCirurgico ? `Diagnóstico pré-cirúrgico: ${modelo.diagnosticoPreCirurgico}\n` : ''}
Descrição da técnica:
${modelo.descricaoProcedimento || ''}

Recuperação pós-anestésica:
${modelo.evolucaoConsideracoes || 'Paciente extubado acordado, parâmetros fisiológicos estáveis, sem intercorrências.'}`;

    solicitarAplicarTexto({
      label: `Modelo "${modelo.nome}"`,
      texto: textoModelo,
      mensagemToast: `Modelo "${modelo.nome}" aplicado na aba ${getTabLabel(activeTab)}!`,
      fecharDrawer: true
    });
  };

  const carregarModelos = async () => {
    try {
      const res = await api.getModelosCirurgicos();
      if (res && Array.isArray(res.modelos)) {
        setModelos(res.modelos);
      }
    } catch (_) {}
  };

  useEffect(() => {
    carregarModelos();
  }, []);

  const handleDocSelected = (fileList) => {
    const f = fileList && fileList[0];
    if (!f || !activeTab) return;
    const nomeLower = String(f.name || '').toLowerCase();
    const extensaoValida = EXTENSOES_DOC_ACEITAS.some((ext) => nomeLower.endsWith(ext));
    const mimeAudioValido = typeof f.type === 'string' && f.type.startsWith('audio/');
    if (!extensaoValida && !mimeAudioValido) {
      if (onToast) {
        onToast(
          `Formato não suportado ("${f.name}"). Envie Word (.docx), Pages (.pages), Texto (.txt) ou Áudio (.m4a, .mp3, .wav, .ogg).`
        );
      }
      if (docInputRef.current) docInputRef.current.value = '';
      return;
    }
    updateTabById(activeTab.id, {
      rawDocFile: f,
      surgeryDocFile: {
        name: f.name,
        size: `${(f.size / 1024).toFixed(1)} KB`
      }
    });
    if (docInputRef.current) docInputRef.current.value = '';
    if (onToast) onToast(`Arquivo anexado na aba "${getTabLabel(activeTab)}"!`);
  };

  const handlePhotosSelected = (fileList) => {
    const incoming = Array.from(fileList || []).filter((f) =>
      (typeof f.type === 'string' && f.type.startsWith('image/')) ||
      /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name || '')
    );
    if (incoming.length === 0 || !activeTab) {
      if (fileList && fileList.length > 0 && onToast) {
        onToast('Envie apenas arquivos de imagem para as fotos intraoperatórias.');
      }
      if (photoInputRef.current) photoInputRef.current.value = '';
      return;
    }
    const remainingSlots = Math.max(0, 5 - activeTab.rawPhotoFiles.length);
    const toAdd = incoming.slice(0, remainingSlots);
    if (toAdd.length === 0) {
      if (onToast) onToast('Limite máximo de 5 fotos intraoperatórias por relatório.');
      if (photoInputRef.current) photoInputRef.current.value = '';
      return;
    }
    const newPhotoObjects = toAdd.map((f, idx) => ({
      name: f.name,
      label: `Foto ${activeTab.surgeryPhotos.length + idx + 1} (${(f.size / 1024).toFixed(0)} KB)`,
      previewUrl: URL.createObjectURL(f)
    }));
    updateTabById(activeTab.id, (t) => ({
      ...t,
      photosOpen: true,
      rawPhotoFiles: [...t.rawPhotoFiles, ...toAdd],
      surgeryPhotos: [...t.surgeryPhotos, ...newPhotoObjects]
    }));
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (onToast) onToast(`${toAdd.length} foto(s) anexada(s) nesta aba!`);
  };

  const handleRemovePhoto = (indexToRemove) => {
    if (!activeTab) return;
    const photo = activeTab.surgeryPhotos[indexToRemove];
    if (photo?.previewUrl && photo.previewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(photo.previewUrl);
      } catch (_) {}
    }
    updateTabById(activeTab.id, (t) => ({
      ...t,
      rawPhotoFiles: t.rawPhotoFiles.filter((_, idx) => idx !== indexToRemove),
      surgeryPhotos: t.surgeryPhotos.filter((_, idx) => idx !== indexToRemove)
    }));
  };

  // Executa a geração de uma aba específica e dispara a próxima da fila automaticamente
  const executeGenerationForTab = useCallback(
    async (tabId) => {
      const currentTab = tabsRef.current.find((t) => t.id === tabId);
      if (!currentTab) return;

      activeGenerationsRef.current += 1;
      updateTabById(tabId, {
        status: 'generating',
        errorMessage: '',
        generatedOutput: '',
        downloadLinks: { pdfUrl: '', docxUrl: '' },
        reportPageTab: 'p1'
      });

      const now = new Date();
      const dateStr = `Gerado em ${String(now.getDate()).padStart(2, '0')}/${String(
        now.getMonth() + 1
      ).padStart(2, '0')}/${now.getFullYear()} às ${String(now.getHours()).padStart(
        2,
        '0'
      )}:${String(now.getMinutes()).padStart(2, '0')}`;

      try {
        const fd = new FormData();
        if (currentTab.rawDocFile) fd.append('documento', currentTab.rawDocFile);
        if (currentTab.surgeryText && currentTab.surgeryText.trim()) {
          fd.append('textoDigitado', currentTab.surgeryText.trim());
        }
        currentTab.rawPhotoFiles.forEach((f) => fd.append('fotos', f));
        if (volanteInfo?.clinicaParceiraId) {
          fd.append('clinicaParceiraId', volanteInfo.clinicaParceiraId);
        }
        if (volanteInfo?.valorExame) fd.append('valorExame', volanteInfo.valorExame);
        if (volanteInfo?.quemPagou) fd.append('quemPagou', volanteInfo.quemPagou);

        const res = await api.gerarCirurgia(fd);
        const pac = res.paciente || {};
        const cir = res.cirurgia || {};
        const textReal =
          `RELATÓRIO CIRÚRGICO OFICIAL — ${(userProfile.clinicName || 'Vetaro').toUpperCase()}\n` +
          `Cirurgiã(o) Responsável: ${userProfile.name} (${userProfile.crmv})\n` +
          `Paciente: ${pac.nome || 'Paciente'} (${pac.especie || 'Canina'}) | Procedimento: ${
            cir.procedimento || 'Procedimento Cirúrgico'
          }\n` +
          `--------------------------------------------------------------------------------\n` +
          `1. DIAGNÓSTICO PRÉ-CIRÚRGICO:\n${cir.diagnosticoPreCirurgico || 'A critério clínico.'}\n\n` +
          `2. DESCRIÇÃO TÉCNICA DO PROCEDIMENTO:\n${
            cir.descricaoProcedimento || 'Procedimento realizado conforme protocolo institucional.'
          }\n\n` +
          `3. EVOLUÇÃO E CONSIDERAÇÕES:\n${
            cir.evolucaoConsideracoes || 'Paciente encaminhado para recuperação.'
          }`;

        const novoRelatorio = {
          id: `cirurg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          dbId: res.relatorioId || null,
          jobId: res.jobId,
          type: 'relatorio',
          title: `Relatório Cirúrgico — ${cir.procedimento || 'Oficial'}`,
          patient: `${pac.nome || 'Paciente'} (${pac.especie || 'Canina'})`,
          tutor: pac.tutor || '',
          date: dateStr,
          status: 'Concluído',
          summary: textReal,
          pdfUrl: res.pdfUrl,
          docxUrl: res.docxUrl,
          paciente: res.paciente,
          cirurgia: res.cirurgia,
          fotos: Array.isArray(res.fotos) ? res.fotos : [],
          legendasFotos: Array.isArray(res.legendasFotos) ? res.legendasFotos : []
        };

        updateTabById(tabId, {
          status: 'done',
          errorMessage: '',
          generatedOutput: textReal,
          downloadLinks: { pdfUrl: res.pdfUrl || '', docxUrl: res.docxUrl || '' },
          reportParaEdicao: novoRelatorio
        });

        if (onAddActivity) onAddActivity(novoRelatorio);
        if (onToast) {
          onToast(`Relatório de ${pac.nome || getTabLabel(currentTab)} concluído!`);
        }
      } catch (err) {
        updateTabById(tabId, {
          status: 'error',
          errorMessage: err.message || 'Erro ao processar cirurgia.'
        });
        if (onToast) onToast(`Erro na aba ${getTabLabel(currentTab)}: ${err.message}`);
      } finally {
        activeGenerationsRef.current = Math.max(0, activeGenerationsRef.current - 1);
        while (
          activeGenerationsRef.current < MAX_CONCURRENT_GENERATIONS &&
          queueOrderRef.current.length > 0
        ) {
          const nextTabId = queueOrderRef.current.shift();
          const stillExists = tabsRef.current.some(
            (t) => t.id === nextTabId && t.status === 'queued'
          );
          if (stillExists) {
            executeGenerationForTab(nextTabId);
            break;
          }
        }
      }
    },
    [updateTabById, userProfile, volanteInfo, onAddActivity, onToast]
  );

  const handleGenerate = async () => {
    if (!activeTab) return;
    if (!podeEmitir) {
      if (onToast) onToast('Sua conta não possui permissão para gerar relatórios cirúrgicos.');
      return;
    }
    if (activeTab.status === 'generating' || activeTab.status === 'queued') {
      return;
    }

    const hasText = Boolean(activeTab.surgeryText && activeTab.surgeryText.trim().length >= 8);
    const hasDoc = Boolean(activeTab.rawDocFile);
    const hasPhotos = activeTab.rawPhotoFiles.length > 0;

    if (!hasText && !hasDoc && !hasPhotos) {
      if (onToast) {
        onToast('Digite as informações da cirurgia ou selecione um arquivo/áudio antes de gerar.');
      }
      if (activeTab.inputMode === 'file' && docInputRef.current) docInputRef.current.click();
      return;
    }

    if (activeGenerationsRef.current >= MAX_CONCURRENT_GENERATIONS) {
      if (!queueOrderRef.current.includes(activeTab.id)) {
        queueOrderRef.current.push(activeTab.id);
      }
      updateTabById(activeTab.id, { status: 'queued', errorMessage: '' });
      if (onToast) {
        onToast(
          `Aba "${getTabLabel(
            activeTab
          )}" adicionada à fila! Ela iniciará automaticamente assim que uma geração atual terminar.`
        );
      }
      return;
    }

    executeGenerationForTab(activeTab.id);
  };

  const handleClonarModelo = async (id) => {
    try {
      const res = await api.clonarModeloCirurgico(id);
      if (onToast) {
        onToast(`Modelo duplicado para seu perfil como "${res.modelo?.nome || 'Meu Modelo'}"!`);
      }
      await carregarModelos();
    } catch (err) {
      if (onToast) onToast('Erro ao duplicar modelo: ' + err.message);
    }
  };

  const handleCopyOutput = async () => {
    if (!activeTab?.generatedOutput) return;
    try {
      await navigator.clipboard.writeText(activeTab.generatedOutput);
      if (onToast) onToast('Texto do relatório copiado!');
    } catch (_) {
      if (onToast) onToast('Não foi possível copiar automaticamente.');
    }
  };

  const modelosFiltrados = useMemo(
    () =>
      modelos.filter((m) => {
        if (filtroOrigem === 'globais' && !m.isGlobal) return false;
        if (filtroOrigem === 'meus' && m.isGlobal) return false;
        const q = normalizarTextoBusca(buscaModelo);
        if (!q) return true;
        const nome = normalizarTextoBusca(m.nome);
        const proc = normalizarTextoBusca(m.procedimento);
        const desc = normalizarTextoBusca(m.descricaoProcedimento);
        const sin = Array.isArray(m.sinonimos) ? normalizarTextoBusca(m.sinonimos.join(' ')) : '';
        return nome.includes(q) || proc.includes(q) || desc.includes(q) || sin.includes(q);
      }),
    [modelos, filtroOrigem, buscaModelo]
  );

  const modeloDetectado = useMemo(
    () => detectarModeloCompativel(activeTab?.surgeryText, modelos),
    [activeTab?.surgeryText, modelos]
  );

  const clinicaVolanteAtual = useMemo(
    () => clinicasVolante.find((c) => c.id === volanteInfo?.clinicaParceiraId) || null,
    [clinicasVolante, volanteInfo?.clinicaParceiraId]
  );

  const generatingCount = tabs.filter((t) => t.status === 'generating').length;
  const queuedCount = tabs.filter((t) => t.status === 'queued').length;
  const isGenerating = activeTab?.status === 'generating';
  const isQueued = activeTab?.status === 'queued';

  const fotosExibicaoPagina2 = useMemo(() => {
    if (!activeTab) return [];
    if (activeTab.surgeryPhotos.length > 0) return activeTab.surgeryPhotos;
    const fotosSalvas = activeTab.reportParaEdicao?.fotos;
    if (!Array.isArray(fotosSalvas) || fotosSalvas.length === 0) return [];
    return fotosSalvas.map((f, idx) => ({
      name: f?.nome || `Foto ${idx + 1}`,
      label: f?.legenda || `Foto ${idx + 1}`,
      previewUrl: f?.url || ''
    }));
  }, [activeTab]);

  const mostrarBarraPolegarMobile = Boolean(
    isMobileLayout &&
      newUiEnabled &&
      (Boolean(activeTab?.surgeryText?.trim()) ||
        Boolean(activeTab?.rawDocFile) ||
        (activeTab?.rawPhotoFiles?.length || 0) > 0) &&
      activeTab?.status !== 'done'
  );

  return (
    <div className="space-y-4">
      {/* Barra superior integrada: Abas Multi-Laudo + Ações de Contexto (Modelos, Padrão, Timbre) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5" role="tablist">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            const label = getTabLabel(tab);
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveTabId(tab.id);
                  }
                }}
                role="tab"
                tabIndex={0}
                aria-selected={isActive}
                className={`group flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition shrink-0 border select-none focus:outline-none focus:ring-2 focus:ring-[#00D296]/40 ${
                  isActive
                    ? darkMode
                      ? 'bg-[#0F1C26] text-white border-[#00D296]/55 shadow-sm'
                      : 'bg-white text-[#0A141D] border-slate-200 shadow-sm'
                    : darkMode
                    ? 'bg-transparent text-slate-400 border-transparent hover:bg-white/5 hover:text-slate-200'
                    : 'bg-transparent text-slate-500 border-transparent hover:bg-slate-200/60 hover:text-slate-800'
                }`}
              >
                {tab.status === 'generating' ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#00D296] animate-spin shrink-0" />
                ) : tab.status === 'queued' ? (
                  <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : tab.status === 'done' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#00A878] dark:text-[#00D296] shrink-0" />
                ) : tab.status === 'error' ? (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                ) : (
                  <FileText
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-[#0D5C56] dark:text-[#00D296]' : 'opacity-60'
                    }`}
                  />
                )}

                <span className="max-w-[125px] truncate">{label}</span>

                {tab.status === 'queued' && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400">
                    Fila
                  </span>
                )}

                <button
                  type="button"
                  onClick={(e) => handleCloseTab(e, tab.id)}
                  disabled={tab.status === 'generating'}
                  title={
                    tab.status === 'generating'
                      ? 'Aguarde a geração terminar para fechar'
                      : 'Fechar aba'
                  }
                  className={`p-0.5 rounded transition ${
                    tab.status === 'generating'
                      ? 'opacity-30 cursor-not-allowed'
                      : 'opacity-45 group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-500'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {/* Nova Aba */}
          <button
            type="button"
            onClick={handleAddTab}
            disabled={tabs.length >= MAX_SURGERY_TABS}
            title={
              tabs.length >= MAX_SURGERY_TABS
                ? `Máximo de ${MAX_SURGERY_TABS} abas simultâneas`
                : 'Abrir nova aba para outro relatório cirúrgico'
            }
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 transition ${
              tabs.length >= MAX_SURGERY_TABS
                ? 'opacity-40 cursor-not-allowed text-slate-400'
                : darkMode
                ? 'text-slate-400 hover:text-[#00D296] hover:bg-white/5'
                : 'text-slate-500 hover:text-[#0D5C56] hover:bg-slate-200/60'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova aba</span>
            <span className="text-[10px] opacity-60">
              ({tabs.length}/{MAX_SURGERY_TABS})
            </span>
          </button>

          {(generatingCount > 0 || queuedCount > 0) && (
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-[#00D296]/15 text-[#0D5C56] dark:text-[#00D296] border border-[#00D296]/30 flex items-center gap-1.5 shrink-0">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>
                {generatingCount} gerando{queuedCount > 0 ? ` • ${queuedCount} na fila` : ''}
              </span>
            </span>
          )}
        </div>

        {/* Ações secundárias discretas (Modelos sob demanda + Padrão + Timbre) */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setModelsDrawerOpen(true)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
              darkMode
                ? 'bg-[#0F1C26] border-slate-700 text-[#00D296] hover:border-[#00D296]'
                : 'bg-white border-slate-200 text-[#0D5C56] hover:border-[#0D5C56] shadow-xs'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Modelos</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                darkMode
                  ? 'bg-[#0D3131] text-[#00D296]'
                  : 'bg-[#DDF7F0] text-[#0D5C56]'
              }`}
            >
              {modelos.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenProfile && onOpenProfile('estilo_cirurgia')}
            title="Configurar padrão de escrita cirúrgica"
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
              darkMode
                ? 'bg-[#0F1C26] border-slate-700 text-slate-300 hover:border-slate-500'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span>Padrão</span>
          </button>

          {userProfile?.crmv && (
            <button
              type="button"
              onClick={() => onOpenProfile && onOpenProfile('perfil')}
              title="Editar dados do timbre e assinatura"
              className={`hidden sm:inline-flex px-3 py-1.5 rounded-xl text-xs font-bold border items-center gap-1.5 transition ${
                darkMode
                  ? 'bg-[#0F1C26] border-slate-700 text-slate-300 hover:border-[#00D296]/50'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-[#0D5C56]/50'
              }`}
            >
              <User className="w-3.5 h-3.5 text-[#00A878] dark:text-[#00D296]" />
              <span>{userProfile.crmv}</span>
            </button>
          )}
        </div>
      </div>

      {/* Inputs ocultos */}
      <input
        ref={docInputRef}
        type="file"
        accept=".docx,.pages,.txt,.m4a,.mp3,.wav,.ogg,.opus"
        className="hidden"
        onChange={(e) => handleDocSelected(e.target.files)}
      />
      <input
        ref={photoInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => handlePhotosSelected(e.target.files)}
      />

      {/* CARD PRINCIPAL CLEAN (COMPOSER UNIFICADO) */}
      <section
        className={`rounded-2xl border transition shadow-sm ${
          darkMode
            ? 'bg-[#0F1C26] border-[#1E3545] text-white'
            : 'bg-white border-slate-200/90 text-[#0A141D]'
        }`}
      >
        {/* Toolbar superior do Composer */}
        <div
          className={`px-4 sm:px-5 pt-3.5 pb-3 border-b flex flex-wrap items-center justify-between gap-2.5 ${
            darkMode ? 'border-slate-800/80' : 'border-slate-100'
          }`}
        >
          {/* Segmented Control (padrão Vetaro Studio em Dark e Light Mode) */}
          <div
            className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
              isMobileLayout ? 'w-full grid grid-cols-2' : ''
            } ${
              darkMode
                ? 'bg-[#0A141D] border-slate-800'
                : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => updateTabById(activeTab.id, { inputMode: 'text' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                activeTab.inputMode === 'text'
                  ? darkMode
                    ? 'bg-[#00D296] text-[#062E2B] shadow-xs'
                    : 'bg-[#0D5C56] text-white shadow-xs'
                  : darkMode
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <AlignLeft className="w-3.5 h-3.5" />
              <span>Texto livre</span>
            </button>
            <button
              type="button"
              onClick={() => updateTabById(activeTab.id, { inputMode: 'file' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                activeTab.inputMode === 'file'
                  ? darkMode
                    ? 'bg-[#00D296] text-[#062E2B] shadow-xs'
                    : 'bg-[#0D5C56] text-white shadow-xs'
                  : darkMode
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Arquivo ou áudio</span>
            </button>
          </div>

          {/* Ações rápidas do editor */}
          <div className="flex items-center gap-2">
            <VoiceDictationButton
              darkMode={darkMode}
              compact
              label="Ditar"
              onTranscript={(chunk) => {
                updateTabById(activeTab.id, (t) => ({
                  ...t,
                  inputMode: 'text',
                  surgeryText: t.surgeryText ? `${t.surgeryText} ${chunk}` : chunk
                }));
              }}
            />
            <button
              type="button"
              onClick={handleInsertTemplate}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                darkMode
                  ? 'bg-[#0D3131]/80 text-[#00D296] hover:bg-[#0D3131]'
                  : 'bg-[#DDF7F0]/75 text-[#0D5C56] hover:bg-[#DDF7F0]'
              }`}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Exemplo</span>
            </button>
            {activeTab.surgeryText && (
              <button
                type="button"
                onClick={() => updateTabById(activeTab.id, { surgeryText: '' })}
                className="px-2 py-1.5 rounded-lg text-xs font-bold text-slate-400 hover:text-rose-500 transition"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        {/* Corpo do Composer */}
        <div className="p-4 sm:p-5">
          {activeTab.inputMode === 'text' ? (
            <div>
              <textarea
                value={activeTab.surgeryText}
                onChange={(e) => updateTabById(activeTab.id, { surgeryText: e.target.value })}
                rows={isMobileLayout ? 6 : 8}
                placeholder={
                  'Cole anotações do WhatsApp, prontuário ou descreva o procedimento livremente...\n\nEx: Thor, canino, macho, 5 anos, 14kg. Tutor: Carlos Silva. Orquiectomia eletiva pré-escrotal, ligadura tripla com nylon 2-0, subcutâneo poliglecaprone 3-0, pele nylon 3-0. Recuperação sem intercorrências.'
                }
                className={`w-full bg-transparent text-xs sm:text-sm leading-relaxed outline-none resize-y min-h-[170px] ${
                  darkMode
                    ? 'text-slate-100 placeholder-slate-500'
                    : 'text-[#0A141D] placeholder-slate-400'
                }`}
              />

              {/* Rodapé inteligente: Detecção de modelo em tempo real + contador */}
              <div
                className={`mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                  darkMode ? 'border-slate-800/80' : 'border-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 min-h-[24px]">
                  {modeloDetectado ? (
                    <button
                      type="button"
                      onClick={() => {
                        setModeloSelecionado(modeloDetectado);
                        setModalMode('view');
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition hover:brightness-95 ${
                        darkMode
                          ? 'bg-[#0D3131] text-[#00D296]'
                          : 'bg-[#DDF7F0] text-[#0D5C56]'
                      }`}
                    >
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>
                        Modelo detectado: <strong>{modeloDetectado.nome}</strong>
                      </span>
                    </button>
                  ) : (
                    <span className="text-slate-400 flex items-center gap-1.5 text-[11px] sm:text-xs">
                      <Sparkles className="w-3.5 h-3.5 text-[#00A878] dark:text-[#00D296] shrink-0" />
                      <span>
                        A IA identifica o procedimento automaticamente entre seus {modelos.length}{' '}
                        modelos.
                      </span>
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                  {activeTab.surgeryText.length} caracteres
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div
                onClick={() => docInputRef.current && docInputRef.current.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!docDragActive) setDocDragActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  if (!e.currentTarget.contains(e.relatedTarget)) setDocDragActive(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDocDragActive(false);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleDocSelected(e.dataTransfer.files);
                  }
                }}
                className={`rounded-xl border-2 border-dashed py-8 px-5 text-center cursor-pointer transition group ${
                  docDragActive
                    ? 'border-[#00D296] bg-[#00D296]/10 ring-2 ring-[#00D296]/25'
                    : darkMode
                    ? 'bg-[#0A141D]/60 border-slate-700 hover:border-[#00D296]'
                    : 'bg-slate-50/70 border-slate-300 hover:border-[#0D5C56]'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center mx-auto mb-3 transition group-hover:scale-105 ${
                    darkMode
                      ? 'bg-[#0D3131] text-[#00D296]'
                      : 'bg-[#DDF7F0] text-[#0D5C56]'
                  }`}
                >
                  <UploadCloud className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold">
                  Arraste ou clique para selecionar o arquivo da cirurgia
                </p>
                <p
                  className={`text-xs mt-1 ${
                    darkMode ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Word (.docx), Pages (.pages), Texto (.txt) ou Áudio gravado (.m4a, .mp3, .wav,
                  .ogg)
                </p>
              </div>

              {activeTab.surgeryDocFile && (
                <div
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs ${
                    darkMode
                      ? 'bg-[#0D3131]/70 border-[#00D296]/40 text-[#00D296]'
                      : 'bg-[#E6FAF4] border-[#00D296]/40 text-[#0D5C56]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold min-w-0">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="truncate">{activeTab.surgeryDocFile.name}</span>
                    <span className="opacity-70 shrink-0">({activeTab.surgeryDocFile.size})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateTabById(activeTab.id, { rawDocFile: null, surgeryDocFile: null })
                    }
                    className="p-1 rounded text-slate-400 hover:text-rose-500 transition"
                    title="Remover arquivo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <input
                type="text"
                value={activeTab.surgeryText}
                onChange={(e) => updateTabById(activeTab.id, { surgeryText: e.target.value })}
                placeholder="Observação complementar opcional (ex: complicação inesperada, fio alternativo)..."
                className={`w-full text-xs px-3.5 py-2.5 rounded-xl border outline-none transition ${
                  darkMode
                    ? 'bg-[#0A141D] border-slate-700 text-slate-200 placeholder-slate-500 focus:border-[#00D296]'
                    : 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400 focus:border-[#0D5C56]'
                }`}
              />
            </div>
          )}

          {/* Alerta de erro desta aba */}
          {activeTab.status === 'error' && activeTab.errorMessage && (
            <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{activeTab.errorMessage}</span>
            </div>
          )}
        </div>

        {/* Barra inferior de Complementos Opcionais (Progressive Disclosure) + CTA Principal */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-t rounded-b-2xl space-y-3 ${
            darkMode
              ? 'bg-[#0B1620] border-slate-800/80'
              : 'bg-slate-50/80 border-slate-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {/* Chip Fotos Intraoperatórias (Pág. 2) */}
              <button
                type="button"
                onClick={() =>
                  updateTabById(activeTab.id, (t) => ({ ...t, photosOpen: !t.photosOpen }))
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
                  activeTab.photosOpen || activeTab.surgeryPhotos.length > 0
                    ? darkMode
                      ? 'bg-[#0D3131]/60 border-[#00D296]/40 text-[#00D296]'
                      : 'bg-[#E6FAF4] border-[#0D5C56]/30 text-[#0D5C56]'
                    : darkMode
                    ? 'bg-[#0F1C26] border-slate-700 text-slate-200 hover:border-[#00D296]'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-[#0D5C56]'
                }`}
              >
                <Camera className="w-3.5 h-3.5 text-[#0D5C56] dark:text-[#00D296]" />
                <span>Fotos intraoperatórias</span>
                {activeTab.surgeryPhotos.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                      darkMode ? 'bg-[#00D296]/20 text-[#00D296]' : 'bg-[#0D5C56] text-white'
                    }`}
                  >
                    {activeTab.surgeryPhotos.length}
                  </span>
                )}
              </button>

              {/* Chip Clínica Volante (aparece quando o usuário possui clínicas cadastradas) */}
              {clinicasVolante.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    updateTabById(activeTab.id, (t) => ({ ...t, volanteOpen: !t.volanteOpen }))
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
                    activeTab.volanteOpen || clinicaVolanteAtual
                      ? darkMode
                        ? 'bg-[#0D3131]/60 border-[#00D296]/40 text-[#00D296]'
                        : 'bg-[#E6FAF4] border-[#0D5C56]/30 text-[#0D5C56]'
                      : darkMode
                      ? 'bg-[#0F1C26] border-slate-700 text-slate-200 hover:border-[#00D296]'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-[#0D5C56]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 opacity-75" />
                  <span className="max-w-[180px] truncate">
                    {clinicaVolanteAtual
                      ? `${clinicaVolanteAtual.nome}${
                          volanteInfo?.valorExame ? ` • R$ ${volanteInfo.valorExame}` : ''
                        }`
                      : 'Clínica volante'}
                  </span>
                </button>
              )}
            </div>

            {/* Botão CTA Principal ancorado à barra de ação (oculto no mobile quando a barra de polegar já está visível) */}
            {!mostrarBarraPolegarMobile && (
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || isQueued || !podeEmitir}
                className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-[0.99] ${
                  !podeEmitir
                    ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                    : isQueued
                    ? 'bg-amber-500/20 text-amber-500 dark:text-amber-300 border border-amber-500/40 cursor-wait'
                    : darkMode
                    ? 'bg-gradient-to-r from-[#00D296] to-[#00B884] text-[#052925] hover:brightness-110'
                    : 'bg-gradient-to-r from-[#0D5C56] to-[#00A878] text-white hover:brightness-110'
                }`}
              >
                {!podeEmitir ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Sem Permissão</span>
                  </>
                ) : isQueued ? (
                  <>
                    <Clock className="w-4 h-4 animate-pulse" />
                    <span>Na fila de processamento...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
                    <span>
                      {isGenerating
                        ? 'Estruturando relatório com IA...'
                        : activeTab.status === 'done'
                        ? 'Regerar Relatório'
                        : 'Gerar Relatório Cirúrgico'}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Painel expansível: Fotos Intraoperatórias (Página 2) */}
          {activeTab.photosOpen && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!photoDragActive) setPhotoDragActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                if (!e.currentTarget.contains(e.relatedTarget)) setPhotoDragActive(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setPhotoDragActive(false);
                if (e.dataTransfer?.files?.length > 0) {
                  handlePhotosSelected(e.dataTransfer.files);
                }
              }}
              className={`pt-2.5 border-t space-y-2.5 rounded-xl transition ${
                photoDragActive
                  ? 'p-2.5 border border-dashed border-[#00D296] bg-[#00D296]/10'
                  : darkMode
                  ? 'border-slate-800'
                  : 'border-slate-200/80'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Arraste imagens aqui ou clique para anexar — gera Página 2 com legendas automáticas (máx. 5 fotos)
                </span>
                <button
                  type="button"
                  onClick={() => photoInputRef.current && photoInputRef.current.click()}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                    darkMode
                      ? 'bg-[#0F1C26] border-slate-700 text-[#00D296] hover:border-[#00D296]'
                      : 'bg-white border-slate-200 text-[#0D5C56] hover:border-[#0D5C56]'
                  }`}
                >
                  + Escolher imagens
                </button>
              </div>

              {activeTab.surgeryPhotos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {activeTab.surgeryPhotos.map((photo, idx) => (
                    <div
                      key={photo.previewUrl || `${photo.name}-${idx}`}
                      className={`flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${
                        darkMode
                          ? 'bg-[#0F1C26] border-slate-700 text-slate-200'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${
                          darkMode
                            ? 'bg-[#0D3131] text-[#00D296]'
                            : 'bg-[#DDF7F0] text-[#0D5C56]'
                        }`}
                      >
                        {photo.previewUrl ? (
                          <img
                            src={photo.previewUrl}
                            alt={photo.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <span className="max-w-[130px] truncate">{photo.name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        className="text-slate-400 hover:text-rose-500 transition"
                        title="Remover foto"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Painel expansível: Modo Volante (montado sempre invisível na 1ª carga para carregar clínicas, visível ao abrir) */}
          <div className={activeTab.volanteOpen ? 'block' : 'hidden'}>
            <VolanteSelectorBar
              tipo="cirurgia"
              darkMode={darkMode}
              value={volanteInfo}
              onChange={setVolanteInfo}
              embedded
              onClinicasLoaded={setClinicasVolante}
            />
          </div>
        </div>
      </section>

      {/* Barra flutuante de polegar no mobile */}
      {mostrarBarraPolegarMobile && (
          <div className="fixed bottom-[76px] left-3 right-3 z-20">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || isQueued || !podeEmitir}
              className={`w-full min-h-[48px] py-3 px-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-2xl transition active:scale-[0.98] ${
                !podeEmitir
                  ? 'bg-slate-700 text-slate-300 cursor-not-allowed'
                  : isQueued
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-gradient-to-r from-[#00D296] to-[#00B884] text-[#052925] ring-2 ring-[#00D296]/35'
              }`}
            >
              <Wand2 className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>
                {isGenerating
                  ? 'Gerando relatório cirúrgico...'
                  : isQueued
                  ? 'Na fila de geração...'
                  : 'Gerar Relatório Cirúrgico'}
              </span>
            </button>
          </div>
        )}

      {/* Resultado Real Gerado pela IA (da aba ativa) */}
      {activeTab.generatedOutput && (
        <section
          className={`p-5 sm:p-6 rounded-2xl border space-y-4 transition shadow-sm ${
            darkMode ? 'bg-[#0F1C26] border-[#00D296]/40' : 'bg-white border-[#00D296]/40'
          }`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-2 pb-3 border-b ${
              darkMode ? 'border-slate-800' : 'border-slate-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {userProfile?.logoUrl ? (
                <img
                  src={userProfile.logoUrl}
                  alt={userProfile.clinicName || 'Logo da Clínica'}
                  className="h-7 max-w-[110px] object-contain rounded bg-white px-1.5 py-0.5"
                />
              ) : (
                <VetaroLogo size={22} dark={darkMode} textSize="text-base" />
              )}
              <span className="text-xs font-extrabold text-[#0D5C56] dark:text-[#00D296]">
                • Relatório Concluído ({getTabLabel(activeTab)})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateTabById(activeTab.id, { reportPageTab: 'p1' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  activeTab.reportPageTab === 'p1'
                    ? darkMode
                      ? 'bg-[#00D296] text-[#052925]'
                      : 'bg-[#0D5C56] text-white'
                    : 'bg-slate-500/10 text-slate-500 dark:text-slate-400'
                }`}
              >
                Página 1: Documento
              </button>
              {fotosExibicaoPagina2.length > 0 && (
                <button
                  type="button"
                  onClick={() => updateTabById(activeTab.id, { reportPageTab: 'p2' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                    activeTab.reportPageTab === 'p2'
                      ? darkMode
                        ? 'bg-[#00D296] text-[#052925]'
                        : 'bg-[#0D5C56] text-white'
                      : 'bg-slate-500/10 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Página 2: Fotos ({fotosExibicaoPagina2.length})
                </button>
              )}
            </div>
          </div>

          {activeTab.reportPageTab === 'p1' ? (
            <pre
              className={`text-xs leading-relaxed whitespace-pre-wrap font-sans p-4 rounded-xl border max-h-[360px] overflow-y-auto ${
                darkMode
                  ? 'bg-[#0A141D] border-slate-800 text-slate-200'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {activeTab.generatedOutput}
            </pre>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {fotosExibicaoPagina2.map((img, i) => (
                <div
                  key={img.previewUrl || `${img.name}-${i}`}
                  className={`p-3 rounded-xl border text-center ${
                    darkMode
                      ? 'bg-[#0A141D] border-slate-800'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="h-24 rounded-lg bg-gradient-to-br from-[#0D3131] to-[#08151E] flex flex-col items-center justify-center text-[#00D296] mb-2 border border-teal-500/20 overflow-hidden">
                    {img.previewUrl ? (
                      <img
                        src={img.previewUrl}
                        alt={img.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <>
                        <UltrasoundIcon className="w-6 h-6 mb-1" />
                        <span className="text-[10px] font-bold">{img.label}</span>
                      </>
                    )}
                  </div>
                  <p className="text-[11px] font-bold truncate">{img.name}</p>
                  <p className="text-[10px] text-slate-400 italic line-clamp-2 mt-0.5">
                    {activeTab.reportParaEdicao?.fotos?.[i]?.legenda ||
                      `Figura ${i + 1} - Registro fotográfico intraoperatório / peça cirúrgica`}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onNavigateHome}
                className="text-xs font-bold text-slate-400 hover:text-[#0D5C56] dark:hover:text-white transition"
              >
                ← Início
              </button>
              <button
                type="button"
                onClick={handleResetActiveTab}
                className="text-xs font-bold text-slate-500 hover:text-[#0D5C56] dark:hover:text-[#00D296] flex items-center gap-1 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Novo nesta aba</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyOutput}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
                  darkMode
                    ? 'border-slate-700 text-slate-200 hover:border-[#00D296]'
                    : 'border-slate-200 text-slate-700 hover:border-[#0D5C56]'
                }`}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar</span>
              </button>

              {activeTab.reportParaEdicao && (
                <button
                  type="button"
                  onClick={() => setPreviewModalTabId(activeTab.id)}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-[#00D296] to-[#00B884] text-[#052925] flex items-center gap-1.5 shadow-sm hover:brightness-110 transition"
                >
                  <Eye className="w-4 h-4" />
                  <span>Pré-Visualizar & Editar</span>
                </button>
              )}

              {activeTab.downloadLinks.docxUrl && (
                <a
                  href={activeTab.downloadLinks.docxUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-xl text-xs font-extrabold border border-[#0D5C56]/30 dark:border-[#00D296]/40 text-[#0D5C56] dark:text-[#00D296] flex items-center gap-1.5"
                >
                  <FileCheck className="w-4 h-4" /> Word (.docx)
                </a>
              )}

              {activeTab.downloadLinks.pdfUrl && (
                <a
                  href={activeTab.downloadLinks.pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl text-xs font-extrabold bg-[#0D5C56] dark:bg-[#00D296] text-white dark:text-[#052925] flex items-center gap-1.5 shadow-sm"
                >
                  <Download className="w-4 h-4" /> Baixar PDF
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SLIDE-OVER DRAWER: BIBLIOTECA DE MODELOS CIRÚRGICOS (SOB DEMANDA) */}
      {modelsDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Modelos Cirúrgicos Padronizados"
          className="fixed inset-0 z-40 flex justify-end"
        >
          <div
            onClick={() => setModelsDrawerOpen(false)}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px] transition-opacity"
          />
          <aside
            className={`relative z-10 h-full w-full max-w-md border-l shadow-2xl flex flex-col ${
              darkMode
                ? 'bg-[#0F1C26] border-slate-800 text-white'
                : 'bg-white border-slate-200 text-[#0A141D]'
            }`}
          >
            <div
              className={`p-5 border-b flex items-start justify-between gap-3 ${
                darkMode ? 'border-slate-800' : 'border-slate-100'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#0D5C56] dark:text-[#00D296]" />
                  <h3 className="text-base font-extrabold">Modelos Cirúrgicos</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      darkMode ? 'bg-[#0D3131] text-[#00D296]' : 'bg-[#DDF7F0] text-[#0D5C56]'
                    }`}
                  >
                    {modelos.length}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Aplique um modelo no editor ou gerencie seus protocolos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModelsDrawerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-500/10 transition"
                aria-label="Fechar painel de modelos"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Busca + Filtros + Ações de criação */}
            <div
              className={`p-4 border-b space-y-3 ${
                darkMode ? 'bg-[#0C1720] border-slate-800' : 'bg-slate-50/60 border-slate-100'
              }`}
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={buscaModelo}
                  onChange={(e) => setBuscaModelo(e.target.value)}
                  placeholder="Buscar por procedimento, sinônimo ou palavra-chave..."
                  className={`w-full pl-9 pr-8 py-2 text-xs rounded-xl border font-semibold outline-none ${
                    darkMode
                      ? 'bg-[#0A141D] border-slate-700 text-white focus:border-[#00D296]'
                      : 'bg-white border-slate-200 text-[#0A141D] focus:border-[#0D5C56]'
                  }`}
                />
                {buscaModelo && (
                  <button
                    type="button"
                    onClick={() => setBuscaModelo('')}
                    aria-label="Limpar busca de modelos"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {[
                    { id: 'todos', label: 'Todos' },
                    { id: 'globais', label: 'Institucionais' },
                    { id: 'meus', label: 'Meus' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFiltroOrigem(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${
                        filtroOrigem === f.id
                          ? darkMode
                            ? 'bg-[#00D296] text-[#052925]'
                            : 'bg-[#0D5C56] text-white'
                          : darkMode
                          ? 'bg-[#0A141D] text-slate-300 border border-slate-800'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {podeEmitir && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setModeloSelecionado(null);
                        setModalMode('import');
                      }}
                      title="Criar modelo a partir de um relatório existente"
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border flex items-center gap-1 transition ${
                        darkMode
                          ? 'border-[#00D296]/40 text-[#00D296] hover:bg-[#00D296]/15'
                          : 'border-[#0D5C56]/30 text-[#0D5C56] hover:bg-[#DDF7F0]/60'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Importar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModeloSelecionado(null);
                        setModalMode('form');
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#0D5C56] dark:bg-[#00D296] text-white dark:text-[#052925] flex items-center gap-1 hover:brightness-110 transition"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Novo</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Lista rolável de modelos */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {modelosFiltrados.length === 0 ? (
                <div
                  className={`py-10 text-center rounded-xl border border-dashed text-xs text-slate-400 ${
                    darkMode ? 'border-slate-800 bg-[#0A141D]/50' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  Nenhum modelo cirúrgico encontrado para este filtro.
                </div>
              ) : (
                modelosFiltrados.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-xl border space-y-2 transition ${
                      darkMode
                        ? 'bg-[#0A141D] border-slate-800 hover:border-[#00D296]/50'
                        : 'bg-slate-50/70 border-slate-200 hover:border-[#0D5C56]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-extrabold leading-snug">{m.nome}</h4>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                          m.isGlobal
                            ? darkMode
                              ? 'bg-[#0D3131] text-[#00D296]'
                              : 'bg-[#DDF7F0] text-[#0D5C56]'
                            : darkMode
                            ? 'bg-purple-500/20 text-purple-300'
                            : 'bg-purple-100 text-purple-700'
                        }`}
                      >
                        {m.isGlobal ? 'Institucional' : 'Meu Modelo'}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {(m.descricaoProcedimento || '').substring(0, 140)}
                      {(m.descricaoProcedimento || '').length > 140 ? '...' : ''}
                    </p>

                    <div
                      className={`flex items-center justify-between pt-2 border-t ${
                        darkMode ? 'border-slate-800' : 'border-slate-200/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleAplicarModeloNoEditor(m)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition ${
                          darkMode
                            ? 'bg-[#0D3131] text-[#00D296] hover:brightness-110'
                            : 'bg-[#DDF7F0] text-[#0D5C56] hover:brightness-95'
                        }`}
                      >
                        <ArrowLeftToLine className="w-3 h-3" />
                        <span>Usar neste laudo</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setModeloSelecionado(m);
                            setModalMode('view');
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-[#0D5C56] dark:hover:text-[#00D296] transition"
                        >
                          Detalhes
                        </button>
                        {podeEmitir && m.isGlobal && (
                          <button
                            type="button"
                            onClick={() => handleClonarModelo(m.id)}
                            className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
                          >
                            Duplicar
                          </button>
                        )}
                        {podeEmitir && (!m.isGlobal || userProfile.role === 'admin') && (
                          <button
                            type="button"
                            onClick={() => {
                              setModeloSelecionado(m);
                              setModalMode('form');
                            }}
                            className="px-2 py-1 rounded-lg text-[11px] font-bold text-amber-500 dark:text-amber-400 hover:bg-amber-500/10 transition"
                          >
                            Editar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Modal in-page de confirmação ao fechar aba com rascunho */}
      {confirmCloseTab && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Descartar rascunho"
          onClick={() => setConfirmCloseTabId(null)}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden ${
              darkMode
                ? 'bg-[#0F1C26] border-slate-700 text-white'
                : 'bg-white border-slate-200 text-[#0A141D]'
            }`}
          >
            <div className="p-5 space-y-2">
              <h3 className="text-sm font-extrabold">Descartar rascunho?</h3>
              <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
                A aba <strong>{getTabLabel(confirmCloseTab)}</strong> possui dados não gerados.
                Deseja fechar mesmo assim?
              </p>
            </div>
            <div
              className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${
                darkMode ? 'bg-[#0B1620] border-slate-800' : 'bg-slate-50 border-slate-100'
              }`}
            >
              <button
                type="button"
                onClick={() => setConfirmCloseTabId(null)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  darkMode
                    ? 'border-slate-700 text-slate-300 hover:bg-white/5'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const idToClose = confirmCloseTab.id;
                  setConfirmCloseTabId(null);
                  executeCloseTab(idToClose);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-rose-600 text-white hover:bg-rose-700 transition"
              >
                Fechar aba
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal in-page de confirmação antes de sobrescrever rascunho ao aplicar modelo/exemplo */}
      {pendingApplyTemplate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Substituir texto atual"
          onClick={() => setPendingApplyTemplate(null)}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              darkMode
                ? 'bg-[#0F1C26] border-slate-700 text-white'
                : 'bg-white border-slate-200 text-[#0A141D]'
            }`}
          >
            <div className="p-5 space-y-2">
              <h3 className="text-sm font-extrabold">Aba já possui anotações</h3>
              <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
                Deseja substituir o texto atual por <strong>{pendingApplyTemplate.label}</strong> ou
                adicionar o modelo abaixo das suas anotações?
              </p>
            </div>
            <div
              className={`px-5 py-3.5 border-t flex flex-wrap items-center justify-end gap-2 ${
                darkMode ? 'bg-[#0B1620] border-slate-800' : 'bg-slate-50 border-slate-100'
              }`}
            >
              <button
                type="button"
                onClick={() => setPendingApplyTemplate(null)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                  darkMode
                    ? 'border-slate-700 text-slate-300 hover:bg-white/5'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = pendingApplyTemplate;
                  setPendingApplyTemplate(null);
                  aplicarTextoNoEditor(p.texto, p.mensagemToast, p.fecharDrawer, 'append');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition ${
                  darkMode
                    ? 'border-[#00D296]/40 bg-[#0D3131] text-[#00D296] hover:brightness-110'
                    : 'border-[#0D5C56]/30 bg-[#DDF7F0] text-[#0D5C56] hover:brightness-95'
                }`}
              >
                Adicionar abaixo
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = pendingApplyTemplate;
                  setPendingApplyTemplate(null);
                  aplicarTextoNoEditor(p.texto, p.mensagemToast, p.fecharDrawer, 'replace');
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-[#0D5C56] dark:bg-[#00D296] text-white dark:text-[#052925] hover:brightness-110 transition"
              >
                Substituir texto
              </button>
            </div>
          </div>
        </div>
      )}

      <ModeloCirurgicoModal
        darkMode={darkMode}
        mode={modalMode}
        modelo={modeloSelecionado}
        canEdit={
          podeEmitir &&
          modeloSelecionado &&
          (!modeloSelecionado.isGlobal || userProfile.role === 'admin')
        }
        onClose={() => setModalMode(null)}
        onSaved={carregarModelos}
        onSwitchToEdit={(mod) => {
          setModeloSelecionado(mod);
          setModalMode('form');
        }}
        onToast={onToast}
      />

      {/* Modal de Pré-Visualização e Edição da Cirurgia (vinculado à aba que o abriu) */}
      {previewTab && previewTab.reportParaEdicao && (
        <ReportPreviewModal
          report={previewTab.reportParaEdicao}
          darkMode={darkMode}
          newUiEnabled={newUiEnabled}
          onClose={() => setPreviewModalTabId(null)}
          onToast={onToast}
          onUpdateReport={(updated) => {
            updateTabById(previewTab.id, {
              reportParaEdicao: updated,
              downloadLinks: { pdfUrl: updated.pdfUrl, docxUrl: updated.docxUrl }
            });
          }}
        />
      )}
    </div>
  );
}
