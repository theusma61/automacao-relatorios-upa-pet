import React, { useRef, useState, useEffect } from 'react';
import {
  User,
  CreditCard,
  Settings,
  Stethoscope,
  Upload,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  BarChart3,
  PieChart,
  ArrowRight,
  X,
  FileText,
  Calendar,
  Zap,
  Image as ImageIcon,
  Move,
  Palette
} from 'lucide-react';
import { UltrasoundIcon } from '../components/icons/VetaroIcons';
import EstiloLaudoTab from '../components/EstiloLaudoTab';
import EstiloCirurgiaTab from '../components/EstiloCirurgiaTab';
import LogoCropEditorModal from '../components/modals/LogoCropEditorModal';
import { api } from '../services/api';

export default function SettingsPage({
  darkMode,
  setDarkMode,
  isMobileLayout = false,
  settingsTab,
  setSettingsTab,
  userProfile,
  setUserProfile,
  activitiesCount = 0,
  newUiEnabled = false,
  preSelectionEnabled = true,
  onTogglePreSelection,
  onOpenMeusPadroes,
  onOpenAdminModal,
  onToast
}) {
  const logoInputRef = useRef(null);
  const assinaturaInputRef = useRef(null);
  const planDialogRef = useRef(null);

  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [logoEditorOpen, setLogoEditorOpen] = useState(false);
  const [logoEditorSrc, setLogoEditorSrc] = useState('');
  const [logoEditorFileName, setLogoEditorFileName] = useState('logo_clinica.png');
  const [assinaturaFile, setAssinaturaFile] = useState(null);
  const [assinaturaPreview, setAssinaturaPreview] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [exibirQrCodeRodape, setExibirQrCodeRodape] = useState(false);
  const [salvandoQrPref, setSalvandoQrPref] = useState(false);

  const [usageData, setUsageData] = useState(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [modalPlanoAberto, setModalPlanoAberto] = useState(false);
  const [trocandoPlano, setTrocandoPlano] = useState(false);
  const [cicloModal, setCicloModal] = useState('mensal');
  const [abrindoStripe, setAbrindoStripe] = useState(false);

  useEffect(() => {
    const dialog = planDialogRef.current;
    if (!dialog) return;
    if (modalPlanoAberto) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [modalPlanoAberto]);

  useEffect(() => {
    const dialog = planDialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      if (modalPlanoAberto) setModalPlanoAberto(false);
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [modalPlanoAberto]);

  useEffect(() => {
    api
      .getPreferenciaQrCodeRodape()
      .then((res) => {
        if (typeof res?.exibirQrCodeRodape === 'boolean') {
          setExibirQrCodeRodape(res.exibirQrCodeRodape);
        }
      })
      .catch(() => {});
  }, []);

  const handleToggleQrCodeRodape = async (novoValor) => {
    setExibirQrCodeRodape(novoValor);
    setSalvandoQrPref(true);
    try {
      await api.salvarPreferenciaQrCodeRodape(novoValor);
      if (onToast) {
        onToast(
          novoValor
            ? 'QR Code ativado no rodapé dos próximos PDFs.'
            : 'QR Code removido do rodapé dos próximos PDFs.'
        );
      }
    } catch (_) {
      setExibirQrCodeRodape(!novoValor);
      if (onToast) onToast('Erro ao salvar preferência de QR Code.');
    } finally {
      setSalvandoQrPref(false);
    }
  };

  const getMediaUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    const semApp = url.replace(/^\/app\//, '/');
    if (semApp.startsWith('/uploads/')) return semApp;
    if (semApp.startsWith('uploads/')) return '/' + semApp;
    return semApp.startsWith('/') ? semApp : `/${semApp}`;
  };

  const compressImageFile = async (file, maxDimension = 1200, quality = 0.92) => {
    if (!file || !file.type.startsWith('image/')) return file;
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width <= maxDimension && height <= maxDimension && file.size < 400 * 1024) {
            return resolve(file);
          }
          if (width > height) {
            if (width > maxDimension) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            }
          } else if (height > maxDimension) {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const isPng = file.type === 'image/png';
          const mime = isPng ? 'image/png' : 'image/jpeg';
          canvas.toBlob(
            (blob) => {
              if (!blob) return resolve(file);
              const safeName = file.name.replace(/\.[^.]+$/, '') + (isPng ? '.png' : '.jpg');
              const compressed = new File([blob], safeName, {
                type: mime,
                lastModified: Date.now()
              });
              resolve(compressed);
            },
            mime,
            quality
          );
        };
        img.onerror = () => resolve(file);
        img.src = e.target.result;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  };

  const revogarBlobUrl = (url) => {
    if (typeof url === 'string' && url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch (_) {}
    }
  };

  const blobUrlsRef = useRef({ logoEditorSrc: null, logoPreview: null, assinaturaPreview: null });
  useEffect(() => {
    blobUrlsRef.current = { logoEditorSrc, logoPreview, assinaturaPreview };
  }, [logoEditorSrc, logoPreview, assinaturaPreview]);

  useEffect(() => {
    return () => {
      const { logoEditorSrc: s1, logoPreview: s2, assinaturaPreview: s3 } = blobUrlsRef.current;
      revogarBlobUrl(s1);
      revogarBlobUrl(s2);
      revogarBlobUrl(s3);
    };
  }, []);

  const handleLogoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const compressed = await compressImageFile(file, 1600, 0.95);
      setLogoEditorFileName(file.name || 'logo_clinica.png');
      setLogoEditorSrc((prev) => {
        if (prev !== logoPreview) revogarBlobUrl(prev);
        return URL.createObjectURL(compressed);
      });
      setLogoEditorOpen(true);
    } catch (_) {
      setLogoEditorFileName(file.name || 'logo_clinica.png');
      setLogoEditorSrc((prev) => {
        if (prev !== logoPreview) revogarBlobUrl(prev);
        return URL.createObjectURL(file);
      });
      setLogoEditorOpen(true);
    }
  };

  const handleOpenExistingLogoEditor = () => {
    const srcAtual = logoPreview || getMediaUrl(userProfile.logoUrl);
    if (!srcAtual) return;
    setLogoEditorFileName(logoFile?.name || `${userProfile.clinicName || 'logo_clinica'}.png`);
    setLogoEditorSrc(srcAtual);
    setLogoEditorOpen(true);
  };

  const handleConfirmLogoEdit = (editedFile, editedPreviewUrl) => {
    setLogoFile(editedFile);
    setLogoPreview((prev) => {
      if (prev && prev !== editedPreviewUrl) revogarBlobUrl(prev);
      return editedPreviewUrl;
    });
    setLogoEditorSrc((prev) => {
      if (prev && prev !== editedPreviewUrl) revogarBlobUrl(prev);
      return null;
    });
    setLogoEditorOpen(false);
    if (onToast) {
      onToast('Logo enquadrada. Clique em "Salvar alterações do perfil" para aplicar.');
    }
  };

  const handleAssinaturaSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1200, 0.92);
      setAssinaturaFile(compressed);
      setAssinaturaPreview((prev) => {
        revogarBlobUrl(prev);
        return URL.createObjectURL(compressed);
      });
    } catch (_) {
      setAssinaturaFile(file);
      setAssinaturaPreview((prev) => {
        revogarBlobUrl(prev);
        return URL.createObjectURL(file);
      });
    }
  };

  const carregarMetricasUso = async () => {
    setLoadingUsage(true);
    try {
      const res = await api.getUsoAssinatura();
      if (res && res.sucesso) {
        setUsageData(res);
      }
    } catch (err) {
      console.warn('Aviso ao carregar métricas:', err.message);
    } finally {
      setLoadingUsage(false);
    }
  };

  useEffect(() => {
    carregarMetricasUso();
  }, []);

  useEffect(() => {
    if (settingsTab === 'assinatura') {
      carregarMetricasUso();
    }
  }, [settingsTab]);

  useEffect(() => {
    const onAtualizada = () => carregarMetricasUso();
    window.addEventListener('vetaro:assinatura-atualizada', onAtualizada);
    return () => window.removeEventListener('vetaro:assinatura-atualizada', onAtualizada);
  }, []);

  const handleTrocarPlano = async (novoPlano) => {
    setTrocandoPlano(true);
    try {
      const res = await api.trocarPlanoAssinatura(novoPlano, cicloModal);
      if (res && res.sucesso) {
        setUsageData(res);
        onToast(`Plano alterado com sucesso para: ${res.plano?.nome || novoPlano}.`);
      } else {
        onToast('Plano alterado com sucesso.');
        await carregarMetricasUso();
      }
      setModalPlanoAberto(false);
    } catch (err) {
      onToast(`Erro ao trocar de plano: ${err.message}`);
    } finally {
      setTrocandoPlano(false);
    }
  };

  const handleAssinarStripe = async (plano, ciclo = cicloModal) => {
    setAbrindoStripe(true);
    try {
      const res = await api.criarCheckoutStripe(plano, ciclo);
      if (res?.url) {
        window.location.href = res.url;
        return;
      }
      onToast('Não foi possível abrir o checkout da Stripe. Tente novamente.');
    } catch (err) {
      onToast(`Erro ao iniciar pagamento Stripe: ${err.message}`);
    } finally {
      setAbrindoStripe(false);
    }
  };

  const handleAbrirPortalStripe = async () => {
    setAbrindoStripe(true);
    try {
      const res = await api.abrirPortalStripe();
      if (res?.url) {
        window.location.href = res.url;
        return;
      }
      onToast('Não foi possível abrir o portal de assinatura da Stripe.');
    } catch (err) {
      onToast(`Erro ao abrir portal Stripe: ${err.message}`);
    } finally {
      setAbrindoStripe(false);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const fd = new FormData();
      fd.append('nome', userProfile.name || '');
      fd.append('crmv', userProfile.crmv || '');
      fd.append('nomeClinica', userProfile.clinicName || '');
      if (logoFile) fd.append('logo', logoFile);
      if (assinaturaFile) fd.append('assinatura', assinaturaFile);

      const res = await api.updatePerfilProfissional(fd);
      if (res && res.usuario) {
        const ts = Date.now();
        const logoUrlAtualizada = res.usuario.logoUrl
          ? `${res.usuario.logoUrl.split('?')[0]}?v=${ts}`
          : userProfile.logoUrl;
        const assinaturaUrlAtualizada = res.usuario.assinaturaUrl
          ? `${res.usuario.assinaturaUrl.split('?')[0]}?v=${ts}`
          : userProfile.assinaturaUrl;
        setUserProfile({
          ...userProfile,
          ...res.usuario,
          name: res.usuario.nome || userProfile.name,
          clinicName: res.usuario.nomeClinica || userProfile.clinicName,
          logoUrl: logoUrlAtualizada,
          assinaturaUrl: assinaturaUrlAtualizada
        });
        setLogoFile(null);
        setLogoPreview(null);
        setAssinaturaFile(null);
        setAssinaturaPreview(null);
      }
      setLogoFile(null);
      setAssinaturaFile(null);
      onToast(`Dados do perfil (${userProfile.name}) salvos com sucesso.`);
    } catch (err) {
      console.error('Erro ao atualizar perfil profissional:', err);
      onToast(`Erro ao salvar perfil/logo: ${err.message || 'tente novamente'}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-lg border border-vetaro-border bg-vetaro-bg text-sm text-vetaro-ink placeholder:text-vetaro-muted/70 outline-none focus:border-vetaro-accent transition-colors';

  const tabs = [
    { id: 'perfil', label: 'Meu perfil', icon: User },
    ...(!newUiEnabled
      ? [
          { id: 'estilo', label: 'Padrão de Ultrassom', icon: UltrasoundIcon },
          { id: 'estilo_cirurgia', label: 'Padrão Cirúrgico', icon: Stethoscope }
        ]
      : []),
    { id: 'assinatura', label: 'Plano e assinatura', icon: CreditCard },
    { id: 'preferencias', label: 'Preferências', icon: Settings }
  ];

  return (
    <div className="space-y-6">
      {/* Sub-navegação editorial */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-vetaro-border">
        <div role="tablist" aria-label="Abas de configurações" className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = settingsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSettingsTab(tab.id)}
                className={`pb-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors inline-flex items-center gap-2 -mb-px ${
                  active
                    ? 'border-vetaro-accent text-vetaro-ink font-semibold'
                    : 'border-transparent text-vetaro-muted hover:text-vetaro-ink'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {userProfile.role === 'admin' && onOpenAdminModal && (
          <button
            type="button"
            onClick={onOpenAdminModal}
            className="mb-2 px-3 py-1.5 rounded-lg text-xs font-medium border border-vetaro-accent/40 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent inline-flex items-center gap-1.5 transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Acessos (Admin)</span>
          </button>
        )}
      </div>

      {newUiEnabled && onOpenMeusPadroes && settingsTab === 'perfil' && (
        <div className="p-4 rounded-xl border border-vetaro-border bg-vetaro-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Palette className="w-4 h-4 text-vetaro-accent shrink-0" />
            <div>
              <p className="text-sm font-medium text-vetaro-ink">
                Padrões de ultrassom e cirurgia ficam no hub Meus Padrões
              </p>
              <p className="text-xs text-vetaro-muted">
                Edite fontes, cores, cabeçalho e veja a folha A4 ao vivo em um só lugar.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenMeusPadroes('ultrassom')}
            className="self-start sm:self-auto px-3.5 py-2 rounded-lg text-xs font-semibold border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <span>Abrir Meus Padrões</span>
            <ArrowRight className="w-3.5 h-3.5 text-vetaro-accent" />
          </button>
        </div>
      )}

      {/* ABA 1: MEU PERFIL */}
      {settingsTab === 'perfil' && (
        <div className={`grid ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-12'} gap-6 items-start`}>
          {/* Cartão de Identidade Profissional */}
          <div
            className={`${
              isMobileLayout ? '' : 'col-span-4'
            } p-6 rounded-xl border border-vetaro-border bg-vetaro-surface space-y-5`}
          >
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-xl bg-vetaro-accent text-[var(--vetaro-accent-contrast)] flex items-center justify-center font-mono font-semibold text-lg shrink-0">
                {userProfile.initials}
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-vetaro-ink truncate">
                  {userProfile.name}
                </h2>
                <p className="font-mono text-xs text-vetaro-accent mt-0.5 truncate">
                  {userProfile.crmv}
                </p>
                <p className="text-xs text-vetaro-muted mt-0.5 truncate">{userProfile.email}</p>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-vetaro-border bg-vetaro-subtle text-xs space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent font-medium">
                Carimbo digital nos laudos
              </p>
              <p className="font-semibold text-vetaro-ink">{userProfile.name}</p>
              <p className="text-vetaro-muted">
                {userProfile.crmv} · {userProfile.specialty || 'Diagnóstico Veterinário'}
              </p>
              <p className="text-[11px] text-vetaro-muted pt-1">
                Aplicado automaticamente no rodapé dos PDFs e arquivos Word gerados.
              </p>
            </div>
          </div>

          {/* Formulário de Dados Profissionais */}
          <div
            className={`${
              isMobileLayout ? '' : 'col-span-8'
            } p-6 rounded-xl border border-vetaro-border bg-vetaro-surface space-y-5`}
          >
            <div className="pb-4 border-b border-vetaro-border-subtle">
              <h2 className="font-serif text-xl font-normal text-vetaro-ink">
                Dados profissionais e identidade clínica
              </h2>
              <p className="text-xs text-vetaro-muted mt-0.5">
                Informações exibidas no cabeçalho e no rodapé de assinatura dos seus laudos.
              </p>
            </div>

            <div className={`grid ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-2'} gap-4`}>
              <div>
                <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                  Nome completo no laudo
                </label>
                <input
                  type="text"
                  value={userProfile.name}
                  onChange={(e) =>
                    setUserProfile({ ...userProfile, name: e.target.value, nome: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                  Registro CRMV / UF
                </label>
                <input
                  type="text"
                  value={userProfile.crmv}
                  onChange={(e) => setUserProfile({ ...userProfile, crmv: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                  E-mail profissional
                </label>
                <input
                  type="email"
                  value={userProfile.email}
                  onChange={(e) => setUserProfile({ ...userProfile, email: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                  Nome da clínica / serviço volante
                </label>
                <input
                  type="text"
                  value={userProfile.clinicName}
                  onChange={(e) =>
                    setUserProfile({
                      ...userProfile,
                      clinicName: e.target.value,
                      nomeClinica: e.target.value
                    })
                  }
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                Especialidade exibida no rodapé dos laudos
              </label>
              <input
                type="text"
                value={userProfile.specialty}
                onChange={(e) => setUserProfile({ ...userProfile, specialty: e.target.value })}
                className={inputCls}
              />
            </div>

            {/* Uploads de Logotipo e Assinatura */}
            <div className={`grid ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-2'} gap-4 pt-1`}>
              {/* Logotipo */}
              <div className="p-4 rounded-lg border border-vetaro-border bg-vetaro-subtle flex flex-col justify-between gap-3">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/jpg"
                  className="hidden"
                  onChange={handleLogoSelect}
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-vetaro-ink">
                    <ImageIcon className="w-3.5 h-3.5 text-vetaro-accent" />
                    Logotipo da clínica
                  </span>
                  {logoPreview ? (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Pendente salvar
                    </span>
                  ) : userProfile.logoUrl ? (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-vetaro-accent-soft text-vetaro-accent">
                      Ativo
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-vetaro-muted">Não configurado</span>
                  )}
                </div>

                {logoPreview || userProfile.logoUrl ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-lg border border-vetaro-border bg-vetaro-surface">
                    <div className="w-20 h-12 bg-white rounded border border-vetaro-border-subtle flex items-center justify-center p-1 overflow-hidden shrink-0">
                      <img
                        src={logoPreview || getMediaUrl(userProfile.logoUrl)}
                        alt="Logotipo da clínica"
                        className="max-h-full max-w-full object-contain"
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate text-vetaro-ink">
                        {logoFile ? logoFile.name : userProfile.clinicName || 'Logotipo oficial'}
                      </p>
                      <p className="text-[11px] text-vetaro-muted">
                        Cabeçalho dos laudos e cirurgias
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-vetaro-muted">
                    Envie o logotipo da sua clínica em PNG, JPG ou WEBP.
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current && logoInputRef.current.click()}
                    className="flex-1 py-2 px-3 rounded-lg border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-bg text-xs font-medium text-vetaro-ink flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-vetaro-accent" />
                    <span>{logoPreview || userProfile.logoUrl ? 'Substituir' : 'Selecionar logo'}</span>
                  </button>
                  {(logoPreview || userProfile.logoUrl) && (
                    <button
                      type="button"
                      onClick={handleOpenExistingLogoEditor}
                      className="py-2 px-3 rounded-lg border border-vetaro-accent/40 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                      title="Ajustar zoom, alinhamento e posição da logo"
                    >
                      <Move className="w-3.5 h-3.5" />
                      <span>Ajustar</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Assinatura Digital */}
              <div className="p-4 rounded-lg border border-vetaro-border bg-vetaro-subtle flex flex-col justify-between gap-3">
                <input
                  ref={assinaturaInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/jpg"
                  className="hidden"
                  onChange={handleAssinaturaSelect}
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-vetaro-ink">
                    <CheckCircle2 className="w-3.5 h-3.5 text-vetaro-accent" />
                    Assinatura / Carimbo
                  </span>
                  {assinaturaPreview ? (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Pendente salvar
                    </span>
                  ) : userProfile.assinaturaUrl ? (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-vetaro-accent-soft text-vetaro-accent">
                      Ativa
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-vetaro-muted">Não configurada</span>
                  )}
                </div>

                {assinaturaPreview || userProfile.assinaturaUrl ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-lg border border-vetaro-border bg-vetaro-surface">
                    <div className="w-20 h-12 bg-white rounded border border-vetaro-border-subtle flex items-center justify-center p-1 overflow-hidden shrink-0">
                      <img
                        src={assinaturaPreview || getMediaUrl(userProfile.assinaturaUrl)}
                        alt="Assinatura digital"
                        className="max-h-full max-w-full object-contain"
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate text-vetaro-ink">
                        {assinaturaFile ? assinaturaFile.name : userProfile.name || 'Assinatura'}
                      </p>
                      <p className="text-[11px] text-vetaro-muted">
                        Rodapé junto ao seu CRMV
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-vetaro-muted">
                    Envie seu carimbo ou assinatura escaneada em fundo branco/transparente.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => assinaturaInputRef.current && assinaturaInputRef.current.click()}
                  className="w-full py-2 px-3 rounded-lg border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-bg text-xs font-medium text-vetaro-ink flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-vetaro-accent" />
                  <span>
                    {assinaturaPreview || userProfile.assinaturaUrl
                      ? 'Substituir assinatura'
                      : 'Selecionar assinatura'}
                  </span>
                </button>
              </div>
            </div>

            {/* Preferência QR Code */}
            <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-vetaro-ink">
                  Exibir QR Code no rodapé dos PDFs
                </p>
                <p className="text-xs text-vetaro-muted mt-0.5">
                  Opcional. Imprime um QR Code discreto no rodapé dos laudos para acesso rápido ao PDF digital.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 text-xs font-medium text-vetaro-ink">
                <input
                  type="checkbox"
                  checked={exibirQrCodeRodape}
                  disabled={salvandoQrPref}
                  onChange={(e) => handleToggleQrCodeRodape(e.target.checked)}
                  className="w-4 h-4 rounded"
                />
                <span>{exibirQrCodeRodape ? 'Ativo' : 'Desativado'}</span>
              </label>
            </div>

            <div className="flex justify-end pt-2 border-t border-vetaro-border-subtle">
              <button
                type="button"
                disabled={savingProfile}
                onClick={handleSaveProfile}
                className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors disabled:opacity-50"
              >
                {savingProfile ? 'Salvando...' : 'Salvar alterações do perfil'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ABAS LEGADAS DE ESTILO (quando Hub Meus Padrões está desligado) */}
      {settingsTab === 'estilo' && (
        <EstiloLaudoTab
          darkMode={darkMode}
          isMobileLayout={isMobileLayout}
          onToast={onToast}
          userProfile={userProfile}
          setUserProfile={setUserProfile}
          onOpenPerfilMarca={() => setSettingsTab('perfil')}
        />
      )}

      {settingsTab === 'estilo_cirurgia' && (
        <EstiloCirurgiaTab
          darkMode={darkMode}
          isMobileLayout={isMobileLayout}
          onToast={onToast}
          userProfile={userProfile}
          setUserProfile={setUserProfile}
          onOpenPerfilMarca={() => setSettingsTab('perfil')}
        />
      )}

      {/* ABA 2: PLANO, COTAS E FATURAS */}
      {settingsTab === 'assinatura' &&
        (() => {
          if (loadingUsage && !usageData) {
            return (
              <div className="p-12 text-center rounded-xl border border-vetaro-border bg-vetaro-surface flex flex-col items-center justify-center gap-3">
                <div className="w-6 h-6 border-2 border-vetaro-accent border-t-transparent rounded-full animate-spin" />
                <p className="text-sm text-vetaro-muted">
                  Carregando detalhes da assinatura e consumo de cotas...
                </p>
              </div>
            );
          }

          const isGratuito =
            (usageData?.plano?.chave || '').toUpperCase() === 'GRATUITO' ||
            usageData?.plano?.preco === 0;

          const p = usageData?.plano || {
            nome: 'Degustação Gratuita',
            chave: 'GRATUITO',
            preco: 0.0,
            ciclo: 'mensal',
            status: 'TRIAL',
            diasRestantes: 30,
            cicloFim: new Date(Date.now() + 30 * 86400000).toISOString(),
            cartaoBandeira: null,
            cartaoFinal: null
          };
          const c = usageData?.cota || {
            limite: 5,
            consumido: activitiesCount || 0,
            disponivel: Math.max(0, 5 - (activitiesCount || 0)),
            porcentagem: Math.min(100, Number((((activitiesCount || 0) / 5) * 100).toFixed(1)))
          };
          const b = usageData?.breakdown || {
            ultrassom: activitiesCount || 0,
            cirurgia: 0
          };
          const m = usageData?.metricasValor || {
            horasEconomizadas: Number((((activitiesCount || 0) * 25) / 60).toFixed(1)),
            custoEfetivoUnitario: 0.0,
            faturamentoEstimado: (activitiesCount || 0) * 160
          };
          const historico = usageData?.historicoMeses || [];
          const maxHistoricoTotal = Math.max(1, ...historico.map((h) => h.total || 0));
          const faturas = usageData?.faturas || [];

          const progressColor =
            c.porcentagem > 90
              ? 'bg-rose-500'
              : c.porcentagem > 75
              ? 'bg-amber-500'
              : 'bg-vetaro-accent';

          return (
            <div className="space-y-6">
              {/* Resumo do Plano e Barra de Cota */}
              <div className="p-6 rounded-xl border border-vetaro-border bg-vetaro-surface space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-vetaro-border-subtle">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-medium bg-vetaro-accent-soft text-vetaro-accent">
                        Plano ativo · {p.nome}
                      </span>
                      <span className="text-xs text-vetaro-muted">
                        {isGratuito ? '5 laudos cortesia' : 'Renovação automática'}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-semibold tabular-nums text-vetaro-ink">
                        {isGratuito
                          ? 'R$ 0,00'
                          : `R$ ${Number(p.preco).toFixed(2).replace('.', ',')}`}
                      </span>
                      <span className="text-xs text-vetaro-muted">
                        {isGratuito
                          ? '/ 5 laudos gratuitos'
                          : `/ ${p.ciclo === 'anual' ? 'mês (anual)' : 'mês'}`}
                      </span>
                    </div>

                    <p className="text-xs text-vetaro-muted flex items-center gap-1.5 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-vetaro-accent" />
                      <span>
                        {isGratuito ? 'Período de teste válido por' : 'Renovação em'}{' '}
                        <strong className="text-vetaro-ink">{p.diasRestantes} dias</strong> (
                        {new Date(p.cicloFim).toLocaleDateString('pt-BR')})
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(p.stripeCustomerId || !isGratuito) && (
                      <button
                        type="button"
                        disabled={abrindoStripe}
                        onClick={handleAbrirPortalStripe}
                        className="px-3.5 py-2.5 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-vetaro-accent" />
                        <span>{abrindoStripe ? 'Abrindo...' : 'Gerenciar faturas e cartão'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setModalPlanoAberto(true)}
                      className="px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors inline-flex items-center gap-1.5"
                    >
                      <span>{isGratuito ? 'Escolher plano' : 'Mudar de plano'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {p.status === 'PAST_DUE' && (
                  <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>Pagamento pendente:</strong> não conseguimos cobrar seu cartão na renovação. Atualize o cartão no portal Stripe para liberar novos laudos.
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={abrindoStripe}
                      onClick={handleAbrirPortalStripe}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold shrink-0 hover:bg-rose-500 transition-colors"
                    >
                      Atualizar cartão
                    </button>
                  </div>
                )}

                {p.cancelAtPeriodEnd && p.status !== 'CANCELED' && (
                  <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/35 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      Cancelamento agendado para{' '}
                      <strong>{new Date(p.cicloFim).toLocaleDateString('pt-BR')}</strong>. Você pode reativar em <strong>Gerenciar faturas e cartão</strong>.
                    </span>
                  </div>
                )}

                {/* Cota mensal */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted">
                        Cota disponível no ciclo
                      </span>
                      <p className="font-mono text-2xl font-semibold tabular-nums text-vetaro-accent mt-0.5">
                        {c.disponivel}{' '}
                        <span className="font-sans text-xs font-normal text-vetaro-muted">
                          laudos restantes
                        </span>
                      </p>
                    </div>
                    <p className="font-mono text-xs tabular-nums text-vetaro-muted">
                      Consumido: <strong className="text-vetaro-ink">{c.consumido}</strong> /{' '}
                      {c.limite} ({c.porcentagem}%)
                    </p>
                  </div>

                  <div className="w-full h-2 rounded-full bg-vetaro-bg border border-vetaro-border-subtle overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, Math.max(2, c.porcentagem))}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${progressColor}`}
                    />
                  </div>

                  {c.porcentagem >= 80 && (
                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Você já utilizou <strong>{c.porcentagem}%</strong> da sua cota mensal. Ao atingir 100%, a emissão de novos laudos de ultrassom pausa até a renovação ou upgrade.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 3 Métricas de Produtividade (faixa única tabular) */}
              <div className="rounded-xl border border-vetaro-border bg-vetaro-surface grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-vetaro-border-subtle overflow-hidden">
                <div className="p-5 space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted">
                    Tempo economizado
                  </p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-vetaro-ink">
                    ~{m.horasEconomizadas}h
                  </p>
                  <p className="text-xs text-vetaro-muted">
                    Base de ~25 min poupados por exame neste ciclo.
                  </p>
                </div>

                <div className="p-5 space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted">
                    Custo médio / laudo
                  </p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-vetaro-accent">
                    R$ {Number(m.custoEfetivoUnitario).toFixed(2).replace('.', ',')}
                  </p>
                  <p className="text-xs text-vetaro-muted">
                    Custo unitário efetivo dentro da sua assinatura.
                  </p>
                </div>

                <div className="p-5 space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted">
                    Faturamento estimado
                  </p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-vetaro-ink">
                    R${' '}
                    {Number(m.faturamentoEstimado).toLocaleString('pt-BR', {
                      minimumFractionDigits: 2
                    })}
                  </p>
                  <p className="text-xs text-vetaro-muted">
                    Receita estimada gerada em exames no ciclo.
                  </p>
                </div>
              </div>

              {/* Evolução Mensal + Breakdown */}
              <div className={`grid ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-12'} gap-6`}>
                <div
                  className={`${
                    isMobileLayout ? '' : 'col-span-7'
                  } p-6 rounded-xl border border-vetaro-border bg-vetaro-surface space-y-4`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-vetaro-ink inline-flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-vetaro-accent" />
                      <span>Uso nos últimos meses</span>
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-vetaro-muted">
                      Total: {historico.reduce((acc, h) => acc + (h.total || 0), 0)} docs
                    </span>
                  </div>

                  <div className="pt-4 pb-2 flex items-end justify-between gap-3 h-44 border-b border-vetaro-border-subtle">
                    {historico.map((h, i) => {
                      const pct = Math.max(8, Math.round(((h.total || 0) / maxHistoricoTotal) * 100));
                      const isAtual = i === historico.length - 1;
                      return (
                        <div
                          key={i}
                          className="flex-1 flex flex-col items-center gap-2 h-full justify-end"
                        >
                          <span className="font-mono text-[11px] tabular-nums text-vetaro-muted">
                            {h.total}
                          </span>
                          <div
                            className="w-full max-w-[32px] rounded-t-md overflow-hidden flex flex-col justify-end bg-vetaro-subtle border border-vetaro-border-subtle"
                            style={{ height: `${pct}%` }}
                          >
                            <div
                              className={`w-full h-full ${
                                isAtual ? 'bg-vetaro-accent' : 'bg-vetaro-accent/40'
                              }`}
                            />
                          </div>
                          <span
                            className={`font-mono text-[11px] mt-1 ${
                              isAtual ? 'text-vetaro-accent font-semibold' : 'text-vetaro-muted'
                            }`}
                          >
                            {h.mes}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div
                  className={`${
                    isMobileLayout ? '' : 'col-span-5'
                  } p-6 rounded-xl border border-vetaro-border bg-vetaro-surface space-y-4`}
                >
                  <h3 className="text-sm font-semibold text-vetaro-ink inline-flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-vetaro-accent" />
                    <span>Consumo no ciclo</span>
                  </h3>

                  <div className="divide-y divide-vetaro-border-subtle border-t border-vetaro-border-subtle">
                    <div className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <UltrasoundIcon className="w-4 h-4 text-vetaro-accent shrink-0" />
                        <div>
                          <p className="text-xs font-medium text-vetaro-ink">Ultrassonografia</p>
                          <p className="text-[11px] text-vetaro-muted">Consumo da cota</p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-vetaro-ink">
                        {b.ultrassom} laudos
                      </span>
                    </div>

                    <div className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-vetaro-muted shrink-0" />
                        <div>
                          <p className="text-xs font-medium text-vetaro-ink">
                            Relatórios cirúrgicos
                          </p>
                          <p className="text-[11px] text-vetaro-muted">Ilimitados no plano</p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-vetaro-ink">
                        {b.cirurgia} fichas
                      </span>
                    </div>

                    <div className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Zap className="w-4 h-4 text-vetaro-muted shrink-0" />
                        <div>
                          <p className="text-xs font-medium text-vetaro-ink">Proteção de cota</p>
                          <p className="text-[11px] text-vetaro-muted">Sem cobrança excedente</p>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-vetaro-accent-soft text-vetaro-accent">
                        Ativa
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Método de Pagamento & Faturas */}
              <div className="p-6 rounded-xl border border-vetaro-border bg-vetaro-surface space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-vetaro-ink">
                      Método de pagamento e faturas
                    </h3>
                    <p className="text-xs text-vetaro-muted mt-0.5">
                      Cobranças processadas via Stripe com recibos disponíveis abaixo.
                    </p>
                  </div>
                  {p.cartaoFinal ? (
                    <div className="px-3.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle flex items-center gap-2.5 text-xs">
                      <CreditCard className="w-4 h-4 text-vetaro-accent" />
                      <span className="font-mono font-medium text-vetaro-ink">
                        {p.cartaoBandeira || 'Cartão'} •••• {p.cartaoFinal}
                      </span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-vetaro-accent-soft text-vetaro-accent">
                        Padrão
                      </span>
                    </div>
                  ) : (
                    <div className="px-3.5 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle flex items-center gap-2 text-xs text-vetaro-muted">
                      <CreditCard className="w-4 h-4" />
                      <span>Nenhum cartão cadastrado</span>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-vetaro-border-subtle border-t border-vetaro-border-subtle text-xs">
                  {faturas.length === 0 ? (
                    <div className="py-6 text-center text-vetaro-muted">
                      {isGratuito
                        ? 'Nenhuma fatura a pagar. Você está na Degustação Gratuita (5 laudos).'
                        : 'Nenhuma fatura registrada no período.'}
                    </div>
                  ) : (
                    faturas.map((fat) => (
                      <div key={fat.id} className="py-3.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium text-vetaro-ink">
                            <span className="font-mono tabular-nums">
                              {new Date(fat.data).toLocaleDateString('pt-BR')}
                            </span>{' '}
                            — {fat.descricao || `Vetaro ${p.nome}`}
                          </p>
                          <p className="text-[11px] text-vetaro-muted">Comprovante emitido</p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap justify-end">
                          <span className="font-mono font-semibold tabular-nums text-vetaro-ink">
                            R$ {Number(fat.valor).toFixed(2).replace('.', ',')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md font-mono text-[11px] ${
                              fat.status === 'pago'
                                ? 'bg-vetaro-accent-soft text-vetaro-accent'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {fat.status === 'pago'
                              ? 'Pago'
                              : fat.status === 'pendente'
                              ? 'Pendente'
                              : fat.status}
                          </span>
                          {fat.pdfUrl && (
                            <a
                              href={fat.pdfUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-vetaro-border bg-vetaro-subtle hover:border-vetaro-accent text-vetaro-ink transition-colors"
                            >
                              PDF
                            </a>
                          )}
                          {fat.hostedInvoiceUrl && (
                            <a
                              href={fat.hostedInvoiceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-vetaro-border bg-vetaro-subtle hover:border-vetaro-accent text-vetaro-ink transition-colors"
                            >
                              Recibo
                            </a>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Modal Nativo <dialog> de Troca de Plano */}
              <dialog
                ref={planDialogRef}
                aria-labelledby="plan-modal-title"
                {...{ closedby: 'any' }}
                className="vetaro-dialog w-[calc(100%-1.5rem)] max-w-3xl rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink p-0 shadow-xl overflow-hidden"
              >
                <div className="px-6 py-4 border-b border-vetaro-border bg-vetaro-subtle flex items-center justify-between gap-4">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent">
                      Assinatura Vetaro · Stripe
                    </p>
                    <h1
                      id="plan-modal-title"
                      className="font-serif text-xl font-normal text-vetaro-ink mt-0.5"
                    >
                      Escolha seu plano
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalPlanoAberto(false)}
                    autoFocus
                    aria-label="Fechar seleção de planos"
                    className="p-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto vetaro-scrollbar">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-vetaro-muted">
                      Pagamento seguro via cartão de crédito. Cancele quando quiser, sem fidelidade.
                    </p>

                    <div className="p-1 rounded-lg border border-vetaro-border bg-vetaro-bg inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCicloModal('mensal')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          cicloModal === 'mensal'
                            ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                            : 'text-vetaro-muted hover:text-vetaro-ink'
                        }`}
                      >
                        Mensal
                      </button>
                      <button
                        type="button"
                        onClick={() => setCicloModal('anual')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                          cicloModal === 'anual'
                            ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)] font-semibold'
                            : 'text-vetaro-muted hover:text-vetaro-ink'
                        }`}
                      >
                        <span>Anual</span>
                        <span className="font-mono text-[10px]">-20%</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {userProfile?.role === 'admin' && (
                      <div className="p-4 rounded-xl border border-vetaro-accent/40 bg-vetaro-accent-soft sm:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-vetaro-accent font-semibold">
                            Admin · Ilimitado
                          </span>
                          <p className="text-sm font-semibold text-vetaro-ink mt-0.5">
                            Licença Administrador (sem trava de cota)
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={
                            trocandoPlano || p.chave === 'ILIMITADO' || p.chave === 'ADMIN'
                          }
                          onClick={() => handleTrocarPlano('ILIMITADO')}
                          className="px-4 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent text-[var(--vetaro-accent-contrast)] disabled:opacity-60 shrink-0"
                        >
                          {p.chave === 'ILIMITADO' || p.chave === 'ADMIN'
                            ? 'Licença ativa'
                            : 'Ativar licença admin'}
                        </button>
                      </div>
                    )}

                    {[
                      {
                        key: 'SOLO',
                        title: 'Solo / Volante',
                        sub: 'Até 40 laudos/mês · Cirurgias ilimitadas',
                        monthly: '119',
                        annual: '99',
                        annualTotal: 'R$ 1.188/ano',
                        cta: 'Assinar Solo',
                        featured: false
                      },
                      {
                        key: 'PRO',
                        title: 'Especialista Pro',
                        sub: 'Até 150 laudos/mês · Clínicas ilimitadas',
                        monthly: '249',
                        annual: '209',
                        annualTotal: 'R$ 2.508/ano',
                        cta: 'Assinar Pro',
                        featured: true
                      },
                      {
                        key: 'CLINICA',
                        title: 'Clínica & Hospital',
                        sub: 'Até 350 laudos/mês · Até 5 veterinários',
                        monthly: '497',
                        annual: '419',
                        annualTotal: 'R$ 5.028/ano',
                        cta: 'Assinar Clínica',
                        featured: false
                      }
                    ].map((plan) => {
                      const isCurrent = p.chave === plan.key && p.ciclo === cicloModal;
                      return (
                        <div
                          key={plan.key}
                          className={`p-5 rounded-xl border flex flex-col justify-between gap-4 ${
                            plan.featured
                              ? 'border-2 border-vetaro-accent bg-vetaro-surface'
                              : 'border-vetaro-border bg-vetaro-surface'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h2 className="text-sm font-semibold text-vetaro-ink">
                                {plan.title}
                              </h2>
                              {plan.featured && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-vetaro-accent-soft text-vetaro-accent">
                                  Popular
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-vetaro-muted mt-1">{plan.sub}</p>
                            <p className="font-mono text-2xl font-semibold tabular-nums text-vetaro-ink mt-4">
                              R$ {cicloModal === 'anual' ? plan.annual : plan.monthly}
                              <span className="font-sans text-xs font-normal text-vetaro-muted">
                                {' '}
                                /mês
                              </span>
                            </p>
                            <p className="font-mono text-[11px] text-vetaro-muted mt-1 min-h-[16px]">
                              {cicloModal === 'anual' ? plan.annualTotal : 'Cobrança mensal'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={abrindoStripe || isCurrent}
                            onClick={() => handleAssinarStripe(plan.key, cicloModal)}
                            className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                              plan.featured
                                ? 'bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)]'
                                : 'border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink'
                            }`}
                          >
                            {isCurrent
                              ? 'Plano atual'
                              : abrindoStripe
                              ? 'Redirecionando...'
                              : plan.cta}
                          </button>
                        </div>
                      );
                    })}

                    {userProfile?.role === 'admin' && (
                      <div className="sm:col-span-3 pt-1 text-center">
                        <button
                          type="button"
                          disabled={trocandoPlano || p.chave === 'GRATUITO'}
                          onClick={() => handleTrocarPlano('GRATUITO')}
                          className="text-xs text-vetaro-muted hover:text-vetaro-ink underline underline-offset-2 transition-colors"
                        >
                          {p.chave === 'GRATUITO'
                            ? 'Atualmente na Degustação Gratuita (5 laudos)'
                            : 'Simular Modo Degustação Gratuita (teste de cota)'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </dialog>
            </div>
          );
        })()}

      {/* ABA 3: PREFERÊNCIAS */}
      {settingsTab === 'preferencias' && (
        <div className="rounded-xl border border-vetaro-border bg-vetaro-surface overflow-hidden">
          <div className="px-6 py-4 border-b border-vetaro-border-subtle bg-vetaro-subtle">
            <h2 className="font-serif text-xl font-normal text-vetaro-ink">
              Preferências de geração e aparência
            </h2>
            <p className="text-xs text-vetaro-muted mt-0.5">
              Ajuste o comportamento padrão do Vetaro Studio e o tema de visualização.
            </p>
          </div>

          <div className="divide-y divide-vetaro-border-subtle">
            {[
              {
                key: 'autoMeasurements',
                title: 'Sugestão automática de impressão diagnóstica',
                desc: 'Sugere hipóteses diagnósticas revisáveis ao final do laudo de ultrassom.'
              },
              {
                key: 'voiceDictation',
                title: 'Transcrição de voz veterinária em tempo real',
                desc: 'Permite ditar medidas e achados de órgãos durante o exame.'
              },
              {
                key: 'includeHeaderLogo',
                title: 'Incluir papel timbrado e carimbo CRMV no PDF',
                desc: 'Exporta os documentos prontos para envio via WhatsApp ou impressão.'
              }
            ].map((item) => {
              const checked = Boolean(userProfile[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() =>
                    setUserProfile({
                      ...userProfile,
                      [item.key]: !userProfile[item.key]
                    })
                  }
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-vetaro-subtle/60 transition-colors"
                >
                  <div>
                    <p className="text-sm font-medium text-vetaro-ink">{item.title}</p>
                    <p className="text-xs text-vetaro-muted mt-0.5">{item.desc}</p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                      checked ? 'bg-vetaro-accent' : 'bg-vetaro-border'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
                      style={{ transform: checked ? 'translateX(16px)' : 'translateX(0px)' }}
                    />
                  </span>
                </button>
              );
            })}

            {onTogglePreSelection && (
              <button
                type="button"
                role="switch"
                aria-checked={preSelectionEnabled}
                onClick={() => onTogglePreSelection(!preSelectionEnabled)}
                className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-vetaro-subtle/60 transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-vetaro-ink">
                    Pré-seleção de imagens de ultrassom
                  </p>
                  <p className="text-xs text-vetaro-muted mt-0.5">
                    Permite revisar, ordenar por órgão e escolher quais capturas entram no laudo antes de gerar.
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                    preSelectionEnabled ? 'bg-vetaro-accent' : 'bg-vetaro-border'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
                    style={{
                      transform: preSelectionEnabled ? 'translateX(16px)' : 'translateX(0px)'
                    }}
                  />
                </span>
              </button>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              onClick={() => setDarkMode(!darkMode)}
              className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-vetaro-subtle/60 transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-vetaro-ink">
                  Modo Sala de Exame (tema escuro)
                </p>
                <p className="text-xs text-vetaro-muted mt-0.5">
                  Alterna entre Papel Clínico (claro) e Sala de Exame (grafite escuro para leitura de ultrassom).
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                  darkMode ? 'bg-vetaro-accent' : 'bg-vetaro-border'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
                  style={{ transform: darkMode ? 'translateX(16px)' : 'translateX(0px)' }}
                />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Modal Interativo de Posicionamento e Enquadramento do Logotipo */}
      <LogoCropEditorModal
        isOpen={logoEditorOpen}
        imageSrc={logoEditorSrc}
        originalFileName={logoEditorFileName}
        clinicName={userProfile.clinicName}
        darkMode={darkMode}
        onCancel={() => setLogoEditorOpen(false)}
        onConfirm={handleConfirmLogoEdit}
      />
    </div>
  );
}
