import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  ArrowRight,
  Download,
  FileCheck,
  Lock,
  Eye,
  AlertTriangle,
  ArrowUpRight,
  Zap,
  Plus,
  X,
  Clock,
  Loader2,
  AlertCircle,
  RotateCcw,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  VetaroLogo,
  UltrasoundIcon,
  CloudUploadVetaroIcon
} from '../components/icons/VetaroIcons';
import ReportPreviewModal from '../components/modals/ReportPreviewModal';
import { api } from '../services/api';
import {
  salvarFotosRascunho,
  carregarFotosRascunho,
  limparFotosRascunho,
  salvarAudioRascunho,
  carregarAudioRascunho,
  limparAudioRascunho
} from '../services/offlineDraftDb';
import VolanteSelectorBar from '../components/VolanteSelectorBar';
import UltrasoundImageSelector, { ordenarImagensPorOrgao } from '../components/UltrasoundImageSelector';
import UltrasoundLightboxModal from '../components/modals/UltrasoundLightboxModal';
import AudioRecorderInput from '../components/AudioRecorderInput';
import PreSelectionOnboardingTour, { PRESELECTION_TOUR_STORAGE_KEY } from '../components/PreSelectionOnboardingTour';

// Limites seguros calibrados para VPS Linux 2 vCPUs / 4 GB RAM
// (Ultrassom carrega até 25 capturas Mindray por aba -> 4 abas abertas e até 2 gerações simultâneas; excedentes entram em fila)
const MAX_ULTRASOUND_TABS = 4;
const MAX_CONCURRENT_GENERATIONS = 2;

function createEmptyTab(seq) {
  return {
    id: `us-tab-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`,
    seq,
    mindrayFiles: [],
    rawFiles: [],
    audioFile: null,
    audioMeta: null,
    autoOrganOrder: true,
    isTriaging: false,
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
  if (
    nomeGerado &&
    nomeGerado.trim() &&
    nomeGerado.trim().toLowerCase() !== 'paciente' &&
    nomeGerado.trim().toLowerCase() !== 'não identificado'
  ) {
    return nomeGerado.trim().slice(0, 22);
  }
  if (tab.mindrayFiles.length > 0) {
    const selCount = tab.mindrayFiles.filter((f) => f.selected !== false).length;
    return selCount !== tab.mindrayFiles.length
      ? `Exame #${tab.seq} (${selCount}/${tab.mindrayFiles.length})`
      : `Exame #${tab.seq} (${tab.mindrayFiles.length})`;
  }
  return `Exame #${tab.seq}`;
}

async function comprimirImagemUltrassom(file, maxDim = 1600, quality = 0.88) {
  if (!file || !file.type || !file.type.startsWith('image/')) return file;
  if (file.size <= 650 * 1024) return file;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob || blob.size >= file.size) return resolve(file);
            const safeName = (file.name || 'captura').replace(/\.[^.]+$/, '') + '.jpg';
            resolve(new File([blob], safeName, { type: 'image/jpeg', lastModified: Date.now() }));
          },
          'image/jpeg',
          quality
        );
      } catch (_) {
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

async function gerarMiniaturaTriagem(file, maxDim = 384, quality = 0.78) {
  if (!file || !file.type || !file.type.startsWith('image/')) return file;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob) return resolve(file);
            const safeName = (file.name || 'miniatura').replace(/\.[^.]+$/, '') + '.jpg';
            resolve(new File([blob], safeName, { type: 'image/jpeg', lastModified: Date.now() }));
          },
          'image/jpeg',
          quality
        );
      } catch (_) {
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

function revokeTabFiles(tab) {
  if (!tab || !Array.isArray(tab.mindrayFiles)) return;
  tab.mindrayFiles.forEach((f) => {
    if (f?.previewUrl && f.previewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(f.previewUrl);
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
    return parsed.slice(0, MAX_ULTRASOUND_TABS).map((t, idx) => ({
      ...createEmptyTab(t.seq || idx + 1),
      id: t.id || createEmptyTab(idx + 1).id,
      seq: t.seq || idx + 1,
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

export default function UltrasoundGenerator({
  darkMode,
  isMobileLayout = false,
  newUiEnabled = false,
  preSelectionEnabled = true,
  userProfile,
  layoutConfig,
  setLayoutConfig,
  onOpenProfile,
  onNavigateHome,
  onAddActivity,
  onToast
}) {
  const storageKey = `vetaro_ultrasound_tabs_${userProfile?.id || 'default'}`;
  const fileInputRef = useRef(null);
  const nextSeqRef = useRef(2);
  const activeGenerationsRef = useRef(0);
  const queueOrderRef = useRef([]);

  const [cotaInfo, setCotaInfo] = useState(null);
  const [carregandoCota, setCarregandoCota] = useState(true);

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
  const [lightboxImageId, setLightboxImageId] = useState(null);
  const [editingObsId, setEditingObsId] = useState(null);
  const [tourResetFilterSignal, setTourResetFilterSignal] = useState(0);
  const [activeTourStepId, setActiveTourStepId] = useState(null);
  const [audioTourOpen, setAudioTourOpen] = useState(false);
  const audioTourCheckedRef = useRef(false);
  const savedAudioRef = useRef(new Map());
  const [volanteInfo, setVolanteInfo] = useState({ clinicaParceiraId: '', valorExame: '', quemPagou: 'CLINICA' });
  const [showPreSelectionAfterDone, setShowPreSelectionAfterDone] = useState(false);

  const activeTabIdRef = useRef(activeTabId);
  const resultCardRef = useRef(null);
  useEffect(() => {
    activeTabIdRef.current = activeTabId;
    setShowPreSelectionAfterDone(false);
    setEditingObsId(null);
  }, [activeTabId]);

  const tabsRef = useRef(tabs);
  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    if (!tabs.some((t) => t.id === activeTabId) && tabs.length > 0) {
      setActiveTabId(tabs[0].id);
    }
  }, [tabs, activeTabId]);

  // Persiste abas e laudos gerados em sessionStorage (sobrevive navegação entre telas)
  useEffect(() => {
    try {
      const serializable = tabs.map((t) => ({
        id: t.id,
        seq: t.seq,
        status: t.status === 'done' ? 'done' : 'idle',
        generatedOutput: t.generatedOutput,
        downloadLinks: t.downloadLinks,
        reportPageTab: t.reportPageTab,
        reportParaEdicao: t.reportParaEdicao
      }));
      sessionStorage.setItem(storageKey, JSON.stringify(serializable));
    } catch (_) {}
  }, [tabs, storageKey]);

  // Restaura fotos pendentes salvas em IndexedDB (sobrevive refresh / 4G instável no celular)
  const restoredDraftsRef = useRef(false);
  useEffect(() => {
    if (restoredDraftsRef.current) return;
    restoredDraftsRef.current = true;
    let cancelled = false;
    (async () => {
      const updates = [];
      for (const tab of tabsRef.current) {
        if (tab.status !== 'done') {
          const key = `${storageKey}_${tab.id}`;
          const files = (!tab.rawFiles || tab.rawFiles.length === 0)
            ? await carregarFotosRascunho(key)
            : [];
          const audioDraft = !tab.audioFile ? await carregarAudioRascunho(key) : null;
          if (files.length > 0 || audioDraft) {
            updates.push({ tabId: tab.id, files, audioDraft });
          }
        }
      }
      if (cancelled || updates.length === 0) return;
      setTabs((prev) =>
        prev.map((tab) => {
          const match = updates.find((u) => u.tabId === tab.id);
          if (!match) return tab;
          const nextAudio = (!tab.audioFile && match.audioDraft)
            ? { audioFile: match.audioDraft.file, audioMeta: match.audioDraft.meta || { savedOffline: true } }
            : {};
          if (!match.files || match.files.length === 0 || (tab.rawFiles && tab.rawFiles.length > 0)) {
            return { ...tab, ...nextAudio };
          }
          const mindrayFiles = match.files.map((f, i) => {
            const meta = f._vetaroDraftMeta || {};
            return {
              id: meta.id || `${tab.id}-restored-${i}-${Date.now()}`,
              file: f,
              name: f.name,
              size: f.size,
              sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`,
              measure: meta.measure || '',
              organ: meta.organ || 'Sem identificação',
              sigla: meta.sigla || '',
              quality: meta.quality || 'ok',
              selected: meta.selected !== false,
              observacao: typeof meta.observacao === 'string' ? meta.observacao : '',
              origIndex: typeof meta.origIndex === 'number' ? meta.origIndex : i,
              previewUrl: URL.createObjectURL(f)
            };
          });
          return { ...tab, rawFiles: match.files, mindrayFiles, ...nextAudio };
        })
      );
      if (onToast) onToast('Capturas pendentes restauradas do rascunho offline.');
    })();
    return () => {
      cancelled = true;
    };
  }, [storageKey, onToast]);

  // Sincroniza fotos pendentes no IndexedDB (limpa automaticamente quando o laudo conclui)
  useEffect(() => {
    tabs.forEach((t) => {
      const key = `${storageKey}_${t.id}`;
      if (t.status === 'done' || !t.rawFiles || t.rawFiles.length === 0) {
        limparFotosRascunho(key);
      } else {
        const metaList = (t.mindrayFiles || []).map((m) => ({
          id: m.id,
          organ: m.organ,
          sigla: m.sigla,
          quality: m.quality,
          measure: m.measure,
          selected: m.selected !== false,
          observacao: m.observacao || '',
          origIndex: m.origIndex
        }));
        salvarFotosRascunho(key, t.rawFiles, metaList);
      }
      if (t.status === 'done' || !t.audioFile) {
        if (savedAudioRef.current.has(key)) {
          savedAudioRef.current.delete(key);
          limparAudioRascunho(key);
        } else if (t.status === 'done') {
          limparAudioRascunho(key);
        }
      } else if (savedAudioRef.current.get(key) !== t.audioFile) {
        savedAudioRef.current.set(key, t.audioFile);
        const tabIdAlvo = t.id;
        const arquivoAlvo = t.audioFile;
        salvarAudioRascunho(key, arquivoAlvo, t.audioMeta || {}).then((salvou) => {
          if (!salvou) return;
          setTabs((prev) =>
            prev.map((item) =>
              item.id === tabIdAlvo && item.audioFile === arquivoAlvo && !item.audioMeta?.savedOffline
                ? { ...item, audioMeta: { ...(item.audioMeta || {}), savedOffline: true } }
                : item
            )
          );
        });
      }
    });
  }, [tabs, storageKey]);

  // Libera ObjectURLs das capturas Mindray ao desmontar componente
  useEffect(() => {
    return () => {
      tabsRef.current.forEach((t) => revokeTabFiles(t));
    };
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activeTabReadyForTour = Boolean(
    activeTab &&
      activeTab.status !== 'done' &&
      !activeTab.isTriaging &&
      activeTab.rawFiles &&
      activeTab.rawFiles.length > 0
  );

  // Dispara o onboarding interativo da pré-seleção automaticamente no primeiro uso após a triagem
  useEffect(() => {
    if (audioTourCheckedRef.current) return undefined;
    if (!activeTabReadyForTour) return undefined;
    try {
      if (localStorage.getItem(PRESELECTION_TOUR_STORAGE_KEY)) {
        audioTourCheckedRef.current = true;
        return undefined;
      }
      const timer = setTimeout(() => {
        audioTourCheckedRef.current = true;
        setTourResetFilterSignal((n) => n + 1);
        setEditingObsId(null);
        setAudioTourOpen(true);
      }, 450);
      return () => clearTimeout(timer);
    } catch (_) {
      audioTourCheckedRef.current = true;
      return undefined;
    }
  }, [activeTabReadyForTour]);

  const handleStartPreSelectionTour = useCallback(() => {
    setTourResetFilterSignal((n) => n + 1);
    setEditingObsId(null);
    setAudioTourOpen(true);
  }, []);

  const handleTourOpenLightbox = useCallback((id) => {
    setLightboxImageId(id);
  }, []);

  const handleTourCloseLightbox = useCallback(() => {
    setLightboxImageId(null);
  }, []);

  const handleTourResetFilter = useCallback(() => {
    setTourResetFilterSignal((n) => n + 1);
  }, []);

  const handleTourClose = useCallback(() => {
    setAudioTourOpen(false);
    setActiveTourStepId(null);
  }, []);
  const previewTab = previewModalTabId
    ? tabs.find((t) => t.id === previewModalTabId) || null
    : null;

  const updateTabById = useCallback((tabId, updater) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId) return t;
        return typeof updater === 'function' ? updater(t) : { ...t, ...updater };
      })
    );
  }, []);

  const carregarStatusCota = useCallback(async () => {
    try {
      const res = await api.getStatusCota();
      if (res && res.sucesso) {
        setCotaInfo(res);
      }
    } catch (err) {
      console.warn('Não foi possível obter status da cota:', err);
    } finally {
      setCarregandoCota(false);
    }
  }, []);

  useEffect(() => {
    carregarStatusCota();
  }, [carregarStatusCota]);

  const isCotaIlimitada = Boolean(
    cotaInfo?.admin || cotaInfo?.ilimitado || userProfile?.role === 'admin'
  );

  const isCotaBloqueada =
    cotaInfo?.bloqueado === true && !isCotaIlimitada;

  const podeEmitir =
    userProfile?.podeGerarLaudos ||
    userProfile?.role === 'admin' ||
    userProfile?.role === 'veterinario';

  // Gerenciamento de Abas
  const handleAddTab = () => {
    if (tabs.length >= MAX_ULTRASOUND_TABS) {
      if (onToast) {
        onToast(
          `Limite seguro de ${MAX_ULTRASOUND_TABS} abas simultâneas de ultrassom atingido. Feche uma aba concluída para abrir outra.`
        );
      }
      return;
    }
    const seq = nextSeqRef.current++;
    const nova = createEmptyTab(seq);
    setTabs((prev) => [...prev, nova]);
    setActiveTabId(nova.id);
  };

  const handleCloseTab = (e, tabId) => {
    e.stopPropagation();
    const target = tabs.find((t) => t.id === tabId);
    if (!target) return;

    if (target.status === 'generating') {
      if (onToast) onToast('Aguarde a conclusão da geração antes de fechar esta aba.');
      return;
    }

    if ((target.rawFiles.length > 0 || target.audioFile) && target.status !== 'done') {
      const confirmar = window.confirm(
        `Deseja fechar a aba "${getTabLabel(target)}"? As capturas e o áudio pendentes serão descartados.`
      );
      if (!confirmar) return;
    }

    queueOrderRef.current = queueOrderRef.current.filter((id) => id !== tabId);
    revokeTabFiles(target);
    const closedKey = `${storageKey}_${tabId}`;
    savedAudioRef.current.delete(closedKey);
    limparFotosRascunho(closedKey);
    limparAudioRascunho(closedKey);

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

  const handleResetActiveTab = () => {
    if (!activeTab || activeTab.status === 'generating') return;
    revokeTabFiles(activeTab);
    setShowPreSelectionAfterDone(false);
    setEditingObsId(null);
    updateTabById(activeTab.id, (t) => ({
      ...createEmptyTab(t.seq),
      id: t.id
    }));
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (onToast) onToast('Aba limpa e pronta para um novo exame!');
  };

  const handleFilesSelected = async (fileList, { append = false } = {}) => {
    if (!activeTab) return;
    if (isCotaBloqueada) {
      if (onToast) onToast('Limite de cota mensal atingido. Faça upgrade do plano para enviar novas imagens.');
      return;
    }
    const incomingAll = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith('image/'));
    if (incomingAll.length === 0) return;
    if (fileInputRef.current) fileInputRef.current.value = '';

    const tabId = activeTab.id;
    const baseExisting = append && preSelectionEnabled ? activeTab.mindrayFiles : [];
    const remainingSlots = Math.max(0, 25 - baseExisting.length);
    if (remainingSlots === 0) {
      if (onToast) onToast('Limite de 25 fotos por exame atingido nesta aba.');
      return;
    }

    const novosArquivos = incomingAll.slice(0, remainingSlots);
    if (!append) {
      revokeTabFiles(activeTab);
    }

    const novosItens = novosArquivos.map((f, idx) => ({
      id: `${tabId}-img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file: f,
      name: f.name,
      size: f.size,
      sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`,
      measure: preSelectionEnabled ? '' : `${(f.size / 1024).toFixed(0)} KB`,
      organ: 'Sem identificação',
      sigla: '',
      quality: 'ok',
      selected: true,
      observacao: '',
      origIndex: baseExisting.length + idx,
      previewUrl: URL.createObjectURL(f)
    }));

    const combinados = [...baseExisting, ...novosItens];
    updateTabById(tabId, {
      rawFiles: combinados.map((i) => i.file),
      mindrayFiles: combinados,
      isTriaging: preSelectionEnabled
    });

    if (!preSelectionEnabled) {
      if (onToast) onToast(`${novosArquivos.length} imagem(ns) selecionada(s) na aba "${getTabLabel(activeTab)}"!`);
      return;
    }

    // Triagem leve via miniaturas fixas 384x384 px
    try {
      const miniaturas = await Promise.all(novosArquivos.map((f) => gerarMiniaturaTriagem(f, 384, 0.78)));
      const fd = new FormData();
      miniaturas.forEach((m) => fd.append('miniaturas', m));
      const res = await api.triarImagensUltrassom(fd);
      const itensTriagem = Array.isArray(res?.itens) ? res.itens : [];

      updateTabById(tabId, (tabAtual) => {
        const mapaPorId = new Map();
        novosItens.forEach((item, idx) => {
          const t = itensTriagem[idx];
          if (t) {
            mapaPorId.set(item.id, {
              organ: t.orgao || 'Sem identificação',
              sigla: t.sigla || '',
              quality: t.qualidade || 'ok',
              measure: t.medida || '',
              selected: true
            });
          }
        });

        let atualizados = tabAtual.mindrayFiles.map((img) => {
          const patch = mapaPorId.get(img.id);
          return patch ? { ...img, ...patch } : img;
        });

        if (tabAtual.autoOrganOrder) {
          atualizados = ordenarImagensPorOrgao(atualizados);
        }

        return {
          ...tabAtual,
          isTriaging: false,
          mindrayFiles: atualizados,
          rawFiles: atualizados.map((i) => i.file)
        };
      });

      if (onToast) {
        onToast(
          res?.fallback
            ? `${novosArquivos.length} captura(s) carregada(s). Selecione os órgãos manualmente se necessário.`
            : `${novosArquivos.length} captura(s) organizada(s) por órgão!`
        );
      }
    } catch (err) {
      console.warn('Triagem automática indisponível:', err?.message || err);
      updateTabById(tabId, { isTriaging: false });
      if (onToast) {
        onToast(`${novosArquivos.length} captura(s) carregada(s) para seleção manual.`);
      }
    }
  };

  const handleRetriageTab = useCallback(async () => {
    if (!activeTab || activeTab.isTriaging || activeTab.mindrayFiles.length === 0) return;
    const tabId = activeTab.id;
    const itens = activeTab.mindrayFiles.filter((img) => img.file);
    if (itens.length === 0) return;

    updateTabById(tabId, { isTriaging: true });
    try {
      const miniaturas = await Promise.all(itens.map((img) => gerarMiniaturaTriagem(img.file, 384, 0.78)));
      const fd = new FormData();
      miniaturas.forEach((m) => fd.append('miniaturas', m));
      const res = await api.triarImagensUltrassom(fd);
      const itensTriagem = Array.isArray(res?.itens) ? res.itens : [];

      updateTabById(tabId, (tabAtual) => {
        const mapaPorId = new Map();
        itens.forEach((item, idx) => {
          const t = itensTriagem[idx];
          if (t) {
            mapaPorId.set(item.id, {
              organ: t.orgao || 'Sem identificação',
              sigla: t.sigla || '',
              quality: t.qualidade || 'ok',
              measure: t.medida || '',
              selected: item.selected
            });
          }
        });
        let atualizados = tabAtual.mindrayFiles.map((img) => {
          const patch = mapaPorId.get(img.id);
          return patch ? { ...img, ...patch } : img;
        });
        if (tabAtual.autoOrganOrder) atualizados = ordenarImagensPorOrgao(atualizados);
        return {
          ...tabAtual,
          isTriaging: false,
          mindrayFiles: atualizados,
          rawFiles: atualizados.map((i) => i.file)
        };
      });
      if (onToast) onToast('Órgãos identificados e ordenados!');
    } catch (err) {
      console.warn('Erro ao reclassificar órgãos:', err?.message || err);
      updateTabById(tabId, { isTriaging: false });
      if (onToast) onToast('Não foi possível identificar automaticamente agora.');
    }
  }, [activeTab, updateTabById, onToast]);

  const handleToggleImageSelected = useCallback((imgId) => {
    if (!activeTab) return;
    updateTabById(activeTab.id, (t) => {
      const lista = t.mindrayFiles.map((img) =>
        img.id === imgId ? { ...img, selected: !img.selected } : img
      );
      return { ...t, mindrayFiles: lista, rawFiles: lista.map((i) => i.file) };
    });
  }, [activeTab, updateTabById]);

  const handleToggleOrganOrder = useCallback(() => {
    if (!activeTab) return;
    updateTabById(activeTab.id, (t) => {
      const nextAuto = !t.autoOrganOrder;
      const lista = nextAuto ? ordenarImagensPorOrgao(t.mindrayFiles) : t.mindrayFiles;
      return {
        ...t,
        autoOrganOrder: nextAuto,
        mindrayFiles: lista,
        rawFiles: lista.map((i) => i.file)
      };
    });
  }, [activeTab, updateTabById]);

  const handleChangeImageOrgan = useCallback((imgId, newOrgan) => {
    if (!activeTab) return;
    const SIGLA_POR_ORGAO = {
      'Fígado': 'FIG',
      'Vesícula Biliar': 'VB',
      'Baço': 'BACO',
      'Rim Esquerdo': 'RE',
      'Rim Direito': 'RD',
      'Bexiga': 'BEX',
      'Estômago': 'EST',
      'Alças Intestinais': 'ALÇAS',
      'Adrenal Esquerda': 'AE',
      'Adrenal Direita': 'AD',
      'Pâncreas': 'PANC',
      'Próstata / Útero': 'PROST/UT',
      'Sem identificação': ''
    };
    const novaSigla = Object.prototype.hasOwnProperty.call(SIGLA_POR_ORGAO, newOrgan)
      ? SIGLA_POR_ORGAO[newOrgan]
      : '';
    updateTabById(activeTab.id, (t) => {
      let lista = t.mindrayFiles.map((img) =>
        img.id === imgId ? { ...img, organ: newOrgan, sigla: novaSigla } : img
      );
      if (t.autoOrganOrder) lista = ordenarImagensPorOrgao(lista);
      return { ...t, mindrayFiles: lista, rawFiles: lista.map((i) => i.file) };
    });
  }, [activeTab, updateTabById]);

  const handleChangeImageObservation = useCallback((imgId, novaObservacao) => {
    if (!activeTab) return;
    const textoLimitado = String(novaObservacao || '').slice(0, 500);
    updateTabById(activeTab.id, (t) => {
      const lista = t.mindrayFiles.map((img) =>
        img.id === imgId ? { ...img, observacao: textoLimitado } : img
      );
      return { ...t, mindrayFiles: lista, rawFiles: lista.map((i) => i.file) };
    });
  }, [activeTab, updateTabById]);

  const handleMoveImage = useCallback((imgId, delta) => {
    if (!activeTab) return;
    updateTabById(activeTab.id, (t) => {
      const idx = t.mindrayFiles.findIndex((i) => i.id === imgId);
      if (idx < 0) return t;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= t.mindrayFiles.length) return t;
      const lista = [...t.mindrayFiles];
      const [moved] = lista.splice(idx, 1);
      lista.splice(targetIdx, 0, moved);
      return {
        ...t,
        autoOrganOrder: false,
        mindrayFiles: lista,
        rawFiles: lista.map((i) => i.file)
      };
    });
  }, [activeTab, updateTabById]);

  const handleReorderDrag = useCallback((fromId, toId) => {
    if (!activeTab || fromId === toId) return;
    updateTabById(activeTab.id, (t) => {
      const fromIdx = t.mindrayFiles.findIndex((i) => i.id === fromId);
      const toIdx = t.mindrayFiles.findIndex((i) => i.id === toId);
      if (fromIdx < 0 || toIdx < 0) return t;
      const lista = [...t.mindrayFiles];
      const [moved] = lista.splice(fromIdx, 1);
      lista.splice(toIdx, 0, moved);
      return {
        ...t,
        autoOrganOrder: false,
        mindrayFiles: lista,
        rawFiles: lista.map((i) => i.file)
      };
    });
  }, [activeTab, updateTabById]);

  const handleSmartClean = useCallback(() => {
    if (!activeTab) return;
    updateTabById(activeTab.id, (t) => {
      const lista = t.mindrayFiles.map((img) =>
        img.quality === 'borrada' || img.quality === 'duplicada'
          ? { ...img, selected: false }
          : img
      );
      return { ...t, mindrayFiles: lista, rawFiles: lista.map((i) => i.file) };
    });
    if (onToast) onToast('Capturas borradas ou duplicadas removidas da seleção.');
  }, [activeTab, updateTabById, onToast]);

  const handleToggleSelectAll = useCallback(() => {
    if (!activeTab) return;
    updateTabById(activeTab.id, (t) => {
      const allSel = t.mindrayFiles.every((i) => i.selected !== false);
      const lista = t.mindrayFiles.map((img) => ({ ...img, selected: !allSel }));
      return { ...t, mindrayFiles: lista, rawFiles: lista.map((i) => i.file) };
    });
  }, [activeTab, updateTabById]);

  const executeGenerationForTab = useCallback(async (tabId) => {
    const currentTab = tabsRef.current.find((t) => t.id === tabId);
    if (!currentTab) return;

    activeGenerationsRef.current += 1;
    updateTabById(tabId, {
      status: 'generating',
      progressStage: '1/3 Comprimindo capturas...',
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
      const itensSelecionados = preSelectionEnabled
        ? currentTab.mindrayFiles.filter((img) => img.selected !== false && img.file)
        : [];
      const arquivosParaEnvio = preSelectionEnabled
        ? itensSelecionados.map((img) => img.file)
        : currentTab.rawFiles;
      const arquivosOtimizados = await Promise.all(
        arquivosParaEnvio.map((f) => comprimirImagemUltrassom(f))
      );
      arquivosOtimizados.forEach((f) => fd.append('imagens', f));
      if (preSelectionEnabled && itensSelecionados.length > 0) {
        const observacoesPayload = itensSelecionados
          .map((img, idx) => ({
            index: idx,
            orgao: img.organ || 'Sem identificação',
            sigla: img.sigla || '',
            observacao: String(img.observacao || '').trim().slice(0, 500)
          }))
          .filter((item) => item.observacao.length > 0);
        if (observacoesPayload.length > 0) {
          fd.append('observacoesImagens', JSON.stringify(observacoesPayload));
        }
      }
      if (currentTab.audioFile) {
        fd.append('audio', currentTab.audioFile);
      }
      if (volanteInfo?.clinicaParceiraId) fd.append('clinicaParceiraId', volanteInfo.clinicaParceiraId);
      if (volanteInfo?.valorExame) fd.append('valorExame', volanteInfo.valorExame);
      if (volanteInfo?.quemPagou) fd.append('quemPagou', volanteInfo.quemPagou);
      updateTabById(tabId, {
        progressStage: currentTab.audioFile
          ? '2/3 Analisando imagens + áudio clínico com IA...'
          : '2/3 Analisando imagens com IA...'
      });
      const stageTimer = setTimeout(() => {
        updateTabById(tabId, { progressStage: '3/3 Compilando PDF A4 e Word...' });
      }, 9000);
      let res;
      try {
        res = await api.gerarUltrassom(fd);
      } finally {
        clearTimeout(stageTimer);
      }
      const pac = res.paciente || {};
      const resumoReal =
        `LAUDO OFICIAL DE ULTRASSONOGRAFIA ABDOMINAL\n` +
        `Paciente: ${pac.nome || 'Não identificado'} (${pac.especie || 'Canina'}${
          pac.idade ? `, ${pac.idade}` : ''
        }) | Responsável: ${pac.tutor || 'Não informado'}\n` +
        `Responsável Técnico: ${userProfile.name} (${userProfile.crmv}) — ${userProfile.clinicName}\n` +
        `--------------------------------------------------------------------------------\n` +
        `Laudo oficial em PDF e Word (.docx) compilado com sucesso a partir de ${arquivosParaEnvio.length} captura(s) do aparelho.`;

      const novoRelatorio = {
        id: `ultra-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        dbId: res.exameId || null,
        jobId: res.jobId,
        type: 'ultrassom',
        title: 'Laudo de Ultrassom',
        patient: `${pac.nome || 'Paciente'} (${pac.especie || 'Canina'})`,
        tutor: pac.tutor || '',
        date: dateStr,
        status: 'Concluído',
        summary: resumoReal,
        pdfUrl: res.pdfUrl,
        docxUrl: res.docxUrl,
        paciente: res.paciente,
        laudo: res.laudo,
        metadadosAudio: res.metadadosAudio || null,
        auditoriaCoerencia: res.auditoriaCoerencia || null
      };

      updateTabById(tabId, {
        status: 'done',
        progressStage: '',
        errorMessage: '',
        generatedOutput: resumoReal,
        downloadLinks: { pdfUrl: res.pdfUrl || '', docxUrl: res.docxUrl || '' },
        reportParaEdicao: novoRelatorio
      });

      if (activeTabIdRef.current === tabId) {
        setShowPreSelectionAfterDone(false);
        setPreviewModalTabId(tabId);
        setTimeout(() => {
          resultCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }

      if (onAddActivity) onAddActivity(novoRelatorio);
      if (onToast) {
        onToast(`Laudo de ${pac.nome || getTabLabel(currentTab)} concluído com sucesso!`);
      }
      carregarStatusCota();
    } catch (err) {
      if (err.codigo === 'COTA_ATINGIDA' || err.message?.includes('cota')) {
        carregarStatusCota();
      }
      updateTabById(tabId, {
        status: 'error',
        errorMessage: err.message || 'Erro ao processar ultrassom.'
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
  }, [updateTabById, userProfile, onAddActivity, onToast, carregarStatusCota, preSelectionEnabled, volanteInfo]);

  const handleGenerate = async () => {
    if (!activeTab) return;
    if (isCotaBloqueada) {
      if (onToast) onToast('Limite de cota mensal atingido. Faça upgrade do seu plano para gerar laudos.');
      return;
    }
    if (!podeEmitir) {
      if (onToast) onToast('Sua conta não possui permissão para gerar laudos.');
      return;
    }
    if (activeTab.status === 'generating' || activeTab.status === 'queued') {
      return;
    }
    if (activeTab.rawFiles.length === 0) {
      if (onToast) onToast('Selecione pelo menos uma captura de ultrassom antes de gerar o laudo.');
      if (fileInputRef.current) fileInputRef.current.click();
      return;
    }
    if (preSelectionEnabled && activeTab.mindrayFiles.filter((f) => f.selected !== false).length === 0) {
      if (onToast) onToast('Marque pelo menos uma imagem selecionada antes de gerar o laudo.');
      return;
    }

    if (activeGenerationsRef.current >= MAX_CONCURRENT_GENERATIONS) {
      if (!queueOrderRef.current.includes(activeTab.id)) {
        queueOrderRef.current.push(activeTab.id);
      }
      updateTabById(activeTab.id, { status: 'queued', errorMessage: '' });
      if (onToast) {
        onToast(
          `Aba "${getTabLabel(activeTab)}" adicionada à fila! Ela iniciará automaticamente assim que uma geração atual terminar.`
        );
      }
      return;
    }

    executeGenerationForTab(activeTab.id);
  };

  useEffect(() => {
    const temTrabalhoAtivo = tabs.some(
      (t) =>
        t.status === 'generating' ||
        t.status === 'queued' ||
        (Array.isArray(t.rawFiles) && t.rawFiles.length > 0 && t.status !== 'done')
    );
    if (!temTrabalhoAtivo) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [tabs]);

  const generatingCount = tabs.filter((t) => t.status === 'generating').length;
  const queuedCount = tabs.filter((t) => t.status === 'queued').length;
  const isGenerating = activeTab?.status === 'generating';
  const isQueued = activeTab?.status === 'queued';

  return (
    <>
    <div className="space-y-5">
      {/* Barra de Mini-Abas Multi-Exames de Ultrassom */}
      <div className="rounded-xl p-1.5 border border-vetaro-border bg-vetaro-surface">
        <div role="tablist" aria-label="Exames em andamento" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            const label = getTabLabel(tab);
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                role="tab"
                aria-selected={isActive}
                className={`group flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors shrink-0 border select-none ${
                  isActive
                    ? 'bg-vetaro-accent-soft text-vetaro-ink border-vetaro-accent/50 font-semibold'
                    : 'bg-transparent text-vetaro-muted border-transparent hover:bg-vetaro-subtle hover:text-vetaro-ink'
                }`}
              >
                {tab.status === 'generating' ? (
                  <Loader2 className="w-3.5 h-3.5 text-vetaro-accent animate-spin shrink-0" />
                ) : tab.status === 'queued' ? (
                  <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                ) : tab.status === 'done' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />
                ) : tab.status === 'error' ? (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                ) : (
                  <UltrasoundIcon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-vetaro-accent' : 'opacity-65'}`} />
                )}

                <span className="max-w-[140px] truncate">{label}</span>

                {tab.status === 'queued' && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    Fila
                  </span>
                )}

                <button
                  type="button"
                  onClick={(e) => handleCloseTab(e, tab.id)}
                  disabled={tab.status === 'generating'}
                  aria-label={`Fechar ${label}`}
                  title={
                    tab.status === 'generating'
                      ? 'Aguarde a geração terminar para fechar'
                      : 'Fechar aba'
                  }
                  className={`p-0.5 rounded transition-colors ${
                    tab.status === 'generating'
                      ? 'opacity-30 cursor-not-allowed'
                      : 'opacity-50 group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleAddTab}
            disabled={tabs.length >= MAX_ULTRASOUND_TABS}
            title={
              tabs.length >= MAX_ULTRASOUND_TABS
                ? `Máximo de ${MAX_ULTRASOUND_TABS} abas simultâneas`
                : 'Abrir nova aba para outro exame de ultrassom'
            }
            className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 border border-dashed transition-colors ${
              tabs.length >= MAX_ULTRASOUND_TABS
                ? 'opacity-40 cursor-not-allowed border-vetaro-border text-vetaro-muted'
                : 'border-vetaro-border text-vetaro-accent hover:border-vetaro-accent hover:bg-vetaro-accent-soft'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova aba</span>
            <span className="font-mono text-[10px] tabular-nums text-vetaro-muted">
              {tabs.length}/{MAX_ULTRASOUND_TABS}
            </span>
          </button>

          {(generatingCount > 0 || queuedCount > 0) && (
            <div className="ml-auto flex items-center gap-2 pl-2 shrink-0">
              <span className="px-2.5 py-1 rounded-md font-mono text-[11px] tabular-nums bg-vetaro-accent-soft text-vetaro-accent border border-vetaro-accent/30 flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>
                  {generatingCount} gerando{queuedCount > 0 ? ` · ${queuedCount} na fila` : ''}
                </span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Input Oculto para Fotos Reais */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files, { append: preSelectionEnabled && activeTab.mindrayFiles.length > 0 })}
      />

      {/* Resultado Real Gerado */}
      {activeTab.status === 'done' && activeTab.generatedOutput && (
        <div
          ref={resultCardRef}
          className="p-5 sm:p-6 rounded-xl border border-vetaro-accent/60 bg-vetaro-surface space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-vetaro-border-subtle">
            <div className="flex items-center gap-2.5">
              <VetaroLogo size={20} dark={darkMode} textSize="text-base" />
              <span className="font-mono text-xs text-vetaro-accent font-medium">
                Laudo concluído · {getTabLabel(activeTab)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex p-0.5 rounded-lg border border-vetaro-border bg-vetaro-bg">
                <button
                  type="button"
                  onClick={() => updateTabById(activeTab.id, { reportPageTab: 'p1' })}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    activeTab.reportPageTab === 'p1'
                      ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                      : 'text-vetaro-muted hover:text-vetaro-ink'
                  }`}
                >
                  Resumo
                </button>
                <button
                  type="button"
                  onClick={() => updateTabById(activeTab.id, { reportPageTab: 'p2' })}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    activeTab.reportPageTab === 'p2'
                      ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                      : 'text-vetaro-muted hover:text-vetaro-ink'
                  }`}
                >
                  Imagens ({activeTab.mindrayFiles.length})
                </button>
              </div>
              <button
                type="button"
                onClick={handleResetActiveTab}
                className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink transition-colors"
                title="Limpar esta aba para iniciar outro exame"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Novo exame</span>
              </button>
            </div>
          </div>

          {activeTab.reportPageTab === 'p1' ? (
            <pre className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-sans p-4 rounded-lg border border-vetaro-border bg-vetaro-subtle text-vetaro-ink">
              {activeTab.generatedOutput}
            </pre>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {activeTab.mindrayFiles.map((img, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-lg border border-vetaro-border bg-vetaro-subtle text-center"
                >
                  <div className="h-24 rounded-md bg-[#0D1317] flex flex-col items-center justify-center text-vetaro-accent mb-2 border border-vetaro-border-subtle overflow-hidden">
                    {img.previewUrl ? (
                      <img
                        src={img.previewUrl}
                        alt={img.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <>
                        <UltrasoundIcon className="w-6 h-6 mb-1" />
                        <span className="font-mono text-[10px]">{img.measure}</span>
                      </>
                    )}
                  </div>
                  <p className="text-xs font-medium text-vetaro-ink truncate">{img.name}</p>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-vetaro-border-subtle">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onNavigateHome}
                className="text-xs font-medium text-vetaro-muted hover:text-vetaro-ink transition-colors"
              >
                ← Voltar ao início
              </button>

              {activeTab.mindrayFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPreSelectionAfterDone((v) => !v)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
                >
                  {showPreSelectionAfterDone ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {showPreSelectionAfterDone
                      ? 'Ocultar pré-seleção'
                      : `Revisar fotos / regerar (${activeTab.mindrayFiles.length})`}
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab.reportParaEdicao && (
                <button
                  type="button"
                  onClick={() => setPreviewModalTabId(activeTab.id)}
                  className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-1.5 transition-colors"
                >
                  <Eye className="w-4 h-4" />
                  <span>Revisar e editar no Studio</span>
                </button>
              )}

              {activeTab.downloadLinks.docxUrl && (
                <a
                  href={activeTab.downloadLinks.docxUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
                >
                  <FileCheck className="w-4 h-4 text-vetaro-accent" />
                  <span>Word (.docx)</span>
                </a>
              )}

              {activeTab.downloadLinks.pdfUrl && (
                <a
                  href={activeTab.downloadLinks.pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-vetaro-accent/40 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>PDF A4</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {(activeTab.status !== 'done' || !activeTab.generatedOutput || showPreSelectionAfterDone) && (
      <div className="rounded-xl p-5 sm:p-6 border border-vetaro-border bg-vetaro-surface text-vetaro-ink">
        {/* Cabeçalho da aba */}
        <div
          className={`flex flex-col sm:flex-row sm:items-start justify-between ${
            isMobileLayout && newUiEnabled ? 'gap-2.5 mb-4' : 'gap-4 mb-5'
          }`}
        >
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-serif text-xl sm:text-2xl font-normal tracking-[-0.02em] text-vetaro-ink">
                {isMobileLayout && newUiEnabled ? 'Capturas do exame' : 'Ultrassonografia Abdominal'}
              </h2>
              <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-medium bg-vetaro-accent-soft text-vetaro-accent">
                {getTabLabel(activeTab)}
              </span>
            </div>
            {!(isMobileLayout && newUiEnabled) && (
              <p className="text-xs sm:text-sm mt-1 max-w-xl leading-relaxed text-vetaro-muted">
                Envie as capturas de tela do aparelho com calipers e identificações. Você pode abrir outras abas enquanto um laudo é processado.
              </p>
            )}
          </div>

          {isMobileLayout && newUiEnabled ? (
            ((cotaInfo && !isCotaIlimitada) || activeTab.status === 'done') && (
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {cotaInfo && !isCotaIlimitada && (
                  <span
                    className={`px-2.5 py-1 rounded-md font-mono text-[11px] tabular-nums flex items-center gap-1.5 border shrink-0 ${
                      isCotaBloqueada
                        ? 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
                        : 'bg-vetaro-subtle border-vetaro-border text-vetaro-muted'
                    }`}
                  >
                    {isCotaBloqueada ? (
                      <>
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>Cota esgotada</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3 h-3 text-vetaro-accent shrink-0" />
                        <span>{cotaInfo.disponivel} rest.</span>
                      </>
                    )}
                  </span>
                )}

                {activeTab.status === 'done' && (
                  <button
                    type="button"
                    onClick={handleResetActiveTab}
                    className="px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 border border-vetaro-border bg-vetaro-subtle text-vetaro-ink shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Novo</span>
                  </button>
                )}
              </div>
            )
          ) : (
            (activeTab.status === 'done' || (cotaInfo && !isCotaIlimitada)) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeTab.status === 'done' && (
                  <button
                    type="button"
                    onClick={handleResetActiveTab}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink transition-colors"
                    title="Limpar esta aba para iniciar outro exame"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Novo nesta aba</span>
                  </button>
                )}

                {cotaInfo && !isCotaIlimitada && (
                  <div
                    className={`px-3 py-1.5 rounded-lg font-mono text-xs tabular-nums flex items-center gap-1.5 border ${
                      isCotaBloqueada
                        ? 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
                        : 'bg-vetaro-subtle border-vetaro-border text-vetaro-muted'
                    }`}
                    title={`Cota mensal: ${cotaInfo.consumido}/${cotaInfo.limite} laudos utilizados`}
                  >
                    {isCotaBloqueada ? (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Cota esgotada ({cotaInfo.consumido}/{cotaInfo.limite})</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3.5 h-3.5 text-vetaro-accent shrink-0" />
                        <span>Cota: {cotaInfo.disponivel} restante(s)</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </div>

        {/* Banner de Aviso de Cota Esgotada */}
        {isCotaBloqueada && (
          <div className="mb-5 p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-rose-800 dark:text-rose-200 flex flex-wrap items-center gap-2">
                  <span>Limite de cota mensal atingido</span>
                  {cotaInfo && (
                    <span className="font-mono text-[11px] tabular-nums px-2 py-0.5 rounded bg-rose-500/15">
                      {cotaInfo.consumido}/{cotaInfo.limite} laudos
                    </span>
                  )}
                </h3>
                <p className="text-xs mt-1 leading-relaxed text-rose-700 dark:text-rose-300/90">
                  {cotaInfo?.motivo ||
                    'Você atingiu o limite mensal do seu plano. Faça upgrade para continuar emitindo laudos oficiais.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenProfile('assinatura')}
              className="px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 bg-rose-600 hover:bg-rose-500 text-white transition-colors"
            >
              <span>Ver planos</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Pré-Seleção Inteligente de Imagens */}
        {preSelectionEnabled && (activeTab.mindrayFiles.length > 0 || activeTab.isTriaging) ? (
          <div data-tour="image-grid">
          <UltrasoundImageSelector
            darkMode={darkMode}
            images={activeTab.mindrayFiles}
            autoOrganOrder={activeTab.autoOrganOrder !== false}
            isTriaging={Boolean(activeTab.isTriaging)}
            layoutConfig={layoutConfig}
            onToggleSelected={handleToggleImageSelected}
            onToggleOrganOrder={handleToggleOrganOrder}
            onChangeOrgan={handleChangeImageOrgan}
            onChangeObservation={handleChangeImageObservation}
            onMoveImage={handleMoveImage}
            onReorderDrag={handleReorderDrag}
            onSmartClean={handleSmartClean}
            onToggleSelectAll={handleToggleSelectAll}
            onAddMoreFiles={(files) => {
              if (files) {
                handleFilesSelected(files, { append: true });
              } else if (fileInputRef.current) {
                fileInputRef.current.click();
              }
            }}
            onClearAll={() => {
              revokeTabFiles(activeTab);
              setEditingObsId(null);
              updateTabById(activeTab.id, { mindrayFiles: [], rawFiles: [], audioFile: null, audioMeta: null, isTriaging: false });
              if (fileInputRef.current) fileInputRef.current.value = '';
            }}
            onRetriage={handleRetriageTab}
            onOpenLightbox={(imgId) => setLightboxImageId(imgId)}
            editingObsId={editingObsId}
            onChangeEditingObsId={setEditingObsId}
            resetFilterSignal={tourResetFilterSignal}
            onStartTour={handleStartPreSelectionTour}
          />
          </div>
        ) : (
        /* Dropzone Clínica */
        <div
          role="button"
          tabIndex={isCotaBloqueada ? -1 : 0}
          onClick={() => {
            if (isCotaBloqueada) {
              if (onToast) onToast('Limite de cota mensal atingido. Faça upgrade do plano na aba Assinatura.');
              return;
            }
            if (fileInputRef.current) fileInputRef.current.click();
          }}
          onKeyDown={(e) => {
            if (!isCotaBloqueada && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            if (!isCotaBloqueada) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (isCotaBloqueada) {
              if (onToast) onToast('Limite de cota atingido. Faça upgrade do plano para enviar novas imagens.');
              return;
            }
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              handleFilesSelected(e.dataTransfer.files);
            }
          }}
          className={`rounded-xl border border-dashed ${
            isMobileLayout && newUiEnabled ? 'py-8 px-4' : 'py-12 px-6'
          } text-center transition-colors ${
            isCotaBloqueada
              ? 'bg-rose-500/5 border-rose-500/35 opacity-75 cursor-not-allowed'
              : 'bg-vetaro-subtle border-vetaro-border hover:border-vetaro-accent hover:bg-vetaro-accent-soft/40 cursor-pointer'
          }`}
        >
          <div className="flex justify-center mb-3">
            {isCotaBloqueada ? (
              <Lock className="w-8 h-8 text-rose-500" />
            ) : (
              <CloudUploadVetaroIcon className="w-10 h-10 text-vetaro-accent" />
            )}
          </div>

          <p className="text-sm sm:text-base font-semibold text-vetaro-ink">
            {isCotaBloqueada
              ? 'Envio de imagens bloqueado por limite de cota'
              : isMobileLayout && newUiEnabled
              ? 'Toque para selecionar as fotos do exame'
              : 'Clique para selecionar as capturas ou arraste os arquivos até aqui'}
          </p>
          <p className="font-mono text-xs mt-1.5 text-vetaro-muted">
            {isCotaBloqueada
              ? 'Faça upgrade do plano para liberar novas emissões'
              : 'JPG, PNG ou WEBP · até 25 capturas por exame'}
          </p>
          {isMobileLayout && newUiEnabled && !isCotaBloqueada && (
            <span className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent text-[var(--vetaro-accent-contrast)]">
              <Plus className="w-3.5 h-3.5" />
              <span>{activeTab.mindrayFiles.length > 0 ? 'Adicionar mais fotos' : 'Selecionar da galeria'}</span>
            </span>
          )}

          {activeTab.mindrayFiles.length > 0 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-5 pt-4 border-t border-vetaro-border-subtle flex flex-wrap items-center justify-center gap-2"
            >
              {activeTab.mindrayFiles.map((file, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 border border-vetaro-accent/30 bg-vetaro-accent-soft text-vetaro-accent"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{file.name}</span>
                  <span className="font-mono text-[10px] opacity-80">({file.measure})</span>
                </span>
              ))}
              <button
                type="button"
                onClick={() => {
                  revokeTabFiles(activeTab);
                  updateTabById(activeTab.id, { mindrayFiles: [], rawFiles: [], audioFile: null, audioMeta: null });
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="text-xs font-medium underline text-rose-600 dark:text-rose-400 ml-2"
              >
                Limpar fotos
              </button>
            </div>
          )}
        </div>
        )}

        {/* Áudio clínico auxiliar pós-exame */}
        {(activeTab.rawFiles.length > 0 || activeTab.audioFile) && (
          <AudioRecorderInput
            key={activeTab.id}
            darkMode={darkMode}
            audioFile={activeTab.audioFile || null}
            audioMeta={activeTab.audioMeta || null}
            disabled={isGenerating || isQueued || !podeEmitir || isCotaBloqueada}
            onChangeAudio={(file, meta) => {
              const targetTabId = activeTab.id;
              updateTabById(targetTabId, { audioFile: file, audioMeta: meta });
            }}
            onStartTour={handleStartPreSelectionTour}
            onToast={onToast}
          />
        )}

        {/* Alerta de erro desta aba */}
        {activeTab.status === 'error' && activeTab.errorMessage && (
          <div className="mt-4 p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{activeTab.errorMessage}</span>
          </div>
        )}

        {/* Barra flutuante mobile */}
        {isMobileLayout && newUiEnabled && activeTab.rawFiles.length > 0 && activeTab.status !== 'done' && (
          <div className="fixed bottom-[76px] left-3 right-3 z-20">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || isQueued || !podeEmitir || isCotaBloqueada}
              className={`w-full min-h-[46px] py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors ${
                !podeEmitir || isCotaBloqueada
                  ? 'bg-vetaro-border text-vetaro-muted cursor-not-allowed'
                  : isQueued
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)]'
              }`}
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              <span>
                {isGenerating
                  ? activeTab?.progressStage || 'Gerando laudo...'
                  : isQueued
                  ? 'Na fila de geração...'
                  : `Gerar laudo (${activeTab.rawFiles.length} ${activeTab.rawFiles.length === 1 ? 'foto' : 'fotos'}${activeTab.audioFile ? ' + áudio' : ''})`}
              </span>
            </button>
          </div>
        )}

        <VolanteSelectorBar
          tipo="ultrassom"
          darkMode={darkMode}
          value={volanteInfo}
          onChange={setVolanteInfo}
        />

        {/* Ação Principal */}
        <button
          type="button"
          data-tour="generate-cta"
          onClick={handleGenerate}
          disabled={isGenerating || isQueued || !podeEmitir || isCotaBloqueada}
          className={`w-full mt-5 py-3.5 px-5 rounded-lg font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors ${
            !podeEmitir
              ? 'bg-vetaro-subtle border border-vetaro-border text-vetaro-muted cursor-not-allowed'
              : isCotaBloqueada
              ? 'bg-rose-500/10 border border-rose-500/40 text-rose-700 dark:text-rose-300 cursor-not-allowed'
              : isQueued
              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/40 cursor-wait'
              : 'bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)]'
          }`}
        >
          {!podeEmitir ? (
            <>
              <Lock className="w-4 h-4" />
              <span>Geração de laudo bloqueada (sem permissão)</span>
            </>
          ) : isCotaBloqueada ? (
            <>
              <Lock className="w-4 h-4" />
              <span>
                Limite de cota atingido ({cotaInfo?.consumido}/{cotaInfo?.limite} laudos) — faça upgrade
              </span>
            </>
          ) : isQueued ? (
            <>
              <Clock className="w-4 h-4" />
              <span>Na fila de processamento (iniciará automaticamente)...</span>
            </>
          ) : (
            <>
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileCheck className="w-4 h-4" />
              )}
              <span>
                {isGenerating
                  ? activeTab?.progressStage || 'Analisando capturas e compilando PDF/DOCX...'
                  : preSelectionEnabled && activeTab.mindrayFiles.length > 0
                  ? (() => {
                      const sel = activeTab.mindrayFiles.filter((f) => f.selected !== false);
                      const obsQtd = sel.filter((f) => String(f.observacao || '').trim().length > 0).length;
                      const prefixo = activeTab.status === 'done' ? 'Regerar laudo oficial' : 'Gerar laudo oficial';
                      return `${prefixo} (${sel.length} ${sel.length === 1 ? 'foto' : 'fotos'}${
                        obsQtd > 0 ? ` · ${obsQtd} obs.` : ''
                      }${activeTab.audioFile ? ' + áudio' : ''})`;
                    })()
                  : activeTab.status === 'done'
                  ? 'Regerar laudo oficial'
                  : 'Gerar laudo oficial'}
              </span>
            </>
          )}
        </button>
      </div>
      )}
    </div>

      {/* Onboarding interativo da pré-seleção e áudio clínico */}
      <PreSelectionOnboardingTour
        open={audioTourOpen}
        darkMode={darkMode}
        preSelectionEnabled={preSelectionEnabled}
        firstImageId={activeTab?.mindrayFiles?.[0]?.id || null}
        editingObsId={editingObsId}
        lightboxImageId={lightboxImageId}
        selectedCount={
          preSelectionEnabled
            ? (activeTab?.mindrayFiles || []).filter((f) => f.selected !== false).length
            : (activeTab?.rawFiles || []).length
        }
        annotatedCount={
          (activeTab?.mindrayFiles || []).filter((f) => String(f.observacao || '').trim().length > 0).length
        }
        hasAudio={Boolean(activeTab?.audioFile)}
        onSetEditingObsId={setEditingObsId}
        onOpenLightbox={handleTourOpenLightbox}
        onCloseLightbox={handleTourCloseLightbox}
        onResetFilter={handleTourResetFilter}
        onStepChange={setActiveTourStepId}
        onClose={handleTourClose}
      />

      {/* Visualizador Ampliado com Arraste Fluido (Pré-Seleção) */}
      {lightboxImageId && activeTab && (
        <UltrasoundLightboxModal
          images={activeTab.mindrayFiles}
          activeImageId={lightboxImageId}
          onClose={() => setLightboxImageId(null)}
          onSelectActiveId={(id) => setLightboxImageId(id)}
          onToggleSelected={handleToggleImageSelected}
          onChangeOrgan={handleChangeImageOrgan}
          onChangeObservation={handleChangeImageObservation}
          tourActive={audioTourOpen}
          allowTourShortcutPractice={audioTourOpen && activeTourStepId === 'lightbox-shortcuts'}
        />
      )}

      {/* Modal de Pré-Visualização e Edição de Texto / Órgãos (vinculado à aba que o abriu) */}
      {previewTab && previewTab.reportParaEdicao && (
        <ReportPreviewModal
          report={previewTab.reportParaEdicao}
          darkMode={darkMode}
          newUiEnabled={newUiEnabled}
          onClose={() => setPreviewModalTabId(null)}
          onToast={onToast}
          onUpdateReport={(updated) => {
            const novoResumo = updated.paciente
              ? `LAUDO OFICIAL DE ULTRASSONOGRAFIA ABDOMINAL (ATUALIZADO)\n` +
                `Paciente: ${updated.paciente.nome || 'Paciente'} (${updated.paciente.especie || 'Canina'}${
                  updated.paciente.idade ? `, ${updated.paciente.idade}` : ''
                }) | Responsável: ${updated.paciente.tutor || 'Não informado'}\n` +
                `Responsável Técnico: ${userProfile.name} (${userProfile.crmv}) — ${userProfile.clinicName}\n` +
                `--------------------------------------------------------------------------------\n` +
                `Laudo oficial atualizado e recompilado com ${updated.laudo?.length || 0} órgão(s) avaliados.`
              : previewTab.generatedOutput;

            updateTabById(previewTab.id, {
              reportParaEdicao: updated,
              downloadLinks: { pdfUrl: updated.pdfUrl, docxUrl: updated.docxUrl },
              generatedOutput: novoResumo
            });
          }}
        />
      )}
    </>
  );
}
